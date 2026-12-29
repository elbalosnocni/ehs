/**
 * Theo dõi khắc phục: gom CAPA, Unsafe Act, Unsafe Condition và phát hiện từ Inspection về một danh sách thống nhất.
 * Nguyên tắc:
 *  - CAPA: trạng thái theo LOOKUP CAPA_STATUS; ngày hoàn thành = CompletedDate | ClosedDate | VerifiedDate.
 *  - Inspection: chỉ các dòng có phát hiện (Finding); ngày hoàn thành = VerifiedDate.
 *  - Unsafe Act/Condition: hệ thống KHÔNG lưu ngày hoàn thành, nên chỉ tính quá hạn/đang mở; không đưa vào tỷ lệ đóng đúng hạn.
 *  - Quá hạn so theo NGÀY (múi giờ cấu hình), việc đến hạn hôm nay chưa quá hạn.
 *  - Ngưỡng leo thang: SETTING ESCALATION_DAYS (mặc định "7,30").
 */
const Remediation = {
  escalation: function(){
    const x=Utils.getSheetData(CONFIG.SHEETS.SETTING).find(r=>String(r.Key)==='ESCALATION_DAYS');
    const v=String((x&&x.Value)||'7,30').split(',').map(n=>Number(n)).filter(n=>n>0).sort((a,b)=>a-b);
    return v.length?v:[7,30];
  },
  collect: function(resolve){
    const S=v=>String(v==null?'':v).trim(); const items=[];
    const active=r=>!/^archived$/i.test(S(r.Status));
    const base=(src,idf,r,title,owner,due,status,done,pri)=>({Source:src,ID:S(r[idf]),Title:S(title).slice(0,160),Owner:S(owner),Priority:pri||'',Plant:S(r.Plant),Workshop:S(r.Workshop),Department:S(r.Department),Due:due?Utils.date(due):'',Status:status,DoneDate:done?Utils.date(done):''});
    const accById={}; Utils.getSheetData(CONFIG.SHEETS.ACCIDENT).forEach(a=>accById[S(a.AccidentID)]=a);
    Utils.getSheetData(CONFIG.SHEETS.CAPA).filter(active).forEach(c=>{
      const code=resolve('CAPA_STATUS',c.Status)||(S(c.Status)==='Đã đóng'?'CLOSED':'NOT_STARTED');
      const st=code==='CLOSED'?'CLOSED':code==='DONE'?'DONE':code==='IN_PROGRESS'?'IN_PROGRESS':'OPEN';
      const acc=accById[S(c.AccidentID)]||{};
      const r=Object.assign({},c,{Plant:S(c.Plant)||S(acc.Plant),Workshop:S(c.Workshop)||S(acc.Workshop),Department:S(c.Department)||S(acc.Department)});
      items.push(base('CAPA','CapaID',r,c.Action,c.Assignee,c.DueDate,st,c.CompletedDate||c.ClosedDate||c.VerifiedDate,resolve('PRIORITY',c.Priority)||''));
    });
    [['UNSAFE_ACT','UnsafeAct','UnsafeActID'],['UNSAFE_CONDITION','UnsafeCondition','UnsafeConditionID']].forEach(x=>{
      Utils.getSheetData(CONFIG.SHEETS[x[0]]).filter(active).forEach(r=>{
        items.push(base(x[1],x[2],r,r.Description,r.AssignedTo,r.DueDate,PlanEngine.statusFromText(r.Status),'',''));
      });
    });
    Utils.getSheetData(CONFIG.SHEETS.INSPECTION).filter(active).filter(r=>S(r.Finding)).forEach(r=>{
      const verified=r.VerifiedDate?true:false;
      items.push(base('Inspection','InspectionID',r,r.Finding,r.Assignee,r.DueDate,verified?'CLOSED':PlanEngine.statusFromText(r.Status),r.VerifiedDate,''));
    });
    return items;
  },
  compute: function(s,scope,year,months){
    const resolve=Lookup.resolver();
    let items=this.collect(resolve);
    items=Utils.scopeRows(items,s,{}).filter(i=>PlanEngine.scopeMatches(i,scope));
    return PlanEngine.remediation(items,new Date(),{year:year,months:months,escalation:this.escalation()});
  },
  /** Action getRemediation. Danh sách trả về chỉ gồm mục đang mở + mục hoàn thành trong kỳ lọc; có phân trang đơn giản (tối đa 500). */
  get: function(payload){
    const s=Utils.requireAuth(payload.token); const lang=Lookup.lang(payload,s);
    const year=Number(payload.year||new Date().getFullYear());
    if(!Number.isInteger(year)||year<2000||year>2100) throw new Error('INVALID_YEAR');
    const months=KpiEngine.monthsFor(payload.month,payload.quarter);
    const scope={plant:String(payload.plant||s.plant||''),workshop:String(payload.workshop||s.workshop||''),department:String(payload.department||s.department||'')};
    const r=this.compute(s,scope,year,months);
    const view=String(payload.view||'open');
    let list=r.items.filter(i=>view==='all'||(view==='overdue'?i.isOverdue:(i.Status!=='DONE'&&i.Status!=='CLOSED')));
    if(payload.source) list=list.filter(i=>i.Source===String(payload.source));
    const total=list.length; list=list.slice(0,500);
    list.forEach(i=>{ i.PriorityLabel=i.Priority?Lookup.label('PRIORITY',i.Priority,lang):''; });
    return Utils.ok({year:year,months:months,summary:r.summary,items:Utils.safeRows(list),total:total,truncated:total>list.length,escalation:this.escalation()});
  }
};
