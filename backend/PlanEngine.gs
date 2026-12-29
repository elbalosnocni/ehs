/**
 * PlanEngine - hàm thuần (không đụng Google Sheets) cho giai đoạn 2:
 *  - kế hoạch kiểm tra định kỳ và tỷ lệ hoàn thành,
 *  - theo dõi khắc phục (quá hạn, phân tầng leo thang, tỷ lệ đóng đúng hạn),
 *  - đánh giá KPI theo mục tiêu đã duyệt (xanh/vàng/đỏ).
 * Chạy được trong Node để kiểm thử (xem tests/phase2.test.js).
 */
const PlanEngine = {
  FREQ: ['DAILY','WEEKLY','MONTHLY','QUARTERLY','SEMIANNUAL','ANNUAL'],
  LEVELS: ['Plant','Workshop','Department'],
  S: function(v){ return String(v==null?'':v).trim(); },

  /** {y,m,d} từ Date hoặc chuỗi yyyy-mm-dd / ISO; null nếu không hợp lệ. */
  ymd: function(v){
    if(v===''||v==null) return null;
    if(v instanceof Date){ return isNaN(v.getTime())?null:{y:v.getFullYear(),m:v.getMonth()+1,d:v.getDate()}; }
    const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));
    if(m) return {y:+m[1],m:+m[2],d:+m[3]};
    const t=new Date(v); return isNaN(t.getTime())?null:{y:t.getFullYear(),m:t.getMonth()+1,d:t.getDate()};
  },
  dayNum: function(p){ return Math.floor(Date.UTC(p.y,p.m-1,p.d)/86400000); },
  key: function(p){ return p.y*10000+p.m*100+p.d; },

  // ---------- Kế hoạch kiểm tra ----------
  daysInMonth: function(y,m){ return new Date(Date.UTC(y,m,0)).getUTCDate(); },
  countWeekday: function(y,m,days){ let n=0; for(let d=1;d<=this.daysInMonth(y,m);d++){ if(days.indexOf(new Date(Date.UTC(y,m-1,d)).getUTCDay())>=0) n++; } return n; },
  /** Số lần kiểm tra kế hoạch trong tháng theo tần suất. DAILY = thứ Hai-thứ Bảy; WEEKLY = số thứ Hai trong tháng. */
  plannedForMonth: function(freq,y,m,annualMonth){
    switch(String(freq||'').toUpperCase()){
      case 'DAILY': return this.countWeekday(y,m,[1,2,3,4,5,6]);
      case 'WEEKLY': return this.countWeekday(y,m,[1]);
      case 'MONTHLY': return 1;
      case 'QUARTERLY': return m%3===0?1:0;
      case 'SEMIANNUAL': return (m===6||m===12)?1:0;
      case 'ANNUAL': return m===(annualMonth||12)?1:0;
      default: return 0;
    }
  },
  /** Sinh các dòng kế hoạch 12 tháng. areas: [{code,frequency}] hoặc [{Area,Frequency}] */
  generateRows: function(year,scope,areas,annualMonth){
    scope=scope||{}; const out=[];
    (areas||[]).forEach(a=>{
      const code=a.code||a.Area, freq=String(a.frequency||a.Frequency||'').toUpperCase();
      if(!code||this.FREQ.indexOf(freq)<0) return;
      for(let m=1;m<=12;m++){
        const n=this.plannedForMonth(freq,year,m,annualMonth);
        if(n>0) out.push({Year:year,Month:m,Plant:this.S(scope.plant),Workshop:this.S(scope.workshop),Department:this.S(scope.department),Area:code,Frequency:freq,PlannedCount:n});
      }
    });
    return out;
  },
  isActivePlan: function(p){ return !/^(inactive|archived|cancelled|canceled|deleted)$/i.test(this.S(p.Status)); },
  scopeMatches: function(row,scope){
    scope=scope||{};
    return (!this.S(scope.plant)||this.S(row.Plant)===this.S(scope.plant))&&(!this.S(scope.workshop)||this.S(row.Workshop)===this.S(scope.workshop))&&(!this.S(scope.department)||this.S(row.Department)===this.S(scope.department));
  },
  specificity: function(r){ return this.LEVELS.filter(l=>this.S(r[l])!=='').length; },
  /**
   * Tỷ lệ hoàn thành kế hoạch kiểm tra.
   * - Chỉ tính các tháng đã kết thúc (tháng hiện tại chưa tính vào mẫu số).
   * - Mỗi lượt kiểm tra chỉ được đếm cho một dòng kế hoạch (ưu tiên dòng cụ thể nhất).
   * - done = min(thực hiện, kế hoạch) để kiểm tra vượt kế hoạch không bù cho khu vực khác.
   * - rate = null khi chưa có kế hoạch trong kỳ (không coi là 100%).
   */
  inspectionCompletion: function(plans,inspections,resolve,asOf,year,scope,months){
    const now=this.ymd(asOf)||this.ymd(new Date());
    const R=resolve||(()=>null);
    const area=v=>{ const c=R('INSPECTION_AREA',v); return c||this.S(v).toLowerCase(); };
    const lastFull=year<now.y?12:(year===now.y?now.m-1:0);
    const inMonths=m=>(!months||!months.length||months.indexOf(m)>=0);
    const rows=(plans||[]).filter(p=>this.isActivePlan(p)&&Number(p.Year)===year&&this.scopeMatches(p,scope)&&Number(p.Month)>=1&&Number(p.Month)<=lastFull&&inMonths(Number(p.Month))&&Number(p.PlannedCount)>0)
      .sort((a,b)=>this.specificity(b)-this.specificity(a));
    const used={}; const insp=(inspections||[]).filter(i=>!/^archived$/i.test(this.S(i.Status))).map((i,idx)=>({i:i,idx:idx,p:this.ymd(i.InspectionDate)})).filter(x=>x.p&&x.p.y===year);
    let planned=0,done=0; const byArea={}, byMonth={};
    rows.forEach(p=>{
      const n=Number(p.PlannedCount), pa=area(p.Area);
      let cnt=0;
      for(const x of insp){
        if(cnt>=n) break;
        if(used[x.idx]||x.p.m!==Number(p.Month)||area(x.i.Area)!==pa) continue;
        if((this.S(p.Plant)&&this.S(x.i.Plant)!==this.S(p.Plant))||(this.S(p.Workshop)&&this.S(x.i.Workshop)!==this.S(p.Workshop))||(this.S(p.Department)&&this.S(x.i.Department)!==this.S(p.Department))) continue;
        used[x.idx]=true; cnt++;
      }
      planned+=n; done+=cnt;
      const a=byArea[pa]=byArea[pa]||{area:pa,planned:0,done:0}; a.planned+=n; a.done+=cnt;
      const mo=byMonth[p.Month]=byMonth[p.Month]||{month:Number(p.Month),planned:0,done:0}; mo.planned+=n; mo.done+=cnt;
    });
    const pct=(d,p)=>p>0?Math.round(d*1000/p)/10:null;
    return { planned:planned, done:done, missed:planned-done, rate:pct(done,planned), monthsCounted:lastFull,
      byArea:Object.keys(byArea).map(k=>Object.assign(byArea[k],{rate:pct(byArea[k].done,byArea[k].planned)})).sort((a,b)=>(a.rate===null)-(b.rate===null)||a.rate-b.rate),
      byMonth:Object.keys(byMonth).map(k=>Object.assign(byMonth[k],{rate:pct(byMonth[k].done,byMonth[k].planned)})).sort((a,b)=>a.month-b.month) };
  },

  // ---------- Theo dõi khắc phục ----------
  CLOSED_RX: /(đóng|hoàn thành|hoàn tất|đã xử lý|xong|closed|done|completed|resolved|verified|已关闭|已完成)/i,
  PROGRESS_RX: /(đang|progress|ongoing|进行中)/i,
  statusFromText: function(t){ const s=this.S(t); if(this.CLOSED_RX.test(s)) return 'CLOSED'; if(this.PROGRESS_RX.test(s)) return 'IN_PROGRESS'; return 'OPEN'; },
  bucket: function(over){ return over<=0?'NOT_DUE':over<=7?'D1_7':over<=30?'D8_30':over<=60?'D31_60':'D60P'; },
  /** level 0 = chưa quá hạn; 1.. theo ngưỡng leo thang, mặc định [7,30] -> 1: 1-7 ngày, 2: 8-30, 3: >30 */
  level: function(over,esc){ esc=esc||[7,30]; if(over<=0) return 0; let l=1; for(let i=0;i<esc.length;i++){ if(over>esc[i]) l=i+2; } return l; },
  /**
   * items: {Source,ID,Title,Owner,Priority,Plant,Workshop,Department,Due,Status(OPEN|IN_PROGRESS|DONE|CLOSED),DoneDate}
   * opts: {year, months[], escalation[]}
   * Tỷ lệ đóng đúng hạn = số mục hoàn thành đúng hạn / số mục hoàn thành CÓ cả hạn lẫn ngày hoàn thành trong kỳ.
   * Mục thiếu ngày hoàn thành hoặc hạn không đưa vào tỷ lệ (đếm riêng: unknownDoneDate, noDue).
   */
  remediation: function(items,today,opts){
    opts=opts||{}; const t=this.ymd(today)||this.ymd(new Date()), tn=this.dayNum(t);
    const inPeriod=p=>p&&(!opts.year||p.y===opts.year)&&(!opts.months||!opts.months.length||opts.months.indexOf(p.m)>=0);
    const out=[]; const sum={total:0,open:0,overdue:0,noDue:0,done:0,doneInPeriod:0,onTime:0,late:0,unknownDoneDate:0,onTimeRate:null,
      buckets:{NOT_DUE:0,D1_7:0,D8_30:0,D31_60:0,D60P:0},levels:{0:0,1:0,2:0,3:0},bySource:{},byDepartment:{}};
    (items||[]).forEach(it=>{
      const due=this.ymd(it.Due), done=this.ymd(it.DoneDate), st=it.Status;
      const isDone=(st==='DONE'||st==='CLOSED');
      let over=0;
      if(!isDone&&due) over=tn-this.dayNum(due);
      const row=Object.assign({},it,{DueDate:due?this.key(due):null,daysOverdue:over>0?over:0,bucket:isDone?'DONE':(due?this.bucket(over):'NO_DUE'),level:isDone?0:this.level(over,opts.escalation),isOverdue:!isDone&&over>0,noDue:!isDone&&!due});
      out.push(row);
      sum.total++;
      const src=sum.bySource[it.Source]=sum.bySource[it.Source]||{total:0,open:0,overdue:0}; src.total++;
      if(isDone){ sum.done++;
        if(inPeriod(done)){
          if(due){ sum.doneInPeriod++; if(this.key(done)<=this.key(due)) sum.onTime++; else sum.late++; }
        }
        if(!done) sum.unknownDoneDate++;
      } else {
        sum.open++; src.open++;
        if(!due) sum.noDue++;
        else { sum.buckets[this.bucket(over)]++; }
        sum.levels[row.level]++;
        if(row.isOverdue){ sum.overdue++; src.overdue++; const d=this.S(it.Department)||'—'; const o=sum.byDepartment[d]=sum.byDepartment[d]||{department:d,overdue:0,open:0}; o.overdue++; }
        const d2=this.S(it.Department)||'—'; const o2=sum.byDepartment[d2]=sum.byDepartment[d2]||{department:d2,overdue:0,open:0}; o2.open++;
      }
    });
    sum.onTimeRate=sum.doneInPeriod>0?Math.round(sum.onTime*1000/sum.doneInPeriod)/10:null;
    sum.byDepartment=Object.keys(sum.byDepartment).map(k=>sum.byDepartment[k]).sort((a,b)=>b.overdue-a.overdue||b.open-a.open);
    out.sort((a,b)=>(b.isOverdue-a.isOverdue)||(b.daysOverdue-a.daysOverdue)||((a.DueDate||99999999)-(b.DueDate||99999999)));
    return {items:out,summary:sum};
  },

  // ---------- Mục tiêu KPI ----------
  /** Chỉ nhận dòng đã duyệt (APPROVED) và đang hiệu lực. Ưu tiên dòng cụ thể nhất, rồi dòng gắn đúng năm. */
  pickTarget: function(targets,code,year,scope,onlyApproved){
    scope=scope||{};
    const ok=(targets||[]).filter(t=>{
      if(this.S(t.KpiCode)!==code) return false;
      if(/^(false|no|0|inactive|archived)$/i.test(this.S(t.Status))) return false;
      if(onlyApproved!==false&&this.S(t.Status).toUpperCase()!=='APPROVED') return false;
      const y=Number(t.Year); if(y&&y!==year) return false;
      return this.LEVELS.every(l=>{ const tv=this.S(t[l]); return tv===''||tv===this.S(scope[l.toLowerCase()]); });
    });
    ok.sort((a,b)=>this.specificity(b)-this.specificity(a)||(Number(b.Year)?1:0)-(Number(a.Year)?1:0));
    return ok[0]||null;
  },
  rag: function(value,target){
    if(value===null||value===undefined||isNaN(Number(value))||!target) return 'NA';
    const v=Number(value),g=Number(target.Green),a=Number(target.Amber);
    if(isNaN(g)||isNaN(a)) return 'NA';
    if(String(target.Direction).toUpperCase()==='HIGHER_BETTER') return v>=g?'GREEN':(v>=a?'AMBER':'RED');
    return v<=g?'GREEN':(v<=a?'AMBER':'RED');
  },
  /** values: {CODE: số|null}. Trả {CODE:{value,status:'APPROVED'|'PROPOSED'|'NONE',rag,green,amber,direction,basis}} */
  evaluate: function(targets,year,scope,values){
    const out={};
    Object.keys(values).forEach(code=>{
      const ap=this.pickTarget(targets,code,year,scope,true);
      if(ap){ out[code]={value:values[code],status:'APPROVED',rag:this.rag(values[code],ap),green:Number(ap.Green),amber:Number(ap.Amber),direction:ap.Direction,basis:ap.Source||''}; return; }
      const pr=this.pickTarget(targets,code,year,scope,false);
      out[code]=pr?{value:values[code],status:'PROPOSED',rag:'NA',green:Number(pr.Green),amber:Number(pr.Amber),direction:pr.Direction,basis:pr.Source||''}:{value:values[code],status:'NONE',rag:'NA'};
    });
    return out;
  }
};
