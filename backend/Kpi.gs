/**
 * Kpi - phần nối với Google Sheets cho KpiEngine: dựng KPI_MONTHLY, Dashboard V2, trigger đêm.
 * Dashboard V2 đọc bảng tổng hợp KPI_MONTHLY; bảng tự làm mới khi sheet nguồn có ghi mới (cờ KPI_DIRTY_AT)
 * và khi đổi phiên bản định nghĩa KPI.
 */
const Kpi = {
  rebuild: function(){
    const lock=LockService.getScriptLock(); lock.waitLock(30000);
    try{
      const props=PropertiesService.getScriptProperties();
      const startedAt=Date.now();
      const input={
        accidents:Utils.getSheetData(CONFIG.SHEETS.ACCIDENT), bhxh:Utils.getSheetData(CONFIG.SHEETS.BHXH), capa:Utils.getSheetData(CONFIG.SHEETS.CAPA),
        nearMiss:Utils.getSheetData(CONFIG.SHEETS.NEAR_MISS), unsafeAct:Utils.getSheetData(CONFIG.SHEETS.UNSAFE_ACT), unsafeCondition:Utils.getSheetData(CONFIG.SHEETS.UNSAFE_CONDITION)
      };
      const rows=KpiEngine.aggregateMonthly(input,Lookup.resolver(),new Date());
      const sh=Utils.ensureSheet(CONFIG.SHEETS.KPI_MONTHLY,CONFIG.HEADERS.KPI_MONTHLY);
      const hdr=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
      if(sh.getLastRow()>1) sh.getRange(2,1,sh.getLastRow()-1,sh.getLastColumn()).clearContent();
      if(rows.length) sh.getRange(2,1,rows.length,hdr.length).setValues(rows.map(r=>hdr.map(h=>r[h]===undefined?'':r[h])));
      props.setProperty('KPI_COMPUTED_AT',String(startedAt));
      props.setProperty('KPI_DEF_VERSION',KpiEngine.DEF_VERSION);
      return rows.length;
    } finally { lock.releaseLock(); }
  },
  ensureFresh: function(){
    const p=PropertiesService.getScriptProperties();
    const dirty=Number(p.getProperty('KPI_DIRTY_AT')||0), done=Number(p.getProperty('KPI_COMPUTED_AT')||0);
    const sh=Utils.sheet(CONFIG.SHEETS.KPI_MONTHLY);
    const empty=!sh||sh.getLastRow()<2;
    const verStale=(p.getProperty('KPI_DEF_VERSION')||'')!==KpiEngine.DEF_VERSION;
    if(!empty&&!verStale&&dirty<=done) return {stale:false,computedAt:done};
    try{ this.rebuild(); return {stale:false,computedAt:Number(p.getProperty('KPI_COMPUTED_AT')||0)}; }
    catch(e){ if(empty) throw e; return {stale:true,computedAt:done}; }
  },
  rebuildAction: function(payload){
    const s=Utils.requireAuth(payload.token,[CONFIG.ROLES.ADMIN]);
    const n=this.rebuild(); Utils.writeAudit(s,'REBUILD_KPI','KPI_MONTHLY','',null,{rows:n,def:KpiEngine.DEF_VERSION},'SUCCESS','');
    return Utils.ok({rows:n,defVersion:KpiEngine.DEF_VERSION});
  },

  today: function(){ return Utils.date(new Date()); },
  isClosedCapa: function(c, resolve){
    const code=resolve('CAPA_STATUS',c.Status);
    return code?code==='CLOSED':String(c.Status||'').trim()==='Đã đóng';
  },

  dashboard: function(payload){
    payload=payload||{};
    const s=Utils.requireAuth(payload.token);
    const lang=Lookup.lang(payload,s);
    const year=Number(payload.year||new Date().getFullYear());
    if(!Number.isInteger(year)||year<2000||year>2100) throw new Error('INVALID_YEAR');
    const months=KpiEngine.monthsFor(payload.month,payload.quarter);
    const plant=String(payload.plant||s.plant||'').trim(), workshop=String(payload.workshop||s.workshop||'').trim(), department=String(payload.department||s.department||'').trim();
    if(s.plant&&plant!==String(s.plant)) throw new Error('FORBIDDEN');
    if(s.workshop&&workshop!==String(s.workshop)) throw new Error('FORBIDDEN');
    if(s.department&&department!==String(s.department)) throw new Error('FORBIDDEN');
    const scope={plant:plant,workshop:workshop,department:department};

    const fresh=this.ensureFresh();
    const monthly=Utils.getSheetData(CONFIG.SHEETS.KPI_MONTHLY);
    const hoursRows=Utils.scopeRows(Utils.getSheetData(CONFIG.SHEETS.WORKING_HOURS),s,{});
    const headRows=Utils.scopeRows(Utils.getSheetData(CONFIG.SHEETS.HEADCOUNT),s,{});
    const settings=Utils.getSheetData(CONFIG.SHEETS.SETTING);
    const legacy=y=>{ const x=settings.find(z=>String(z.Key)==='WORKING_HOURS_'+y); const n=x?Number(x.Value):0; return n>0?n:0; };
    const monthlyScoped=Utils.scopeRows(monthly,s,{});
    const cur=KpiEngine.periodSummary(monthlyScoped,hoursRows,headRows,year,scope,months,legacy(year));
    const prev=KpiEngine.periodSummary(monthlyScoped,hoursRows,headRows,year-1,scope,months,legacy(year-1));

    // Nguồn thao tác trực tiếp (một lần đọc mỗi sheet): tai nạn cho biểu đồ nguyên nhân/mức độ, CAPA, điều tra, nhân sự
    const resolve=Lookup.resolver();
    const accAll=Utils.getSheetData(CONFIG.SHEETS.ACCIDENT);
    const inPeriod=d=>{ const t=new Date(d); return !isNaN(t)&&t.getFullYear()===year&&(!months.length||months.indexOf(t.getMonth()+1)>=0); };
    const accidents=Utils.scopeRows(accAll,s,scope).filter(a=>inPeriod(a.IncidentDate));
    const accById={}; accAll.forEach(a=>accById[String(a.AccidentID)]=a);
    const capaScoped=Utils.getSheetData(CONFIG.SHEETS.CAPA).filter(c=>{
      const a=accById[String(c.AccidentID)]||c;
      return (!scope.plant||String(a.Plant||c.Plant||'')===scope.plant)&&(!scope.workshop||String(a.Workshop||c.Workshop||'')===scope.workshop)&&(!scope.department||String(a.Department||c.Department||'')===scope.department)
        &&(!s.plant||String(a.Plant||c.Plant||'')===String(s.plant))&&(!s.workshop||String(a.Workshop||c.Workshop||'')===String(s.workshop))&&(!s.department||String(a.Department||c.Department||'')===String(s.department));
    });
    const today=this.today();
    const openCapa=capaScoped.filter(c=>!this.isClosedCapa(c,resolve));
    const overdueCapa=openCapa.filter(c=>c.DueDate&&Utils.date(c.DueDate)&&Utils.date(c.DueDate)<today);
    const incidentIds=new Set(accidents.map(a=>String(a.AccidentID)));
    const openInv=Utils.getSheetData(CONFIG.SHEETS.INVESTIGATION).filter(i=>incidentIds.has(String(i.AccidentID))&&String(i.Status)!=='Đã phê duyệt').length;
    const employees=Utils.scopeRows(Utils.getSheetData(CONFIG.SHEETS.EMPLOYEE),s,scope).filter(e=>String(e.Status||'Active').toLowerCase()!=='inactive').length;

    const cause={}, severity={};
    accidents.forEach(a=>{
      const c=a.ImmediateCause||a.InjuryFactor||''; cause[c]=(cause[c]||0)+1;
      const code=resolve('SEVERITY',a.Severity)||''; const key=code||String(a.Severity||''); severity[key]=(severity[key]||0)+1;
    });
    const mapOut=(o,labeler)=>{ const keys=Object.keys(o).sort((a,b)=>o[b]-o[a]); return {keys:keys,labels:keys.map(labeler),data:keys.map(k=>o[k])}; };

    // Phân tích theo cấp tổ chức kế tiếp
    const level=!scope.plant?'plant':(!scope.workshop?'workshop':'department');
    const rowsInScope=KpiEngine.filterMonthly(monthlyScoped,year,scope,months);
    const field={plant:'Plant',workshop:'Workshop',department:'Department'}[level];
    const typeOf={plant:'PLANT',workshop:'WORKSHOP',department:'DEPARTMENT'}[level];
    const units={}; rowsInScope.forEach(r=>{ const k=String(r[field]||''); units[k]=true; });
    const breakdown=Object.keys(units).map(k=>{
      const sc=Object.assign({},scope); sc[level]=k;
      const sub=k===''?null:KpiEngine.periodSummary(monthlyScoped,hoursRows,headRows,year,sc,months,0);
      const t=KpiEngine.totals(rowsInScope.filter(r=>String(r[field]||'')===k));
      return {value:k,label:k?Org.label(typeOf,k,lang):'',incidents:t.Incidents,recordable:t.Recordable,lostTimeCases:t.LostTimeCases,lostDays:t.LostDays,nearMiss:t.NearMiss,FR:sub?sub.rates.FR:null,TRIR:sub?sub.rates.TRIR:null,hoursStatus:sub?sub.hours.status:'MISSING'};
    }).sort((a,b)=>b.incidents-a.incidents||String(a.label).localeCompare(String(b.label)));

    // Bộ lọc
    const orgRes=Org.listFor(s,lang);
    let options;
    if(orgRes.length){
      const pick=t=>orgRes.filter(u=>u.Type===t).map(u=>({value:u.value,label:u.label,parentValue:u.parentValue||''}));
      options={plants:pick('PLANT'),workshops:pick('WORKSHOP'),departments:pick('DEPARTMENT')};
    } else {
      const uniq=f=>[...new Set(monthlyScoped.map(r=>String(r[f]||'')).filter(Boolean))].sort().map(v=>({value:v,label:v,parentValue:''}));
      options={plants:uniq('Plant'),workshops:uniq('Workshop'),departments:uniq('Department')};
    }

    const yearRows=KpiEngine.filterMonthly(monthlyScoped,year,scope,[]);
    const series=f=>KpiEngine.monthlySeries(yearRows,f);
    const cmp=(a,b)=>KpiEngine.compare(a,b);
    const k=cur;
    // Giai đoạn 2: khắc phục, kế hoạch kiểm tra, mục tiêu đã duyệt
    const rem=Remediation.compute(s,scope,year,months).summary;
    const insp=InspectionPlan.completion(s,scope,year,months);
    const fatalities=accidents.filter(a=>resolve('CLASSIFICATION',a.Classification)==='FATAL'||/fatal|tử vong/i.test(String(a.Classification||''))).length;
    const targets=PlanEngine.evaluate(Utils.getSheetData(CONFIG.SHEETS.KPI_TARGET),year,scope,{TRIR:k.rates.TRIR,FR:k.rates.FR,SR:k.rates.SR,FATALITY:fatalities,CAPA_ONTIME:rem.onTimeRate,INSPECTION_COMPLETION:insp.rate});
    return Utils.ok({
      year:year, months:months, lang:lang, stale:fresh.stale, computedAt:fresh.computedAt, defVersion:KpiEngine.DEF_VERSION,
      filters:{plant:plant,workshop:workshop,department:department,options:options},
      kpi:{
        employee:employees, incident:k.tAll.Incidents, recordable:k.tAll.Recordable, lostTimeCases:k.tAll.LostTimeCases, lostDays:k.tAll.LostDays,
        nearMiss:k.tAll.NearMiss, unsafeAct:k.tAll.UnsafeAct, unsafeCondition:k.tAll.UnsafeCondition, capaCreated:k.tAll.CapaCreated, capaClosed:k.tAll.CapaClosed,
        rateBase:{incident:k.tRate.Incidents,recordable:k.tRate.Recordable,lostTimeCases:k.tRate.LostTimeCases,lostDays:k.tRate.LostDays},
        FR:k.rates.FR, TRIR:k.rates.TRIR, SR:k.rates.SR,
        workingHours:k.hours.hours>0?k.hours.hours:null, hours:k.hours,
        insured:k.insured, headcountStatus:k.headcountStatus, accidentFreq1000:k.accidentFreq1000,
        openCapa:openCapa.length, overdueCapa:overdueCapa.length, openInvestigation:openInv,
        missingWorkshop:rowsInScope.filter(r=>!String(r.Workshop||'')).reduce((a,r)=>a+Number(r.Incidents||0),0)
      },
      fatalities:fatalities, targets:targets,
      remediation:{total:rem.total,open:rem.open,overdue:rem.overdue,noDue:rem.noDue,levels:rem.levels,buckets:rem.buckets,onTimeRate:rem.onTimeRate,doneInPeriod:rem.doneInPeriod,onTime:rem.onTime,late:rem.late,unknownDoneDate:rem.unknownDoneDate,byDepartment:rem.byDepartment.slice(0,5),bySource:rem.bySource},
      inspection:{planned:insp.planned,done:insp.done,missed:insp.missed,rate:insp.rate,monthsCounted:insp.monthsCounted},
      compare:{
        incident:cmp(k.tAll.Incidents,prev.tAll.Incidents), recordable:cmp(k.tAll.Recordable,prev.tAll.Recordable), lostTimeCases:cmp(k.tAll.LostTimeCases,prev.tAll.LostTimeCases),
        lostDays:cmp(k.tAll.LostDays,prev.tAll.LostDays), nearMiss:cmp(k.tAll.NearMiss,prev.tAll.NearMiss),
        FR:cmp(k.rates.FR,prev.rates.FR), TRIR:cmp(k.rates.TRIR,prev.rates.TRIR), SR:cmp(k.rates.SR,prev.rates.SR), accidentFreq1000:cmp(k.accidentFreq1000,prev.accidentFreq1000)
      },
      charts:{
        monthly:{incident:series('Incidents'),recordable:series('Recordable'),nearMiss:series('NearMiss'),unsafe:series('UnsafeAct').map((v,i)=>v+series('UnsafeCondition')[i])},
        breakdown:{level:level,rows:breakdown},
        cause:mapOut(cause,k=>k),
        severity:mapOut(severity,k=>k?Lookup.label('SEVERITY',k,lang):'')
      }
    });
  }
};

/** Trigger đêm: dựng lại KPI_MONTHLY, dọn phiên hết hạn. Chạy installKpiTriggers() một lần bằng tài khoản quản trị. */
function kpiNightly(){ Kpi.rebuild(); Utils.cleanupSessions(); }
function installKpiTriggers(){
  ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='kpiNightly').forEach(t=>ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('kpiNightly').timeBased().everyDays(1).atHour(2).inTimezone(CONFIG.TIMEZONE).create();
  return 'OK';
}
