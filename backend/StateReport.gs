/**
 * Báo cáo nhà nước hằng năm (giai đoạn 3): lấy số liệu tự động từ hệ thống, chỗ chưa có dữ liệu để TRỐNG và yêu cầu nhập tay.
 * Hệ thống KHÔNG nộp báo cáo: người phụ trách nhập số vào cổng của Sở (atld-sldtbxh.tphcm.gov.vn), in từ cổng, ký, đóng dấu, tải bản scan lên.
 */
const StateReport = {
  ROLES: function(){ return [CONFIG.ROLES.ADMIN,CONFIG.ROLES.HSE,CONFIG.ROLES.HR]; },
  seedCauses: function(){
    const have={}; Utils.getSheetData(CONFIG.SHEETS.LOOKUP).forEach(r=>have[r.Group+'|'+r.Code]=true); let n=0;
    StateReportEngine.CAUSES.forEach((c,i)=>{
      if(have['TNLD_CAUSE|'+c[0]]) return;
      Utils.appendObject(CONFIG.SHEETS.LOOKUP,{LookupID:Utils.generateId('LKP',CONFIG.SHEETS.LOOKUP,'LookupID'),Group:'TNLD_CAUSE',Code:c[0],vi:c[2],en:c[3],zh:c[4],Aliases:c[5],Sort:(i+1)*10,Active:true,TranslationStatus:'DRAFT',ApprovedBy:'',ApprovedDate:'',UpdatedDate:new Date()}); n++;
    });
    Lookup._idx=null; return n;
  },
  setting: function(key,def){ const s=Utils.getSheetData(CONFIG.SHEETS.SETTING).find(x=>String(x.Key)===key); return String((s&&s.Value)||def||''); },
  entries: function(year){
    const m={}; Utils.getSheetData(CONFIG.SHEETS.ANNUAL_REPORT).filter(r=>Number(r.Year)===year&&!/^archived$/i.test(String(r.Status))).forEach(r=>{ m[String(r.Key)]=r.Value; }); return m;
  },
  autoValues: function(year,tn){
    const S=StateReportEngine.S, auto={}; const emps=Utils.getSheetData(CONFIG.SHEETS.EMPLOYEE);
    const end=new Date(year,11,31), active=emps.filter(e=>{ if(!/^(active|đang làm|đang làm việc)$/i.test(S(e.Status))) return false; const h=PlanEngine.ymd(e.HireDate); return !h||h.y<=year; });
    auto.workforce_total={value:active.length,note:'Số nhân viên trạng thái Active trong EMPLOYEE (tính đến cuối năm). Phải khớp số lao động HR chốt; nếu có lao động thời vụ/ngoài danh sách hãy nhập tay.'};
    auto.workforce_female={value:active.filter(e=>StateReportEngine.FEMALE.test(S(e.Gender))).length,note:'Theo cột Gender của EMPLOYEE.'};
    let noDob=0,minor=0,u15=0; active.forEach(e=>{ const d=PlanEngine.ymd(e.DOB); if(!d){noDob++;return;} let age=end.getFullYear()-d.y-((12<d.m||(12===d.m&&31<d.d))?1:0); if(age<18) minor++; if(age<15) u15++; });
    auto.workforce_minor={value:noDob===active.length?null:minor,note:noDob?('Thiếu ngày sinh của '+noDob+' người: số này có thể thiếu.'):'Tính theo ngày sinh đến 31/12.'};
    auto.workforce_under15={value:noDob===active.length?null:u15,note:noDob?('Thiếu ngày sinh của '+noDob+' người.'):'Tính theo ngày sinh đến 31/12.'};
    auto.tnld_cases={value:tn.total.cases,note:'Theo quy tắc đếm: '+(tn.rule==='WITH_MEDICAL'?'ca nghỉ việc, tử vong và điều trị y tế':'ca nghỉ việc (LostDays>0 hoặc phân loại Nghỉ việc) và tử vong')+'.'};
    auto.tnld_fatal_cases={value:tn.total.fatalCases}; auto.tnld_persons={value:tn.total.persons,note:'Mỗi hồ sơ ACCIDENT được tính một người bị nạn.'}; auto.tnld_dead={value:tn.total.dead};
    auto.tnld_cost={value:Math.round(tn.damage.costTotalK/1000*100)/100,note:'Từ sheet COST (VND) và MEDICAL; chưa gồm thiệt hại tài sản. Khoản chưa phân loại: '+tn.damage.otherK+' nghìn đồng.'};
    auto.tnld_days={value:tn.damage.days,note:'Tổng LostDays của các vụ được tính.'};
    const ra=Utils.getSheetData(CONFIG.SHEETS.RISK_ASSESSMENT).filter(r=>!/^archived$/i.test(S(r.Status))&&(PlanEngine.ymd(r.AssessmentDate)||{}).y===year);
    auto.hazards_identified={value:ra.length?ra.length:null,note:ra.length?'Số dòng đánh giá rủi ro năm '+year+' trong RISK_ASSESSMENT. HSE xác nhận khớp với số yếu tố nhận diện.':'Chưa có đánh giá rủi ro trong năm.'};
    return auto;
  },
  get: function(payload){
    const s=Utils.requireAuth(payload.token,this.ROLES()); if(s.plant||s.workshop||s.department) throw new Error('FORBIDDEN');
    const year=Number(payload.year||new Date().getFullYear()); if(!Number.isInteger(year)||year<2000||year>2100) throw new Error('INVALID_YEAR');
    const rule=this.setting('TNLD_COUNT_RULE','LOST_OR_FATAL');
    const empIdx={}; Utils.getSheetData(CONFIG.SHEETS.EMPLOYEE).forEach(e=>empIdx[String(e.EmpID)]=e);
    const tn=StateReportEngine.tnld({year:year,rule:rule,resolve:Lookup.resolver(),employees:empIdx,accidents:Utils.getSheetData(CONFIG.SHEETS.ACCIDENT),costs:Utils.getSheetData(CONFIG.SHEETS.COST),medical:Utils.getSheetData(CONFIG.SHEETS.MEDICAL)});
    const rep=StateReportEngine.atvsld(this.autoValues(year,tn),this.entries(year));
    const lang=Lookup.lang(payload,s);
    const causes=StateReportEngine.CAUSES.map(c=>({code:c[0],group:c[1],label:c[2],vals:tn.byCode[c[0]]}));
    return Utils.ok({year:year,rule:rule,
      company:{name:this.setting('COMPANY_NAME'),address:this.setting('COMPANY_ADDRESS'),industry:this.setting('COMPANY_INDUSTRY'),industryCode:this.setting('COMPANY_INDUSTRY_CODE'),typeName:this.setting('COMPANY_TYPE'),typeCode:this.setting('COMPANY_TYPE_CODE'),receiver:'Sở Nội vụ Thành phố Hồ Chí Minh'},
      deadlines:{tnldAtvsld:{from:'2026-12-21',to:'2027-01-10'},bhtn:{to:'2027-01-15'}},
      tnld:{total:tn.total,emp:tn.emp,wkr:tn.wkr,obj:tn.obj,unclassified:tn.unclassified,causes:causes,factors:tn.factors,jobs:tn.jobs,damage:tn.damage,counted:tn.counted,excluded:tn.excluded,excludedByClass:tn.excludedByClass},
      atvsld:rep,checks:StateReportEngine.checks(rep,tn),canEdit:this.ROLES().indexOf(s.role)>=0});
  },
  save: function(payload){
    const s=Utils.requireAuth(payload.token,this.ROLES()); if(s.plant||s.workshop||s.department) throw new Error('FORBIDDEN');
    const year=Number(payload.year); if(!Number.isInteger(year)||year<2000||year>2100) throw new Error('INVALID_YEAR');
    const spec={}; StateReportEngine.ATVSLD.forEach(r=>{ if(r[0]!=='sec') spec[r[0]]=r; });
    const data=payload.data||{}, keys=Object.keys(data); let saved=0;
    const lock=LockService.getScriptLock(); lock.waitLock(30000);
    try{
      const rows=Utils.getSheetData(CONFIG.SHEETS.ANNUAL_REPORT);
      keys.forEach(k=>{
        const r=spec[k]; if(!r) throw new Error('INVALID_KEY');
        let v=data[k]; if(v===null||v===undefined) v=''; v=String(v).trim();
        if(r[4]!=='text'&&v!==''){ const n=Number(v.replace(/,/g,'')); if(isNaN(n)||n<0) throw new Error('INVALID_NUMBER'); v=n; }
        else v=Utils.sanitize(v).slice(0,200);
        const ex=rows.find(x=>Number(x.Year)===year&&String(x.Key)===k&&!/^archived$/i.test(String(x.Status)));
        if(ex){ if(String(ex.Value)===String(v)) return; const u=Utils.updateObject(CONFIG.SHEETS.ANNUAL_REPORT,ex.EntryID,'EntryID',{Value:v,UpdatedBy:s.username,UpdatedDate:new Date()}); Utils.writeAudit(s,'UPDATE','ANNUAL_REPORT',ex.EntryID,u.old,u.new,'SUCCESS',''); saved++; }
        else if(v!==''){ const o={EntryID:Utils.generateId('ANR',CONFIG.SHEETS.ANNUAL_REPORT,'EntryID'),Year:year,Key:k,Value:v,Status:'ACTIVE',UpdatedBy:s.username,UpdatedDate:new Date()}; Utils.appendObject(CONFIG.SHEETS.ANNUAL_REPORT,o); Utils.writeAudit(s,'CREATE','ANNUAL_REPORT',o.EntryID,null,o,'SUCCESS',''); saved++; }
      });
    } finally { lock.releaseLock(); }
    return Utils.ok({saved:saved});
  }
};
