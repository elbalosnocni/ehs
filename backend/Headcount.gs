/**
 * Số người tham gia BHXH bắt buộc (mẫu số của tần suất TNLĐ).
 * Nhập theo Năm + Kỳ (01-12 hoặc ANNUAL) + Nhà máy + Phân xưởng + Bộ phận; chỉ dòng APPROVED được tính.
 * Số người là số trung bình trong kỳ, KHÔNG cộng dồn theo tháng.
 */
const Headcount = {
  get:function(payload){
    const s=Utils.requireAuth(payload.token);
    const rows=Utils.scopeRows(Utils.getSheetData(CONFIG.SHEETS.HEADCOUNT),s,{});
    rows.sort((a,b)=>Number(b.Year)-Number(a.Year)||String(a.Plant).localeCompare(String(b.Plant))||String(a.Workshop||'').localeCompare(String(b.Workshop||''))||String(a.Department).localeCompare(String(b.Department))||String(a.Period).localeCompare(String(b.Period)));
    return Utils.ok({data:Utils.safeRows(rows),canEdit:[CONFIG.ROLES.ADMIN,CONFIG.ROLES.HR].indexOf(s.role)>=0});
  },
  save:function(payload){
    const s=Utils.requireAuth(payload.token,[CONFIG.ROLES.ADMIN,CONFIG.ROLES.HR]);
    const d=payload.data||{};
    const year=Number(d.Year),period=String(d.Period||'').trim(),count=Number(d.InsuredCount);
    const plant=String(d.Plant||'').trim(),workshop=String(d.Workshop||'').trim(),department=String(d.Department||'').trim();
    if(!Number.isInteger(year)||year<2000||year>2100)throw new Error('INVALID_YEAR');
    if(!/^(ANNUAL|0?[1-9]|1[0-2])$/i.test(period))throw new Error('INVALID_PERIOD');
    if(!Number.isFinite(count)||count<=0)throw new Error('INVALID_HEADCOUNT');
    if(!String(d.Source||'').trim())throw new Error('SOURCE_REQUIRED');
    Utils.assertScope({Plant:plant,Workshop:workshop,Department:department},s);
    const status=String(d.Status||'DRAFT').toUpperCase()==='APPROVED'?'APPROVED':'DRAFT';
    const id=String(d.HeadcountID||'').trim();
    const dup=Utils.getSheetData(CONFIG.SHEETS.HEADCOUNT).find(x=>String(x.Year)===String(year)&&String(x.Period).trim().toUpperCase()===period.toUpperCase()
      &&String(x.Plant||'').trim()===plant&&String(x.Workshop||'').trim()===workshop&&String(x.Department||'').trim()===department&&String(x.HeadcountID)!==id);
    if(dup)throw new Error('DUPLICATE_ROW');
    const now=new Date();
    const obj={HeadcountID:id||Utils.generateId('HC',CONFIG.SHEETS.HEADCOUNT,'HeadcountID'),Year:year,Period:period,Plant:plant,Workshop:workshop,Department:department,InsuredCount:count,Source:String(d.Source).trim(),Status:status,ApprovedBy:status==='APPROVED'?s.username:'',ApprovedDate:status==='APPROVED'?now:'',Notes:String(d.Notes||'').trim(),CreatedDate:d.CreatedDate||now,UpdatedDate:now};
    let old=null;
    if(id){ if(Utils.findRowById(CONFIG.SHEETS.HEADCOUNT,id,'HeadcountID')<2)throw new Error('NOT_FOUND'); old=Utils.updateObject(CONFIG.SHEETS.HEADCOUNT,id,'HeadcountID',obj).old; }
    else Utils.appendObject(CONFIG.SHEETS.HEADCOUNT,obj);
    Utils.writeAudit(s,id?'UPDATE':'CREATE','HEADCOUNT',obj.HeadcountID,old,obj,'SUCCESS','Số người tham gia BHXH bắt buộc');
    return Utils.ok({data:Utils.safeRows([obj])[0]},'OK');
  }
};
