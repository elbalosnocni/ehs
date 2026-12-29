/** Kiểm thử PlanEngine (giai đoạn 2): kế hoạch kiểm tra, theo dõi khắc phục, mục tiêu KPI. Chạy: node tests/phase2.test.js */
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend','PlanEngine.gs'),'utf8'),ctx);
const E=vm.runInContext('PlanEngine',ctx);
let n=0;const ok=(name,fn)=>{try{fn();n++;console.log('  ok  '+name)}catch(e){console.log('FAIL  '+name+'\n      '+e.message);process.exitCode=1}};
const D=(y,m,d)=>new Date(y,m-1,d,9,0,0);

// ---- kế hoạch ----
ok('số lượt kế hoạch theo tần suất',()=>{
  assert.strictEqual(E.plannedForMonth('WEEKLY',2026,12),4);          // thứ Hai: 7,14,21,28
  assert.strictEqual(E.plannedForMonth('WEEKLY',2027,2),4);           // 1,8,15,22/2/2027 -> thứ Hai? kiểm tra bên dưới
  assert.strictEqual(E.plannedForMonth('DAILY',2027,1),26);           // 31 ngày - 5 chủ nhật
  assert.strictEqual(E.plannedForMonth('MONTHLY',2026,5),1);
  assert.deepStrictEqual([1,2,3,4,5,6,7,8,9,10,11,12].map(m=>E.plannedForMonth('QUARTERLY',2026,m)),[0,0,1,0,0,1,0,0,1,0,0,1]);
  assert.deepStrictEqual([5,6,7,12].map(m=>E.plannedForMonth('SEMIANNUAL',2026,m)),[0,1,0,1]);
  assert.strictEqual(E.plannedForMonth('ANNUAL',2026,12),1);assert.strictEqual(E.plannedForMonth('ANNUAL',2026,3,3),1);assert.strictEqual(E.plannedForMonth('ANNUAL',2026,4,3),0);
  assert.strictEqual(E.plannedForMonth('???',2026,1),0);
});
ok('sinh kế hoạch 12 tháng, bỏ tần suất sai',()=>{
  const r=E.generateRows(2027,{plant:'A',workshop:'W'},[{code:'X',frequency:'MONTHLY'},{code:'Y',frequency:'quarterly'},{code:'Z',frequency:'BAD'},{code:'T',frequency:'ANNUAL'}]);
  assert.strictEqual(r.filter(x=>x.Area==='X').length,12);assert.strictEqual(r.filter(x=>x.Area==='Y').length,4);assert.strictEqual(r.filter(x=>x.Area==='Z').length,0);
  assert.strictEqual(JSON.stringify(r.filter(x=>x.Area==='T').map(x=>x.Month)),'[12]');assert.ok(r.every(x=>x.Plant==='A'&&x.Workshop==='W'&&x.Department===''));
});
const plan=(m,area,pc,extra)=>Object.assign({Year:2026,Month:m,Plant:'A',Workshop:'',Department:'',Area:area,PlannedCount:pc,Status:'ACTIVE'},extra||{});
const insp=(y,m,d,area,extra)=>Object.assign({InspectionDate:D(y,m,d),Plant:'A',Workshop:'',Department:'',Area:area,Status:'Open'},extra||{});
const R=(g,raw)=>({'electrical':'ELECTRICAL','điện':'ELECTRICAL','tủ điện':'ELECTRICAL'}[String(raw).trim().toLowerCase()]||null);
ok('hoàn thành: chỉ tính tháng đã kết thúc, kiểm tra vượt không bù khu vực khác, tháng đang chạy không vào mẫu số',()=>{
  const plans=[1,2,3,4,5,6,7,8].map(m=>plan(m,'ELECTRICAL',1));
  const i=[insp(2026,1,5,'Điện'),insp(2026,2,9,'ELECTRICAL'),insp(2026,4,2,'tủ điện'),insp(2026,5,3,'Điện'),insp(2026,5,20,'Điện'),insp(2026,6,1,'Điện')];
  const c=E.inspectionCompletion(plans,i,R,D(2026,6,15),2026,{},[]);
  assert.strictEqual(c.monthsCounted,5);assert.strictEqual(c.planned,5);assert.strictEqual(c.done,4);assert.strictEqual(c.rate,80);
  assert.strictEqual(c.byMonth.find(x=>x.month===3).done,0);
});
ok('một lượt kiểm tra không được đếm cho hai dòng kế hoạch (ưu tiên dòng cụ thể)',()=>{
  const plans=[plan(1,'ELECTRICAL',1),plan(1,'ELECTRICAL',1,{Workshop:'W1'})];
  const c=E.inspectionCompletion(plans,[insp(2026,1,5,'Điện',{Workshop:'W1'})],R,D(2026,3,1),2026,{},[]);
  assert.strictEqual(c.planned,2);assert.strictEqual(c.done,1);
  const w=c.byArea[0];assert.strictEqual(w.area,'ELECTRICAL');
});
ok('lọc phạm vi: kế hoạch nhà máy khác không tính; dashboard phân xưởng chỉ lấy kế hoạch gán phân xưởng đó',()=>{
  const plans=[plan(1,'ELECTRICAL',1),plan(1,'ELECTRICAL',1,{Plant:'B'}),plan(1,'ELECTRICAL',1,{Workshop:'W1'})];
  assert.strictEqual(E.inspectionCompletion(plans,[],R,D(2026,3,1),2026,{plant:'B'},[]).planned,1);
  assert.strictEqual(E.inspectionCompletion(plans,[],R,D(2026,3,1),2026,{plant:'A'},[]).planned,2);
  assert.strictEqual(E.inspectionCompletion(plans,[],R,D(2026,3,1),2026,{plant:'A',workshop:'W1'},[]).planned,1);
});
ok('năm tương lai/chưa có kế hoạch: rate = null (không coi là 100%); năm cũ tính đủ 12 tháng; lọc tháng',()=>{
  const plans=Array.from({length:12},(_,i)=>plan(i+1,'ELECTRICAL',2));
  assert.strictEqual(E.inspectionCompletion(plans,[],R,D(2026,6,1),2027,{},[]).rate,null);
  assert.strictEqual(E.inspectionCompletion([],[],R,D(2026,6,1),2026,{},[]).rate,null);
  assert.strictEqual(E.inspectionCompletion(plans,[],R,D(2027,2,1),2026,{},[]).planned,24);
  assert.strictEqual(E.inspectionCompletion(plans,[],R,D(2027,2,1),2026,{},[3]).planned,2);
  assert.strictEqual(E.inspectionCompletion(plans.map(p=>Object.assign(p,{Status:'INACTIVE'})),[],R,D(2027,2,1),2026,{},[]).planned,0);
});
ok('bản ghi kiểm tra đã lưu trữ không được tính',()=>{
  const c=E.inspectionCompletion([plan(1,'ELECTRICAL',1)],[insp(2026,1,5,'Điện',{Status:'Archived'})],R,D(2026,3,1),2026,{},[]);
  assert.strictEqual(c.done,0);
});

// ---- khắc phục ----
const it=(id,due,st,done,extra)=>Object.assign({Source:'CAPA',ID:id,Title:id,Owner:'o',Plant:'A',Workshop:'',Department:'X',Due:due,Status:st,DoneDate:done||''},extra||{});
const T=D(2026,12,24);
ok('quá hạn theo ngày: đến hạn hôm nay chưa quá hạn; leo thang 1/2/3; bucket',()=>{
  const r=E.remediation([it('a','2026-12-24','OPEN'),it('b','2026-12-23','OPEN'),it('c','2026-12-01','IN_PROGRESS'),it('d','2026-10-01','OPEN'),it('e','','OPEN'),it('f','2026-12-30','OPEN')],T,{});
  const g=id=>r.items.find(x=>x.ID===id);
  assert.strictEqual(g('a').isOverdue,false);assert.strictEqual(g('a').level,0);
  assert.strictEqual(g('b').daysOverdue,1);assert.strictEqual(g('b').level,1);assert.strictEqual(g('b').bucket,'D1_7');
  assert.strictEqual(g('c').daysOverdue,23);assert.strictEqual(g('c').level,2);assert.strictEqual(g('c').bucket,'D8_30');
  assert.strictEqual(g('d').level,3);assert.strictEqual(g('d').bucket,'D60P');
  assert.strictEqual(g('e').noDue,true);assert.strictEqual(r.summary.noDue,1);assert.strictEqual(r.summary.overdue,3);assert.strictEqual(r.summary.open,6);
  assert.strictEqual(r.items[0].ID,'d','sắp xếp: quá hạn lâu nhất lên đầu');
});
ok('ngưỡng leo thang cấu hình được',()=>{
  assert.strictEqual(E.level(5,[3,10]),2);assert.strictEqual(E.level(11,[3,10]),3);assert.strictEqual(E.level(2,[3,10]),1);assert.strictEqual(E.level(0),0);
});
ok('tỷ lệ đóng đúng hạn: chỉ tính mục có cả hạn và ngày hoàn thành trong kỳ',()=>{
  const items=[it('ok1','2026-11-10','CLOSED','2026-11-09'),it('ok2','2026-11-10','DONE','2026-11-10'),it('late','2026-11-10','CLOSED','2026-11-12'),
    it('nodate','2026-11-10','CLOSED',''),it('nodue','','CLOSED','2026-11-12'),it('other','2025-01-01','CLOSED','2025-01-02')];
  const r=E.remediation(items,T,{year:2026,months:[]});
  assert.strictEqual(r.summary.doneInPeriod,3);assert.strictEqual(r.summary.onTime,2);assert.strictEqual(r.summary.late,1);assert.strictEqual(r.summary.onTimeRate,66.7);
  assert.strictEqual(r.summary.unknownDoneDate,1);assert.strictEqual(r.summary.done,6);
  assert.strictEqual(E.remediation(items,T,{year:2026,months:[10]}).summary.onTimeRate,null,'không có mục hoàn thành trong tháng 10');
  assert.strictEqual(E.remediation(items,T,{year:2026,months:[11]}).summary.doneInPeriod,3);
});
ok('mục đã hoàn thành không bao giờ bị tính quá hạn',()=>{
  const r=E.remediation([it('x','2020-01-01','CLOSED','2020-01-02')],T,{});assert.strictEqual(r.summary.overdue,0);assert.strictEqual(r.items[0].level,0);
});
ok('nhận diện trạng thái từ văn bản tự do',()=>{
  ['Đã đóng','Hoàn thành','closed','Done','已关闭'].forEach(s=>assert.strictEqual(E.statusFromText(s),'CLOSED',s));
  ['Đang xử lý','In progress'].forEach(s=>assert.strictEqual(E.statusFromText(s),'IN_PROGRESS',s));
  ['Mở','Open','','Chưa thực hiện'].forEach(s=>assert.strictEqual(E.statusFromText(s),'OPEN',s));
});
ok('tổng hợp theo bộ phận quá hạn',()=>{
  const r=E.remediation([it('1','2026-12-01','OPEN','',{Department:'X'}),it('2','2026-12-02','OPEN','',{Department:'X'}),it('3','2026-12-30','OPEN','',{Department:'Y'})],T,{});
  assert.strictEqual(JSON.stringify(r.summary.byDepartment.map(d=>[d.department,d.overdue,d.open])),'[["X",2,2],["Y",0,1]]');
});

// ---- mục tiêu ----
const tg=(code,g,a,dir,st,extra)=>Object.assign({KpiCode:code,Green:g,Amber:a,Direction:dir,Status:st,Year:'',Plant:'',Workshop:'',Department:'',Source:'BENCHMARK'},extra||{});
ok('rag: hai chiều, ranh giới, null',()=>{
  const lo=tg('TRIR',2,3,'LOWER_BETTER','APPROVED'),hi=tg('CAPA_ONTIME',90,80,'HIGHER_BETTER','APPROVED');
  assert.deepStrictEqual([1.9,2,2.01,3,3.01].map(v=>E.rag(v,lo)),['GREEN','GREEN','AMBER','AMBER','RED']);
  assert.deepStrictEqual([95,90,89.9,80,79.9].map(v=>E.rag(v,hi)),['GREEN','GREEN','AMBER','AMBER','RED']);
  assert.strictEqual(E.rag(null,lo),'NA');assert.strictEqual(E.rag(1,null),'NA');assert.strictEqual(E.rag(0,tg('FATALITY',0,0,'LOWER_BETTER','APPROVED')),'GREEN');assert.strictEqual(E.rag(1,tg('FATALITY',0,0,'LOWER_BETTER','APPROVED')),'RED');
});
ok('chỉ mục tiêu ĐÃ DUYỆT mới tô màu; bản nháp chỉ hiển thị là đề xuất',()=>{
  const e=E.evaluate([tg('TRIR',2,3,'LOWER_BETTER','DRAFT')],2026,{},{TRIR:5});
  assert.strictEqual(e.TRIR.status,'PROPOSED');assert.strictEqual(e.TRIR.rag,'NA');
  const e2=E.evaluate([tg('TRIR',2,3,'LOWER_BETTER','APPROVED')],2026,{},{TRIR:5,FR:1});
  assert.strictEqual(e2.TRIR.rag,'RED');assert.strictEqual(e2.FR.status,'NONE');
});
ok('chọn mục tiêu cụ thể nhất, đúng năm; mục tiêu cấp phân xưởng không áp cho cấp công ty',()=>{
  const rows=[tg('TRIR',2,3,'LOWER_BETTER','APPROVED'),tg('TRIR',1.5,2.5,'LOWER_BETTER','APPROVED',{Plant:'A'}),tg('TRIR',1,2,'LOWER_BETTER','APPROVED',{Plant:'A',Workshop:'W1'}),tg('TRIR',1.8,2.8,'LOWER_BETTER','APPROVED',{Plant:'A',Year:2026}),tg('TRIR',9,9,'LOWER_BETTER','APPROVED',{Year:2025})];
  assert.strictEqual(E.pickTarget(rows,'TRIR',2026,{}).Green,2);
  assert.strictEqual(E.pickTarget(rows,'TRIR',2026,{plant:'A'}).Green,1.8,'gắn đúng năm thắng dòng chung cùng mức');
  assert.strictEqual(E.pickTarget(rows,'TRIR',2027,{plant:'A'}).Green,1.5);
  assert.strictEqual(E.pickTarget(rows,'TRIR',2026,{plant:'A',workshop:'W1'}).Green,1);
  assert.strictEqual(E.pickTarget(rows,'TRIR',2026,{plant:'B'}).Green,2);
  assert.strictEqual(E.pickTarget(rows,'TRIR',2026,{plant:'A',workshop:'W2'}).Green,1.8);
  assert.strictEqual(E.pickTarget([tg('TRIR',1,2,'LOWER_BETTER','APPROVED',{Status:'Archived'})],'TRIR',2026,{}),null);
});
console.log('\n'+n+' test đạt'+(process.exitCode?' - CÓ TEST LỖI':''));
