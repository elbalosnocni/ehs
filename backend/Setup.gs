function setupEHS(){
  Utils.setup();
  const settings=Utils.getSheetData(CONFIG.SHEETS.SETTING);
  const defaults=[
    {Key:'SYSTEM_VERSION',Value:CONFIG.VERSION,Description:'Phiên bản ứng dụng'},
    {Key:'SCOPE_MODE',Value:'MULTI',Description:'Một công ty, nhiều nhà máy và bộ phận'},
    {Key:'RETENTION_YEARS',Value:'10',Description:'Thời hạn lưu trữ tối thiểu; không tự xóa dữ liệu'},
    {Key:'DEPLOYMENT_MODE',Value:'HYBRID',Description:'GitHub Pages + Google Apps Script'},
    {Key:'TRANSLATION_APPROVER_ROLES',Value:'Administrator,Manager',Description:'Vai trò được duyệt bản dịch Anh/Trung của danh mục (Manager = giám đốc bộ phận; Administrator giữ lại để khôi phục)'},
    {Key:'KPI_TARGET_APPROVER_ROLES',Value:'Administrator,Manager',Description:'Vai trò được duyệt mục tiêu/ngưỡng KPI (Manager = giám đốc bộ phận; Administrator giữ lại để khôi phục)'},
    {Key:'ESCALATION_DAYS',Value:'7,30',Description:'Ngưỡng ngày quá hạn để leo thang theo dõi khắc phục (mức 1: <= ngưỡng đầu, mức 2: đến ngưỡng sau, mức 3: vượt)'},
    {Key:'TNLD_COUNT_RULE',Value:'LOST_OR_FATAL',Description:'Quy tắc đếm vụ TNLĐ cho báo cáo nhà nước: LOST_OR_FATAL (ca nghỉ việc/tử vong) hoặc WITH_MEDICAL (thêm ca điều trị y tế). HSE xác nhận với Sở Nội vụ'},
    {Key:'COMPANY_NAME',Value:'CÔNG TY CỔ PHẦN LIWAYWAY VIỆT NAM',Description:'Tên đơn vị trên báo cáo nhà nước (theo biểu mẫu cổng Sở)'},
    {Key:'COMPANY_ADDRESS',Value:'Số 14, đường số 5, KCN Việt Nam-Singapore, Phường Bình Hoà, Thành phố Hồ Chí Minh',Description:'Địa chỉ trụ sở (đơn vị hành chính 02 cấp)'},
    {Key:'COMPANY_INDUSTRY',Value:'Sản xuất các loại bánh từ bột',Description:'Lĩnh vực sản xuất chính trên biểu mẫu'},
    {Key:'COMPANY_INDUSTRY_CODE',Value:'1071',Description:'Mã lĩnh vực trên biểu mẫu'},
    {Key:'COMPANY_TYPE',Value:'DN có vốn đầu tư nước ngoài (FDI)',Description:'Loại hình cơ sở'},
    {Key:'COMPANY_TYPE_CODE',Value:'1600',Description:'Mã loại hình cơ sở'},
    {Key:'KPI_DEF_VERSION',Value:CONFIG.KPI_DEF_VERSION,Description:'Phiên bản định nghĩa KPI dùng cho KPI_MONTHLY'},
    {Key:'WORKING_HOURS_POLICY',Value:'ACTUAL_APPROVED_ONLY',Description:'Chỉ tính giờ công thực tế đã duyệt; không ước tính giờ kế hoạch'}
  ];
  defaults.forEach(x=>{if(!settings.some(y=>String(y.Key)===x.Key))Utils.appendObject(CONFIG.SHEETS.SETTING,Object.assign(x,{UpdatedDate:new Date()}));});
  const users=Utils.getSheetData(CONFIG.SHEETS.USER);
  if(!users.length){const salt=Utils.randomToken().slice(0,16);Utils.appendObject(CONFIG.SHEETS.USER,{UserID:'U001',Username:'admin',PasswordHash:Utils.hash('Admin@123'+salt),PasswordSalt:salt,Password:'',Role:CONFIG.ROLES.ADMIN,Email:'',Status:'Active',FailedAttempts:0,LockedUntil:'',CreatedDate:new Date(),LastLogin:'',MustChangePassword:true,Plant:'',Department:''});Logger.log('Created admin / Admin@123 - change immediately.');}
  const lk=Lookup.seed(), org=Org.seedFromData(), areas=InspectionPlan.seedAreas(), tg=KpiTargets.seed(), tc=StateReport.seedCauses();
  Logger.log('LOOKUP added: '+lk+'; ORG_UNIT added: '+org+'; INSPECTION_AREA added: '+areas+'; KPI_TARGET proposals (DRAFT, need approval): '+tg+'; TNLD_CAUSE: '+tc+'. Run installKpiTriggers() once to schedule the nightly KPI rebuild.');
  return 'EHS Manager '+CONFIG.VERSION+' setup completed. Existing records preserved. LOOKUP +'+lk+', ORG_UNIT +'+org+', INSPECTION_AREA +'+areas+', KPI_TARGET draft +'+tg+'.';
}
