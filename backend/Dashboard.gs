const Dashboard = {
  getStats:function(payload){
    payload=payload||{};
    const s=Utils.requireAuth(payload.token);
    const year=Number(payload.year||new Date().getFullYear());
    if(!Number.isInteger(year)||year<2000||year>2100) throw new Error('Năm báo cáo không hợp lệ.');
    const plant=String(payload.plant||s.plant||'').trim();
    const department=String(payload.department||s.department||'').trim();
    if(s.plant&&plant!==String(s.plant)) throw new Error('FORBIDDEN');
    if(s.department&&department!==String(s.department)) throw new Error('FORBIDDEN');

    const allAccidents=Utils.getSheetData(CONFIG.SHEETS.ACCIDENT);
    let accidents=Utils.scopeRows(allAccidents,s,{plant:plant,department:department}).filter(a=>{
      const d=new Date(a.IncidentDate);return !isNaN(d)&&d.getFullYear()===year;
    });
    const employeeRows=Utils.scopeRows(Utils.getSheetData(CONFIG.SHEETS.EMPLOYEE),s,{});
    const employees=Utils.scopeRows(employeeRows,s,{plant:plant,department:department}).filter(e=>String(e.Status||'Active').toLowerCase()!=='inactive');
    const allCapa=Utils.getSheetData(CONFIG.SHEETS.CAPA);
    const accidentById={}; allAccidents.forEach(a=>accidentById[String(a.AccidentID)]=a);
    const capa=allCapa.filter(c=>{
      const a=accidentById[String(c.AccidentID)]||c;
      return (!plant||String(a.Plant||c.Plant||'')===plant)&&(!department||String(a.Department||c.Department||'')===department)
        &&(!s.plant||String(a.Plant||c.Plant||'')===String(s.plant))
        &&(!s.department||String(a.Department||c.Department||'')===String(s.department));
    });
    const allInv=Utils.getSheetData(CONFIG.SHEETS.INVESTIGATION);
    const hoursInfo=this.getWorkingHours(year,plant,department,s);
    if(hoursInfo.months&&hoursInfo.months.length){
      const covered=new Set(hoursInfo.months);
      accidents=accidents.filter(a=>{const d=new Date(a.IncidentDate);return !isNaN(d)&&covered.has(d.getMonth()+1);});
    }
    const incidentIds=new Set(accidents.map(a=>String(a.AccidentID)));
    const inv=allInv.filter(i=>incidentIds.has(String(i.AccidentID)));
    const daysByIncident={};
    accidents.forEach(a=>daysByIncident[String(a.AccidentID)]=Math.max(0,Number(a.LostDays||0)));
    Utils.scopeRows(Utils.getSheetData(CONFIG.SHEETS.BHXH),s,{plant:plant,department:department})
      .filter(x=>{const d=new Date(x.StartDate||x.CreatedDate);return !isNaN(d)&&d.getFullYear()===year;})
      .forEach(x=>{const id=String(x.AccidentID||'');if(id&&incidentIds.has(id))daysByIncident[id]=Math.max(daysByIncident[id]||0,Number(x.TotalDaysOff||0));});
    const lostDays=Object.values(daysByIncident).reduce((a,b)=>a+b,0);

    const recordable=accidents.filter(x=>this.isRecordable(x)).length;
    const lostTimeCases=accidents.filter(x=>this.isLostTime(x)).length;
    const hours=hoursInfo.hours;
    const monthly=Array(12).fill(0),dept={},cause={},severity={};
    accidents.forEach(a=>{const d=new Date(a.IncidentDate);if(!isNaN(d))monthly[d.getMonth()]++;const k=a.Department||'Khác';dept[k]=(dept[k]||0)+1;const c=a.ImmediateCause||a.InjuryFactor||'Chưa phân loại';cause[c]=(cause[c]||0)+1;const sv=a.Severity||'Chưa phân loại';severity[sv]=(severity[sv]||0)+1;});
    const overdue=capa.filter(c=>c.DueDate&&String(c.Status)!=='Đã đóng'&&new Date(c.DueDate)<new Date()).length;
    const fmtRate=(n,m)=>hours>0?(n*m/hours).toFixed(2):null;
    const hourMaster=Utils.scopeRows(Utils.getSheetData(CONFIG.SHEETS.WORKING_HOURS),s,{});
    const plants=[...new Set([...Utils.scopeRows(allAccidents,s,{}),...employeeRows,...hourMaster].map(x=>String(x.Plant||'').trim()).filter(Boolean))].sort();
    const departments=[...new Set([...Utils.scopeRows(allAccidents,s,{plant:plant}),...Utils.scopeRows(employeeRows,s,{plant:plant}),...Utils.scopeRows(hourMaster,s,{plant:plant})].map(x=>String(x.Department||'').trim()).filter(Boolean))].sort();
    return Utils.ok({year:year,filters:{plant:plant,department:department,plants:plants,departments:departments},
      kpi:{employee:employees.length,accident:accidents.length,recordable:recordable,lostTimeCases:lostTimeCases,lostDays:lostDays,
        workingHours:hours>0?hours:null,workingHoursSource:hoursInfo.source,workingHoursStatus:hoursInfo.status,
        workingHoursMessage:hoursInfo.message,workingHoursRows:hoursInfo.rows,workingHoursPending:hoursInfo.pending,workingHoursMonths:hoursInfo.months||[],
        FR:fmtRate(lostTimeCases,1000000),TRIR:fmtRate(recordable,200000),SR:fmtRate(lostDays,1000000),
        openCapa:capa.filter(c=>String(c.Status)!=='Đã đóng').length,overdueCapa:overdue,
        openInvestigation:inv.filter(i=>String(i.Status)!=='Đã phê duyệt').length},
      charts:{monthly:monthly,department:this.map(dept),cause:this.map(cause),severity:this.map(severity)}});
  },
  getWorkingHours:function(year,plant,department,user){
    let rows=Utils.getSheetData(CONFIG.SHEETS.WORKING_HOURS).filter(x=>Number(x.Year)===year);
    rows=Utils.scopeRows(rows,user,{plant:plant,department:department});
    const approved=rows.filter(x=>!x.Status||/approved|đã duyệt|duyet/i.test(String(x.Status)));
    const pending=rows.length-approved.length;
    let chosen=[],scopeLabel='';
    if(department){
      chosen=approved.filter(x=>String(x.Department||'').trim()===department&&(!plant||String(x.Plant||'').trim()===plant));
      scopeLabel='BỘ PHẬN';
    }else if(plant){
      chosen=approved.filter(x=>String(x.Plant||'').trim()===plant&&!String(x.Department||'').trim());
      if(!chosen.length) chosen=approved.filter(x=>String(x.Plant||'').trim()===plant&&String(x.Department||'').trim());
      scopeLabel='NHÀ MÁY';
    }else{
      chosen=approved.filter(x=>!String(x.Plant||'').trim()&&!String(x.Department||'').trim());
      if(!chosen.length) chosen=approved.filter(x=>String(x.Plant||'').trim()&&!String(x.Department||'').trim());
      if(!chosen.length) chosen=approved.filter(x=>String(x.Department||'').trim());
      scopeLabel='TOÀN CÔNG TY';
    }
    // Nếu có dữ liệu tháng, chỉ cộng các kỳ tháng; không cộng trùng dòng tổng năm.
    const monthly=chosen.filter(x=>this.isMonthlyPeriod(x.Period));
    if(monthly.length) chosen=monthly;
    else chosen=chosen.filter(x=>!this.isMonthlyPeriod(x.Period));
    let total=0,valid=0,invalid=0;
    chosen.forEach(x=>{const h=Number(x.Hours);if(Number.isFinite(h)&&h>0){total+=h;valid++;}else invalid++;});
    const hasData=valid>0;
    const months=[...new Set(monthly.filter(x=>Number(x.Hours)>0).map(x=>this.periodMonth(x.Period)).filter(Boolean))].sort((a,b)=>a-b);
    const partial=monthly.length>0&&months.length<12;
    let setting=null;
    if(!hasData&&!plant&&!department){
      setting=Utils.getSheetData(CONFIG.SHEETS.SETTING).find(x=>String(x.Key)==='WORKING_HOURS_'+year);
      const n=setting?Number(setting.Value):0;
      if(Number.isFinite(n)&&n>0){total=n;valid=1;}
    }
    const status=hasData?(partial?'PARTIAL':'READY'):(setting&&valid?'LEGACY_SETTING':'MISSING');
    const message=hasData?(partial?'Đã nạp giờ công theo các tháng '+months.map(m=>String(m).padStart(2,'0')).join(', ')+'. KPI chỉ so sánh tai nạn trong các tháng đã có giờ công.':'Đã nạp đủ dữ liệu giờ công thực tế theo '+scopeLabel+'.'):
      (status==='LEGACY_SETTING'?'Đang dùng tổng giờ công năm cũ trong SETTING; nên chuyển sang WORKING_HOURS để quản lý theo nhà máy/bộ phận.':
      'Chưa có giờ công thực tế đã duyệt cho phạm vi '+(department?'bộ phận '+department:plant?'nhà máy '+plant:'toàn công ty')+'. Hãy nhập WORKING_HOURS theo năm/kỳ/nhà máy/bộ phận.');
    return {hours:total,source:hasData?'WORKING_HOURS':(status==='LEGACY_SETTING'?'SETTING':'NOT_CONFIGURED'),status:status,
      message:message,rows:valid,pending:pending,invalid:invalid,months:months};
  },
  periodMonth:function(p){
    const v=String(p||'').trim().toUpperCase();
    let m=v.match(/^(0?[1-9]|1[0-2])$/)||v.match(/^20\d{2}[-/](0?[1-9]|1[0-2])$/)||v.match(/^T(0?[1-9]|1[0-2])$/)||v.match(/^THÁNG\s*(0?[1-9]|1[0-2])$/);
    return m?Number(m[1]):0;
  },
  isMonthlyPeriod:function(p){
    const v=String(p||'').trim().toUpperCase();
    if(!v||/^(YEAR|ANNUAL|TOTAL|ALL|CẢ NĂM|CA NAM)$/.test(v))return false;
    return /^(0?[1-9]|1[0-2])$/.test(v)||/^20\d{2}[-/](0?[1-9]|1[0-2])$/.test(v)||/^T(0?[1-9]|1[0-2])$/.test(v)||/^THÁNG\s*(0?[1-9]|1[0-2])$/.test(v);
  },
  isRecordable:function(x){
    const c=String(x.Classification||'').toLowerCase();
    return /medical treatment|lost time|fatal|điều trị y tế|nghỉ việc|tử vong/.test(c)||
      /^(true|yes|1|có)$/i.test(String(x.MedicalRequired||''))||
      /^(true|yes|1|có)$/i.test(String(x.LostTime||''))||Number(x.LostDays||0)>0;
  },
  isLostTime:function(x){
    const c=String(x.Classification||'').toLowerCase();
    return /lost time|fatal|nghỉ việc|tử vong/.test(c)||
      /^(true|yes|1|có)$/i.test(String(x.LostTime||''))||Number(x.LostDays||0)>0;
  },
  map:function(o){return {labels:Object.keys(o),data:Object.values(o)};},
  getPublicStats:function(payload){
    const year=Math.max(2000,Math.min(2100,Number(payload.year||new Date().getFullYear())));
    const countYear=(sheet,dateFields)=>Utils.getSheetData(sheet).filter(r=>{const raw=dateFields.map(k=>r[k]).find(Boolean);const d=raw?new Date(raw):null;return d&&!isNaN(d)&&d.getFullYear()===year;});
    const incidents=countYear(CONFIG.SHEETS.ACCIDENT,['IncidentDate']);
    const near=countYear(CONFIG.SHEETS.NEAR_MISS,['EventDate']);
    const unsafeAct=countYear(CONFIG.SHEETS.UNSAFE_ACT,['EventDate']);
    const unsafeCondition=countYear(CONFIG.SHEETS.UNSAFE_CONDITION,['EventDate']);
    const inspections=countYear(CONFIG.SHEETS.INSPECTION,['InspectionDate']);
    const trainings=countYear(CONFIG.SHEETS.TRAINING,['TrainingDate']);
    const risks=countYear(CONFIG.SHEETS.RISK_ASSESSMENT,['AssessmentDate']);
    const capa=Utils.getSheetData(CONFIG.SHEETS.CAPA).filter(x=>{const raw=x.CompletedDate||x.CreatedDate||x.DueDate;const d=raw?new Date(raw):null;return d&&!isNaN(d)&&d.getFullYear()===year;});
    const closed=capa.filter(x=>/đã đóng|closed|verified/i.test(String(x.Status||''))).length;
    const monthly=Array(12).fill(0);incidents.forEach(x=>{const d=new Date(x.IncidentDate);if(!isNaN(d))monthly[d.getMonth()]++;});
    return Utils.ok({year:year,public:true,kpi:{incident:incidents.length,nearMiss:near.length,unsafeAct:unsafeAct.length,unsafeCondition:unsafeCondition.length,capaClosed:closed,capaTotal:capa.length,inspection:inspections.length,training:trainings.length,riskAssessment:risks.length,trainingAttendees:trainings.reduce((n,x)=>n+Number(x.AttendeeCount||0),0)},charts:{monthly:monthly}});
  }
};
