/**
 * Kế hoạch kiểm tra định kỳ (sheet INSPECTION_PLAN: mỗi dòng = một khu vực x một tháng x số lượt kế hoạch).
 * Bộ khu vực đề xuất dựa trên quy trình snack từ bột (trộn/chiên/nướng/gia vị), nước ngọt (chiết rót, CO2, CIP) và bao bì thực phẩm (in/ghép/ép đùn).
 * kind: LEGAL = có căn cứ pháp luật VN (chưa đối chiếu văn bản gốc trong phiên làm việc), STANDARD = tham chiếu tiêu chuẩn quốc tế, PRACTICE = thực hành tốt theo đánh giá rủi ro.
 */
const InspectionPlan = {
  // code, vi, en, zh, tần suất đề xuất, kind, căn cứ/ghi chú, ngành (S=snack, B=nước ngọt, P=bao bì, A=tất cả)
  AREAS: [
    ['DUST_COMBUSTIBLE','Bụi bột cháy nổ (khu trộn bột, silo, băng tải bột, hút bụi)','Combustible flour dust (mixing, silos, powder conveyors, dust collection)','可燃粉尘（和面、筒仓、粉料输送、除尘）','WEEKLY','STANDARD','NFPA 61 / NFPA 652 (phân tích nguy cơ bụi - DHA). Tham chiếu quốc tế, không phải quy định bắt buộc của VN.','S'],
    ['FRYER_THERMAL_OIL','Chảo chiên, dầu nóng, dầu tải nhiệt','Fryers, hot oil and thermal-oil systems','油炸锅、热油及导热油系统','WEEKLY','PRACTICE','Nguy cơ bỏng, cháy dầu. Thực hành tốt theo đánh giá rủi ro.','S'],
    ['OVEN_DRYER_BURNER','Lò nướng/sấy, đầu đốt, đường gas','Ovens, dryers, burners and gas lines','烤炉/干燥机、燃烧器及燃气管路','MONTHLY','PRACTICE','Nguy cơ cháy nổ khí, bỏng. Thực hành tốt.','S'],
    ['BOILER_STEAM','Nồi hơi, đường ống hơi','Boilers and steam piping','锅炉及蒸汽管道','MONTHLY','LEGAL','Thiết bị thuộc Danh mục máy yêu cầu nghiêm ngặt về ATVSLĐ (TT 36/2019/TT-BLĐTBXH; Luật sửa đổi 57/2026/QH16 giao Bộ Nội vụ ban hành danh mục). Kiểm định định kỳ theo giấy kiểm định; kiểm tra nội bộ hằng tháng là thực hành tốt.','A'],
    ['PRESSURE_VESSEL','Bình chịu áp lực, bình khí nén, bồn CO2','Pressure vessels, air receivers and CO2 tanks','压力容器、储气罐、CO2储罐','MONTHLY','LEGAL','Bình chịu áp lực thuộc diện kiểm định (TT 36/2019). Cần xác định thiết bị cụ thể của công ty trong danh mục.','A'],
    ['REFRIGERATION','Hệ thống lạnh, kho lạnh (NH3/Freon)','Refrigeration and cold storage (NH3/Freon)','制冷系统、冷库（氨/氟利昂）','MONTHLY','LEGAL','Hệ thống lạnh thuộc diện quản lý trong danh mục máy nghiêm ngặt tùy công suất/môi chất; cần đối chiếu danh mục hiện hành.','B'],
    ['FILLING_LINE_CIP','Dây chuyền chiết rót, đóng chai, CIP hóa chất','Filling/bottling lines and CIP chemicals','灌装/瓶装线及CIP化学品','WEEKLY','PRACTICE','Hóa chất CIP (axit/kiềm), bỏng hóa chất, vỡ chai. Thực hành tốt.','B'],
    ['CHEMICAL_STORAGE','Kho hóa chất, dung môi, mực in','Chemical, solvent and ink storage','化学品、溶剂、油墨仓库','MONTHLY','PRACTICE','Nguy cơ cháy nổ, tiếp xúc hóa chất. Thực hành tốt.','A'],
    ['PACKAGING_CONVERTING','Máy in, ghép màng, ép đùn, cắt bao bì','Printing, lamination, extrusion and slitting machines','印刷、复合、挤出及分切机','WEEKLY','PRACTICE','Kẹp cuốn, nhiệt, dung môi dễ cháy. Thực hành tốt.','P'],
    ['MACHINE_GUARD_LOTO','Che chắn máy và khóa/gắn thẻ (LOTO)','Machine guarding and lockout/tagout','机器防护及上锁挂牌 (LOTO)','WEEKLY','STANDARD','ISO 12100 (đánh giá rủi ro máy), ISO 14118 (ngăn khởi động bất ngờ). Tham chiếu quốc tế.','A'],
    ['CONVEYOR_PACKING','Băng tải, máy đóng gói, xếp pallet tự động','Conveyors, packing machines and palletisers','输送带、包装机、码垛机','WEEKLY','PRACTICE','Kẹp cuốn tại băng tải/ máy đóng gói. Thực hành tốt.','A'],
    ['FORKLIFT_LIFTING','Xe nâng, thiết bị nâng, thang nâng','Forklifts and lifting equipment','叉车及起重设备','WEEKLY','LEGAL','Thiết bị nâng/xe nâng thuộc Danh mục (TT 36/2019): kiểm định định kỳ theo giấy kiểm định; kiểm tra trước ca là thực hành tốt.','A'],
    ['ELECTRICAL','Tủ điện, nối đất, chống sét','Electrical panels, earthing and lightning protection','配电柜、接地、防雷','MONTHLY','PRACTICE','Thực hành tốt; đối chiếu quy chuẩn an toàn điện hiện hành.','A'],
    ['FIRE_PROTECTION','Phương tiện PCCC, lối thoát nạn, báo cháy','Fire protection, escape routes and alarms','消防设施、疏散通道、火灾报警','MONTHLY','LEGAL','Luật PCCC và CNCH 55/2024/QH15 (hiệu lực 01/7/2025), NĐ 105/2025/NĐ-CP: tự kiểm tra định kỳ, lưu biên bản ≥ 5 năm (theo nguồn thứ cấp, cần đối chiếu); kết nối thiết bị truyền tin báo cháy chậm nhất 01/7/2027 với cơ sở thuộc diện quản lý.','A'],
    ['FIRST_AID','Tủ/phòng sơ cứu, lực lượng sơ cứu','First-aid kits, rooms and responders','急救箱/急救室及急救人员','QUARTERLY','LEGAL','TT 58/2026/TT-BYT (ban hành 30/11/2026, hiệu lực 15/01/2027): tổ chức lực lượng, thiết bị sơ cứu cấp cứu.','A'],
    ['WORKPLACE_MEASUREMENT','Quan trắc môi trường lao động (ồn, nhiệt, bụi, ánh sáng, hơi khí)','Workplace environment monitoring (noise, heat, dust, light, gases)','工作场所环境监测（噪声、高温、粉尘、照明、有害气体）','ANNUAL','LEGAL','NĐ 44/2016/NĐ-CP về quan trắc môi trường lao động; Luật 57/2026/QH16 bổ sung cấm gian lận quan trắc (hiệu lực 01/3/2027). Tần suất tối thiểu cần đối chiếu văn bản.','A'],
    ['NOISE_HEAT','Khu vực ồn/nóng và PPE chống ồn, chống nóng','Noisy/hot areas and hearing/heat protection','噪声/高温区域及防护用品','MONTHLY','PRACTICE','Lò, chảo chiên, chiết rót. Thực hành tốt.','A'],
    ['PPE_COMPLIANCE','Tuân thủ trang bị bảo hộ (PPE)','PPE compliance','劳保用品佩戴合规','WEEKLY','PRACTICE','Thực hành tốt.','A'],
    ['WALKWAYS_SLIPS','Sàn trơn trượt, lối đi, vệ sinh sàn','Slippery floors, walkways and housekeeping','湿滑地面、通道及现场整洁','WEEKLY','PRACTICE','Trơn trượt là nguy cơ phổ biến ở nhà máy thực phẩm/đồ uống. Thực hành tốt.','A'],
    ['WAREHOUSE_RACKING','Kho, kệ pallet, xếp dỡ','Warehouse, pallet racking and handling','仓库、货架及装卸','MONTHLY','PRACTICE','Thực hành tốt.','A'],
    ['CONFINED_SPACE','Không gian hạn chế (silo, bồn, thùng)','Confined spaces (silos, tanks, vessels)','受限空间（筒仓、储罐、容器）','QUARTERLY','LEGAL','Thường thuộc nhóm công việc có yêu cầu nghiêm ngặt về ATVSLĐ (cần đối chiếu Danh mục tại TT 27/2026/TT-BNV, hiệu lực 01/01/2027; chưa xác nhận từng mục).','A'],
    ['WORK_AT_HEIGHT','Làm việc trên cao','Work at height','高处作业','MONTHLY','LEGAL','Thường thuộc nhóm công việc có yêu cầu nghiêm ngặt về ATVSLĐ (cần đối chiếu TT 27/2026/TT-BNV, hiệu lực 01/01/2027; chưa xác nhận từng mục).','A'],
    ['CONTRACTOR_HOTWORK','Nhà thầu và công việc nóng (hàn, cắt)','Contractors and hot work','承包商及动火作业','MONTHLY','PRACTICE','Thực hành tốt; liên quan PCCC.','A'],
    ['WELFARE_HYGIENE','Nhà ăn, vệ sinh, nước uống, phòng nghỉ','Canteen, toilets, drinking water and rest rooms','食堂、卫生间、饮用水、休息室','QUARTERLY','PRACTICE','Điều kiện vệ sinh lao động; đối chiếu TT 58/2026/TT-BYT (hiệu lực 15/01/2027).','A']
  ],
  seedAreas: function(){
    const have={}; Utils.getSheetData(CONFIG.SHEETS.LOOKUP).forEach(r=>have[r.Group+'|'+r.Code]=true);
    let n=0;
    this.AREAS.forEach((a,i)=>{
      if(have['INSPECTION_AREA|'+a[0]]) return;
      Utils.appendObject(CONFIG.SHEETS.LOOKUP,{LookupID:Utils.generateId('LKP',CONFIG.SHEETS.LOOKUP,'LookupID'),Group:'INSPECTION_AREA',Code:a[0],vi:a[1],en:a[2],zh:a[3],Aliases:a[0].toLowerCase().replace(/_/g,' '),Sort:(i+1)*10,Active:true,TranslationStatus:'DRAFT',ApprovedBy:'',ApprovedDate:'',UpdatedDate:new Date()});
      n++;
    });
    Lookup._idx=null; return n;
  },
  areas: function(payload){
    const s=Utils.requireAuth(payload.token); const lang=Lookup.lang(payload,s);
    const data=this.AREAS.map(a=>({code:a[0],label:Lookup.label('INSPECTION_AREA',a[0],lang)||a[1],frequency:a[4],kind:a[5],basis:a[6],sector:a[7]}));
    return Utils.ok({data:data});
  },
  get: function(payload){
    const s=Utils.requireAuth(payload.token); const lang=Lookup.lang(payload,s);
    const year=Number(payload.year||new Date().getFullYear());
    let rows=Utils.scopeRows(Utils.getSheetData(CONFIG.SHEETS.INSPECTION_PLAN),s,{}).filter(r=>Number(r.Year)===year&&!/^archived$/i.test(String(r.Status)));
    const sc={plant:String(payload.plant||''),workshop:String(payload.workshop||''),department:String(payload.department||'')};
    rows=rows.filter(r=>PlanEngine.scopeMatches(r,sc));
    const data=Utils.safeRows(rows).map(r=>Object.assign(r,{AreaLabel:Lookup.label('INSPECTION_AREA',r.Area,lang)}));
    return Utils.ok({data:data,year:year,canEdit:[CONFIG.ROLES.ADMIN,CONFIG.ROLES.HSE,CONFIG.ROLES.MANAGER].indexOf(s.role)>=0});
  },
  /** Sinh kế hoạch 12 tháng cho các khu vực được chọn; bỏ qua dòng đã có (cùng năm/tháng/khu vực/phạm vi). */
  generate: function(payload){
    const s=Utils.requireAuth(payload.token,[CONFIG.ROLES.ADMIN,CONFIG.ROLES.HSE,CONFIG.ROLES.MANAGER]);
    const year=Number(payload.year); if(!Number.isInteger(year)||year<2000||year>2100) throw new Error('INVALID_YEAR');
    const scope={plant:Utils.sanitize(payload.plant),workshop:Utils.sanitize(payload.workshop),department:Utils.sanitize(payload.department)};
    Utils.assertScope({Plant:scope.plant,Workshop:scope.workshop,Department:scope.department},s);
    if(!scope.plant) throw new Error('PLANT_REQUIRED');
    const sel=(Array.isArray(payload.areas)?payload.areas:[]).map(String);
    const areas=this.AREAS.filter(a=>sel.indexOf(a[0])>=0).map(a=>({code:a[0],frequency:(payload.frequencies&&payload.frequencies[a[0]])||a[4]}));
    if(!areas.length) throw new Error('NO_AREA');
    const rows=PlanEngine.generateRows(year,scope,areas,Number(payload.annualMonth)||12);
    const have={}; Utils.getSheetData(CONFIG.SHEETS.INSPECTION_PLAN).forEach(r=>{ if(!/^archived$/i.test(String(r.Status))) have[[r.Year,r.Month,r.Plant,r.Workshop,r.Department,r.Area].join('|')]=true; });
    const lock=LockService.getScriptLock(); lock.waitLock(30000); let added=0,skipped=0;
    try{
      rows.forEach(r=>{
        const k=[r.Year,r.Month,r.Plant,r.Workshop,r.Department,r.Area].join('|'); if(have[k]){ skipped++; return; }
        const o=Object.assign({PlanID:Utils.generateId('PLN',CONFIG.SHEETS.INSPECTION_PLAN,'PlanID'),Status:'ACTIVE',Owner:Utils.sanitize(payload.owner),Notes:'',CreatedBy:s.username,CreatedDate:new Date(),UpdatedDate:new Date()},r);
        Utils.appendObject(CONFIG.SHEETS.INSPECTION_PLAN,o); added++;
      });
    } finally { lock.releaseLock(); }
    Utils.writeAudit(s,'GENERATE_PLAN','INSPECTION_PLAN','',null,{year:year,scope:scope,areas:sel,added:added},'SUCCESS','');
    return Utils.ok({added:added,skipped:skipped});
  },
  save: function(payload){
    const s=Utils.requireAuth(payload.token,[CONFIG.ROLES.ADMIN,CONFIG.ROLES.HSE,CONFIG.ROLES.MANAGER]); const d=payload.data||{};
    const planned=Number(d.PlannedCount); if(!Number.isInteger(planned)||planned<0||planned>400) throw new Error('INVALID_PLANNED');
    const id=String(d.PlanID||''); if(!id) throw new Error('INVALID_PLAN');
    const old=Utils.getSheetData(CONFIG.SHEETS.INSPECTION_PLAN).find(r=>String(r.PlanID)===id); if(!old) throw new Error('INVALID_PLAN');
    Utils.assertScope(old,s);
    const r=Utils.updateObject(CONFIG.SHEETS.INSPECTION_PLAN,id,'PlanID',{PlannedCount:planned,Owner:Utils.sanitize(d.Owner),Notes:Utils.sanitize(d.Notes),Status:/^inactive$/i.test(String(d.Status))?'INACTIVE':'ACTIVE',UpdatedDate:new Date()});
    Utils.writeAudit(s,'UPDATE','INSPECTION_PLAN',id,r.old,r.new,'SUCCESS',''); return Utils.ok({});
  },
  /** Dùng cho Dashboard và trang kế hoạch. */
  completion: function(s,scope,year,months,planRows,inspRows){
    const plans=Utils.scopeRows(planRows||Utils.getSheetData(CONFIG.SHEETS.INSPECTION_PLAN),s,{});
    const insp=Utils.scopeRows(inspRows||Utils.getSheetData(CONFIG.SHEETS.INSPECTION),s,{});
    return PlanEngine.inspectionCompletion(plans,insp,Lookup.resolver(),new Date(),year,scope,months);
  },
  completionAction: function(payload){
    const s=Utils.requireAuth(payload.token); const lang=Lookup.lang(payload,s);
    const year=Number(payload.year||new Date().getFullYear());
    const scope={plant:String(payload.plant||s.plant||''),workshop:String(payload.workshop||s.workshop||''),department:String(payload.department||s.department||'')};
    const c=this.completion(s,scope,year,KpiEngine.monthsFor(payload.month,payload.quarter));
    c.byArea.forEach(a=>{ a.label=Lookup.label('INSPECTION_AREA',a.area,lang); });
    return Utils.ok({year:year,completion:c});
  }
};
