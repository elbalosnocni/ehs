/**
 * KpiEngine - hàm thuần (không gọi SpreadsheetApp/PropertiesService) để tính KPI EHS.
 * Có thể chạy test bằng Node: xem tests/kpi_parity.test.js.
 * Quy tắc 3.2 được giữ nguyên: chỉ dùng giờ công đã duyệt, không ước tính, ưu tiên dữ liệu tháng.
 * Ghi chú định nghĩa: FR/TRIR/SR/tần suất TNLĐ là KPI quản trị, không thay thế chỉ tiêu bắt buộc của báo cáo nhà nước.
 */
const KpiEngine = {
  DEF_VERSION: '2026.12-p1',
  RECORDABLE_CODES: ['MEDICAL_TREATMENT','LOST_TIME','FATAL'],
  LOST_CODES: ['LOST_TIME','FATAL'],
  COUNT_FIELDS: ['Incidents','Recordable','LostTimeCases','LostDays','NearMiss','UnsafeAct','UnsafeCondition','CapaCreated','CapaClosed'],

  S: function(v){ return String(v==null?'':v).trim(); },
  truthy: function(v){ return /^(true|yes|1|có)$/i.test(String(v==null?'':v)); },

  periodMonth: function(p){
    const v=String(p||'').trim().toUpperCase();
    const m=v.match(/^(0?[1-9]|1[0-2])$/)||v.match(/^20\d{2}[-/](0?[1-9]|1[0-2])$/)||v.match(/^T(0?[1-9]|1[0-2])$/)||v.match(/^THÁNG\s*(0?[1-9]|1[0-2])$/);
    return m?Number(m[1]):0;
  },
  isMonthlyPeriod: function(p){
    const v=String(p||'').trim().toUpperCase();
    if(!v||/^(YEAR|ANNUAL|TOTAL|ALL|CẢ NĂM|CA NAM)$/.test(v)) return false;
    return /^(0?[1-9]|1[0-2])$/.test(v)||/^20\d{2}[-/](0?[1-9]|1[0-2])$/.test(v)||/^T(0?[1-9]|1[0-2])$/.test(v)||/^THÁNG\s*(0?[1-9]|1[0-2])$/.test(v);
  },
  isApproved: function(x){ return !x.Status||/approved|đã duyệt|duyet/i.test(String(x.Status)); },

  /** resolve(group, raw) -> mã danh mục hoặc null. Hợp với dữ liệu cũ nhờ regex 3.2 (parity). */
  isRecordable: function(x, resolve){
    const raw=String(x.Classification||''), c=raw.toLowerCase();
    const code=resolve?resolve('CLASSIFICATION',raw):null;
    return (!!code&&this.RECORDABLE_CODES.indexOf(code)>=0)
      ||/medical treatment|lost time|fatal|điều trị y tế|nghỉ việc|tử vong/.test(c)
      ||this.truthy(x.MedicalRequired)||this.truthy(x.LostTime)||Number(x.LostDays||0)>0;
  },
  isLostTime: function(x, resolve){
    const raw=String(x.Classification||''), c=raw.toLowerCase();
    const code=resolve?resolve('CLASSIFICATION',raw):null;
    return (!!code&&this.LOST_CODES.indexOf(code)>=0)
      ||/lost time|fatal|nghỉ việc|tử vong/.test(c)
      ||this.truthy(x.LostTime)||Number(x.LostDays||0)>0;
  },

  rate: function(n, mult, base){ return base>0 ? Number((n*mult/base).toFixed(2)) : null; },
  rates: function(t, hours){
    return { FR:this.rate(t.LostTimeCases,1000000,hours), TRIR:this.rate(t.Recordable,200000,hours), SR:this.rate(t.LostDays,1000000,hours) };
  },
  /** Tần suất TNLĐ trên 1.000 người tham gia BHXH bắt buộc (KPI quản trị; đối chiếu công thức báo cáo nhà nước trước khi nộp). */
  freqPer1000: function(cases, insured){ return this.rate(cases,1000,insured); },

  monthsFor: function(month, quarter){
    const m=Number(month||0), q=Number(quarter||0);
    if(m>=1&&m<=12) return [m];
    if(q>=1&&q<=4) return [q*3-2,q*3-1,q*3];
    return [];
  },

  /**
   * Chọn dòng giờ công / số người BHXH đã duyệt cho một phạm vi.
   * mode 'sum' (giờ công) | 'avg' (số người: trung bình các tháng).
   * Không lấy dữ liệu cấp trên chia cho cấp dưới; thiếu dữ liệu -> hasData=false.
   */
  pick: function(rows, year, scope, field, mode, months){
    const S=this.S.bind(this); scope=scope||{};
    const plant=S(scope.plant), ws=S(scope.workshop), dept=S(scope.department);
    const all=(rows||[]).filter(x=>Number(x.Year)===Number(year));
    const approved=all.filter(x=>this.isApproved(x));
    const pending=all.length-approved.length;
    const lvl={
      company:x=>!S(x.Plant)&&!S(x.Workshop)&&!S(x.Department),
      plant:x=>!!S(x.Plant)&&!S(x.Workshop)&&!S(x.Department),
      workshop:x=>!!S(x.Workshop)&&!S(x.Department),
      dept:x=>!!S(x.Department)
    };
    const inScope=x=>(!plant||S(x.Plant)===plant)&&(!ws||S(x.Workshop)===ws)&&(!dept||S(x.Department)===dept);
    let tiers;
    if(dept) tiers=['dept'];
    else if(ws) tiers=['workshop','dept'];
    else if(plant) tiers=['plant','workshop','dept'];
    else tiers=['company','plant','workshop','dept'];
    let chosen=[], tier='';
    for(let i=0;i<tiers.length&&!chosen.length;i++){
      chosen=approved.filter(x=>lvl[tiers[i]](x)&&inScope(x)); tier=tiers[i];
    }
    const monthlyRows=chosen.filter(x=>this.isMonthlyPeriod(x.Period));
    const annualRows=chosen.filter(x=>!this.isMonthlyPeriod(x.Period));
    const requested=(months&&months.length)?months.slice():[1,2,3,4,5,6,7,8,9,10,11,12];
    const partialYear=requested.length<12;
    let use, annualOnly=false;
    if(monthlyRows.length) use=monthlyRows;
    else { use=annualRows; annualOnly=mode==='sum'&&partialYear&&annualRows.length>0; }
    let valid=0, invalid=0, value=0;
    const perMonth={};
    use.forEach(x=>{
      const v=Number(x[field]);
      if(!(Number.isFinite(v)&&v>0)){ invalid++; return; }
      const m=this.isMonthlyPeriod(x.Period)?this.periodMonth(x.Period):0;
      if(m&&partialYear&&requested.indexOf(m)<0) return;
      valid++;
      if(m) perMonth[m]=(perMonth[m]||0)+v; else value+=v;
    });
    const covered=Object.keys(perMonth).map(Number).sort((a,b)=>a-b);
    if(covered.length){
      const total=covered.reduce((a,m)=>a+perMonth[m],0);
      value=mode==='avg'?total/covered.length:total;
    }
    if(annualOnly){ value=0; valid=0; }
    // Giữ nguyên ngữ nghĩa 3.2: months = các tháng có dữ liệu của dòng tháng đã chọn
    const allMonths=[...new Set(monthlyRows.filter(x=>Number(x[field])>0).map(x=>this.periodMonth(x.Period)).filter(Boolean))].sort((a,b)=>a-b);
    const monthsOut=allMonths.filter(m=>requested.indexOf(m)>=0);
    const missing=monthlyRows.length?requested.filter(m=>monthsOut.indexOf(m)<0):[];
    return { value:value, hasData:valid>0, valid:valid, invalid:invalid, pending:pending, tier:tier,
      monthly:monthlyRows.length>0, annualOnly:annualOnly, months:monthsOut, missing:missing,
      partial:monthlyRows.length>0&&missing.length>0 };
  },

  /** Trạng thái giờ công dạng mã (frontend dịch theo ngôn ngữ). legacyValue = SETTING WORKING_HOURS_<year> nếu có. */
  hoursStatus: function(info, legacyValue, scope){
    scope=scope||{};
    const noScope=!this.S(scope.plant)&&!this.S(scope.workshop)&&!this.S(scope.department);
    let value=info.value, source=info.hasData?'WORKING_HOURS':'NOT_CONFIGURED', status, legacy=false;
    if(!info.hasData&&noScope&&!info.annualOnly&&Number(legacyValue)>0){ value=Number(legacyValue); source='SETTING'; legacy=true; }
    if(info.annualOnly) status='ANNUAL_ONLY';
    else if(info.hasData) status=info.partial?'PARTIAL':'READY';
    else status=legacy?'LEGACY_SETTING':'MISSING';
    return { hours:value>0?value:0, source:source, status:status, months:info.months, missing:info.missing, rows:info.hasData?info.valid:(legacy?1:0), pending:info.pending, tier:info.tier };
  },

  /**
   * Tổng hợp số đếm thô theo Năm-Tháng-Nhà máy-Phân xưởng-Phòng ban.
   * input: {accidents, bhxh, capa, nearMiss, unsafeAct, unsafeCondition}
   */
  aggregateMonthly: function(input, resolve, computedAt){
    const S=this.S.bind(this), out={};
    const row=(y,m,x)=>{
      const p=S(x.Plant), w=S(x.Workshop), d=S(x.Department), k=[y,m,p,w,d].join('|');
      if(!out[k]){ out[k]={Key:k,Year:y,Month:m,Plant:p,Workshop:w,Department:d}; this.COUNT_FIELDS.forEach(f=>out[k][f]=0); out[k].ComputedAt=computedAt||''; out[k].DefVersion=this.DEF_VERSION; }
      return out[k];
    };
    const ymd=v=>{ if(v===''||v==null) return null; const d=v instanceof Date?v:new Date(v); return isNaN(d.getTime())?null:{y:d.getFullYear(),m:d.getMonth()+1}; };
    const bh={};
    (input.bhxh||[]).forEach(b=>{
      const id=S(b.AccidentID); const t=ymd(b.StartDate||b.CreatedDate); if(!id||!t) return;
      const k=id+'|'+t.y; bh[k]=Math.max(bh[k]||0,Number(b.TotalDaysOff||0)||0);
    });
    const accById={};
    (input.accidents||[]).forEach(a=>{
      accById[S(a.AccidentID)]=a;
      const t=ymd(a.IncidentDate); if(!t) return;
      const r=row(t.y,t.m,a);
      r.Incidents++;
      if(this.isRecordable(a,resolve)) r.Recordable++;
      if(this.isLostTime(a,resolve)) r.LostTimeCases++;
      let days=Math.max(0,Number(a.LostDays||0)||0);
      const b=bh[S(a.AccidentID)+'|'+t.y]; if(b!==undefined) days=Math.max(days,b);
      r.LostDays+=days;
    });
    [['nearMiss','NearMiss','EventDate'],['unsafeAct','UnsafeAct','EventDate'],['unsafeCondition','UnsafeCondition','EventDate']].forEach(c=>{
      (input[c[0]]||[]).forEach(x=>{
        if(S(x.Status)==='Archived') return;
        const t=ymd(x[c[2]]); if(!t) return; row(t.y,t.m,x)[c[1]]++;
      });
    });
    (input.capa||[]).forEach(c=>{
      const a=accById[S(c.AccidentID)]||c;
      const scope={Plant:S(a.Plant)||S(c.Plant),Workshop:S(a.Workshop)||S(c.Workshop),Department:S(a.Department)||S(c.Department)};
      const created=ymd(c.CreatedDate); if(created) row(created.y,created.m,scope).CapaCreated++;
      const closed=ymd(c.ClosedDate); if(closed) row(closed.y,closed.m,scope).CapaClosed++;
    });
    return Object.keys(out).sort().map(k=>out[k]);
  },

  /** Cộng các dòng KPI_MONTHLY đã lọc. */
  totals: function(rows){
    const t={}; this.COUNT_FIELDS.forEach(f=>t[f]=0);
    (rows||[]).forEach(r=>this.COUNT_FIELDS.forEach(f=>t[f]+=Number(r[f]||0)));
    return t;
  },
  filterMonthly: function(rows, year, scope, months){
    const S=this.S.bind(this); scope=scope||{};
    return (rows||[]).filter(r=>Number(r.Year)===Number(year)
      &&(!months||!months.length||months.indexOf(Number(r.Month))>=0)
      &&(!S(scope.plant)||S(r.Plant)===S(scope.plant))
      &&(!S(scope.workshop)||S(r.Workshop)===S(scope.workshop))
      &&(!S(scope.department)||S(r.Department)===S(scope.department)));
  },
  monthlySeries: function(rows, field){
    const a=Array(12).fill(0);
    (rows||[]).forEach(r=>{ const m=Number(r.Month); if(m>=1&&m<=12) a[m-1]+=Number(r[field]||0); });
    return a;
  },
  /** So sánh: {value, previous, delta, pct} (pct null nếu kỳ trước = 0 hoặc thiếu). */
  compare: function(cur, prev){
    if(cur==null||prev==null) return {value:cur==null?null:cur,previous:prev==null?null:prev,delta:null,pct:null};
    const d=Number((cur-prev).toFixed(2));
    return {value:cur,previous:prev,delta:d,pct:prev>0?Number(((cur-prev)*100/prev).toFixed(1)):null};
  },
  /**
   * Tóm tắt một kỳ cho một phạm vi từ bảng KPI_MONTHLY + giờ công + số người BHXH.
   * Giữ ngữ nghĩa 3.2: khi có giờ công theo tháng, tử số FR/TRIR/SR chỉ lấy các tháng có giờ công.
   */
  periodSummary: function(monthly, hoursRows, headRows, year, scope, months, legacyHours){
    const rows=this.filterMonthly(monthly,year,scope,months);
    const hinfo=this.pick(hoursRows,year,scope,'Hours','sum',months);
    const hs=this.hoursStatus(hinfo,legacyHours,scope);
    const rateRows=(hinfo.monthly&&hinfo.months.length)?rows.filter(r=>hinfo.months.indexOf(Number(r.Month))>=0):rows;
    const tAll=this.totals(rows), tRate=this.totals(rateRows);
    const rates=hs.hours>0?this.rates(tRate,hs.hours):{FR:null,TRIR:null,SR:null};
    const hc=this.pick(headRows,year,scope,'InsuredCount','avg',months);
    const insured=hc.hasData?Math.round(hc.value*100)/100:null;
    const freq=hc.hasData?this.freqPer1000(tAll.Recordable,hc.value):null;
    return { rows:rows, tAll:tAll, tRate:tRate, hours:hs, rates:rates, insured:insured, headcountStatus:hc.hasData?(hc.partial?'PARTIAL':(hc.annualOnly?'ANNUAL_ONLY':'READY')):(hc.annualOnly?'ANNUAL_ONLY':'MISSING'), accidentFreq1000:freq };
  }
};
