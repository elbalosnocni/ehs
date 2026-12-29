/**
 * Mục tiêu / ngưỡng KPI. Công ty chưa có chính sách, nên bộ ĐỀ XUẤT được nạp ở trạng thái DRAFT:
 * Dashboard KHÔNG tô màu đạt/không đạt cho tới khi người có quyền duyệt (SETTING KPI_TARGET_APPROVER_ROLES, mặc định Administrator,Manager = giám đốc bộ phận).
 * Mỗi dòng ghi căn cứ (Notes). Số liệu tham chiếu quốc tế chỉ là mức khởi điểm, cần hiệu chỉnh theo baseline thực tế.
 */
const KpiTargets = {
  CODES: ['TRIR','FR','SR','FATALITY','CAPA_ONTIME','INSPECTION_COMPLETION'],
  SEED: [
    // KpiCode, Green, Amber, Direction, Source, Notes
    ['TRIR',2.0,3.0,'LOWER_BETTER','BENCHMARK','Mốc tham chiếu BLS (Mỹ) 2024: chế biến thực phẩm ≈ 3,0 và đồ uống-thuốc lá ≈ 3,4 ca ghi nhận/100 lao động toàn thời gian (= 200.000 giờ); toàn khu vực tư nhân 2,3. Xanh = dưới trung bình ngành; Vàng = không vượt trung bình ngành. Lưu ý: định nghĩa recordable của Mỹ; hiệu chỉnh theo cách công ty ghi nhận.'],
    ['FR',3.0,6.0,'LOWER_BETTER','BENCHMARK','Tham chiếu BLS: nhóm đồ uống-thuốc lá ≈ 1,2 ca nghỉ làm/100 lao động ≈ 6 ca/1 triệu giờ (nhân 5). Xanh = một nửa mức tham chiếu. Giả định ca nghỉ ≥1 ngày tương đương lost-time case.'],
    ['SR',25,50,'LOWER_BETTER','ESTIMATE','Ước tính = FR × 8 ngày (trung vị ngày nghỉ BLS 2024). Độ tin cậy THẤP; hiệu chỉnh sau tối thiểu 6 tháng dữ liệu thật.'],
    ['FATALITY',0,0,'LOWER_BETTER','POLICY','Mục tiêu tuyệt đối: không có ca tử vong. Mọi ca tử vong là đỏ.'],
    ['CAPA_ONTIME',90,80,'HIGHER_BETTER','PRACTICE','Thực hành tốt gắn với ISO 45001 (mục 9.1 theo dõi đo lường, 10.2 hành động khắc phục); không có ngưỡng chuẩn quốc tế. Tỷ lệ hành động hoàn thành đúng hạn / hành động hoàn thành trong kỳ.'],
    ['INSPECTION_COMPLETION',95,85,'HIGHER_BETTER','PRACTICE','Thực hành tốt (chỉ số dẫn dắt theo ISO 45001 mục 9.1); không có ngưỡng chuẩn. Tính trên các tháng đã kết thúc.']
  ],
  approverRoles: function(){
    const s=Utils.getSheetData(CONFIG.SHEETS.SETTING).find(x=>String(x.Key)==='KPI_TARGET_APPROVER_ROLES');
    return String((s&&s.Value)||'Administrator,Manager').split(',').map(x=>x.trim()).filter(Boolean);
  },
  canApprove: function(u){ return this.approverRoles().indexOf(u.role)>=0; },
  seed: function(){
    const have={}; Utils.getSheetData(CONFIG.SHEETS.KPI_TARGET).forEach(r=>{ if(!String(r.Plant||'')&&!String(r.Workshop||'')&&!String(r.Department||'')&&!Number(r.Year)) have[r.KpiCode]=true; });
    let n=0;
    this.SEED.forEach(x=>{
      if(have[x[0]]) return;
      Utils.appendObject(CONFIG.SHEETS.KPI_TARGET,{TargetID:Utils.generateId('TGT',CONFIG.SHEETS.KPI_TARGET,'TargetID'),Year:'',Plant:'',Workshop:'',Department:'',KpiCode:x[0],Green:x[1],Amber:x[2],Direction:x[3],Source:x[4],Status:'DRAFT',ApprovedBy:'',ApprovedDate:'',UpdatedDate:new Date(),Notes:x[5]});
      n++;
    });
    return n;
  },
  get: function(payload){
    const s=Utils.requireAuth(payload.token);
    const rows=Utils.getSheetData(CONFIG.SHEETS.KPI_TARGET).filter(r=>!/^archived$/i.test(String(r.Status)));
    return Utils.ok({data:Utils.safeRows(rows),canEdit:[CONFIG.ROLES.ADMIN,CONFIG.ROLES.HSE].indexOf(s.role)>=0,canApprove:this.canApprove(s),approverRoles:this.approverRoles()});
  },
  /** Mọi lần sửa đều đưa dòng về DRAFT: người duyệt phải duyệt lại. */
  save: function(payload){
    const s=Utils.requireAuth(payload.token,[CONFIG.ROLES.ADMIN,CONFIG.ROLES.HSE]); const d=payload.data||{};
    const code=String(d.KpiCode||'').toUpperCase(); if(this.CODES.indexOf(code)<0) throw new Error('INVALID_KPI_CODE');
    const green=Number(d.Green), amber=Number(d.Amber); if(isNaN(green)||isNaN(amber)||d.Green===''||d.Amber==='') throw new Error('INVALID_THRESHOLD');
    const dir=String(d.Direction||'').toUpperCase(); if(['LOWER_BETTER','HIGHER_BETTER'].indexOf(dir)<0) throw new Error('INVALID_DIRECTION');
    if(dir==='LOWER_BETTER'&&green>amber) throw new Error('THRESHOLD_ORDER');
    if(dir==='HIGHER_BETTER'&&green<amber) throw new Error('THRESHOLD_ORDER');
    const year=d.Year===''||d.Year==null?'':Number(d.Year); if(year!==''&&(!Number.isInteger(year)||year<2000||year>2100)) throw new Error('INVALID_YEAR');
    const o={Year:year,Plant:Utils.sanitize(d.Plant),Workshop:Utils.sanitize(d.Workshop),Department:Utils.sanitize(d.Department),KpiCode:code,Green:green,Amber:amber,Direction:dir,Source:Utils.sanitize(d.Source)||'POLICY',Status:'DRAFT',ApprovedBy:'',ApprovedDate:'',UpdatedDate:new Date(),Notes:Utils.sanitize(d.Notes)};
    Utils.assertScope(o,s);
    const rows=Utils.getSheetData(CONFIG.SHEETS.KPI_TARGET);
    const same=r=>String(r.KpiCode)===code&&String(r.Year||'')===String(o.Year)&&String(r.Plant||'')===o.Plant&&String(r.Workshop||'')===o.Workshop&&String(r.Department||'')===o.Department;
    const existing=d.TargetID?rows.find(r=>String(r.TargetID)===String(d.TargetID)):null;
    const dup=rows.find(r=>same(r)&&(!existing||String(r.TargetID)!==String(existing.TargetID))&&!/^archived$/i.test(String(r.Status)));
    if(dup) throw new Error('DUPLICATE_ROW');
    if(existing){ const r=Utils.updateObject(CONFIG.SHEETS.KPI_TARGET,existing.TargetID,'TargetID',o); Utils.writeAudit(s,'UPDATE','KPI_TARGET',existing.TargetID,r.old,r.new,'SUCCESS',''); return Utils.ok({id:existing.TargetID}); }
    o.TargetID=Utils.generateId('TGT',CONFIG.SHEETS.KPI_TARGET,'TargetID'); Utils.appendObject(CONFIG.SHEETS.KPI_TARGET,o); Utils.writeAudit(s,'CREATE','KPI_TARGET',o.TargetID,null,o,'SUCCESS','');
    return Utils.ok({id:o.TargetID});
  },
  approve: function(payload){
    const s=Utils.requireAuth(payload.token); if(!this.canApprove(s)) throw new Error('FORBIDDEN');
    const id=String(payload.id||''); const row=Utils.getSheetData(CONFIG.SHEETS.KPI_TARGET).find(x=>String(x.TargetID)===id); if(!row) throw new Error('NOT_FOUND'); Utils.assertScope(row,s); // giám đốc bộ phận chỉ duyệt mục tiêu trong phạm vi của mình
    const r=Utils.updateObject(CONFIG.SHEETS.KPI_TARGET,id,'TargetID',{Status:'APPROVED',ApprovedBy:s.username,ApprovedDate:new Date(),UpdatedDate:new Date()});
    Utils.writeAudit(s,'APPROVE_TARGET','KPI_TARGET',id,r.old,r.new,'SUCCESS',''); return Utils.ok({});
  },
  archive: function(payload){
    const s=Utils.requireAuth(payload.token,[CONFIG.ROLES.ADMIN,CONFIG.ROLES.HSE]); const id=String(payload.id||'');
    const r=Utils.updateObject(CONFIG.SHEETS.KPI_TARGET,id,'TargetID',{Status:'Archived',UpdatedDate:new Date()}); Utils.writeAudit(s,'ARCHIVE','KPI_TARGET',id,r.old,r.new,'SUCCESS',''); return Utils.ok({});
  }
};
