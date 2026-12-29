const WorkingHours = {
  get:function(payload){
    const s=Utils.requireAuth(payload.token,[CONFIG.ROLES.ADMIN,CONFIG.ROLES.HR,CONFIG.ROLES.HSE,CONFIG.ROLES.MANAGER,CONFIG.ROLES.VIEWER]);
    const rows=Utils.scopeRows(Utils.getSheetData(CONFIG.SHEETS.WORKING_HOURS),s,{});
    rows.sort((a,b)=>Number(b.Year)-Number(a.Year)||String(a.Plant).localeCompare(String(b.Plant))||String(a.Workshop||'').localeCompare(String(b.Workshop||''))||String(a.Department).localeCompare(String(b.Department))||String(a.Period).localeCompare(String(b.Period)));
    return Utils.ok({data:Utils.safeRows(rows)});
  },
  save:function(payload){
    const s=Utils.requireAuth(payload.token,[CONFIG.ROLES.ADMIN]);
    const d=payload.data||{};
    const year=Number(d.Year),period=String(d.Period||'').trim(),hours=Number(d.Hours);
    const plant=String(d.Plant||'').trim(),workshop=String(d.Workshop||'').trim(),department=String(d.Department||'').trim();
    if(!Number.isInteger(year)||year<2000||year>2100)throw new Error('Năm không hợp lệ.');
    if(!period)throw new Error('Vui lòng nhập kỳ: 01–12 hoặc ANNUAL.');
    if(!/^(ANNUAL|YEAR|TOTAL|0?[1-9]|1[0-2]|20\d{2}[-/](0?[1-9]|1[0-2])|T(0?[1-9]|1[0-2])|THÁNG\s*(0?[1-9]|1[0-2]))$/i.test(period))throw new Error('Kỳ không hợp lệ. Dùng 01–12 hoặc ANNUAL.');
    if(!Number.isFinite(hours)||hours<=0)throw new Error('Giờ công phải là số lớn hơn 0.');
    if(!String(d.Source||'').trim())throw new Error('Vui lòng ghi nguồn dữ liệu (bảng lương/chấm công...).');
    const status=String(d.Status||'DRAFT').toUpperCase()==='APPROVED'?'APPROVED':'DRAFT';
    const sh=Utils.sheet(CONFIG.SHEETS.WORKING_HOURS);
    const values=Utils.getSheetData(CONFIG.SHEETS.WORKING_HOURS);
    const id=String(d.HoursID||'').trim();
    const duplicate=values.find(x=>String(x.Year)===String(year)&&String(x.Period).trim().toUpperCase()===period.toUpperCase()
      &&String(x.Plant||'').trim()===plant&&String(x.Workshop||'').trim()===workshop&&String(x.Department||'').trim()===department&&String(x.HoursID)!==id);
    if(duplicate)throw new Error('Đã tồn tại giờ công cho cùng Năm/Kỳ/Nhà máy/Phân xưởng/Bộ phận. Hãy sửa dòng hiện có, không tạo dòng trùng.');
    const now=new Date();
    const obj={HoursID:id||Utils.generateId('WH',CONFIG.SHEETS.WORKING_HOURS,'HoursID'),Year:year,Period:period,Plant:plant,Workshop:workshop,Department:department,
      Hours:hours,Source:String(d.Source).trim(),ApprovedBy:status==='APPROVED'?s.username:'',ApprovedDate:status==='APPROVED'?now:'',
      Status:status,Notes:String(d.Notes||'').trim(),CreatedDate:d.CreatedDate||now,UpdatedDate:now};
    let old=null;
    if(id){const row=Utils.findRowById(CONFIG.SHEETS.WORKING_HOURS,id,'HoursID');if(row<2)throw new Error('Không tìm thấy dòng giờ công cần cập nhật.');old=Utils.updateObject(CONFIG.SHEETS.WORKING_HOURS,id,'HoursID',obj).old;}
    else Utils.appendObject(CONFIG.SHEETS.WORKING_HOURS,obj);
    Utils.writeAudit(s,id?'UPDATE':'CREATE','WORKING_HOURS',obj.HoursID,old,obj,'SUCCESS','Cập nhật giờ công thực tế');
    return Utils.ok({data:obj},'Đã lưu giờ công thực tế.');
  }
};
