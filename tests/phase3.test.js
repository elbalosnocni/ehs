/** Kiểm thử StateReportEngine (giai đoạn 3). Chạy: node tests/phase3.test.js */
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const ctx=vm.createContext({});
['PlanEngine.gs','StateReportEngine.gs'].forEach(f=>vm.runInContext(fs.readFileSync(path.join(__dirname,'..','backend',f),'utf8'),ctx));
const E=vm.runInContext('StateReportEngine',ctx);
let n=0;const ok=(name,fn)=>{try{fn();n++;console.log('  ok  '+name)}catch(e){console.log('FAIL  '+name+'\n      '+e.message);process.exitCode=1}};
const MAP={CLASSIFICATION:{'nghỉ việc':'LOST_TIME','tử vong':'FATAL','điều trị y tế':'MEDICAL_TREATMENT','sơ cứu':'FIRST_AID','suýt':'NEAR_MISS'},SEVERITY:{'nhẹ':'MINOR','nghiêm trọng':'SERIOUS','tử vong':'FATAL'},
 TNLD_CAUSE:{'không có ppe':'EMP_NO_PPE','vi phạm quy trình':'WKR_VIOLATION','khách quan':'OBJECTIVE'}};
const R=(g,raw)=>(MAP[g]||{})[String(raw||'').trim().toLowerCase()]||null;
const A=(id,date,cls,sev,days,emp,cause,extra)=>Object.assign({AccidentID:id,IncidentDate:new Date(date),Classification:cls,Severity:sev,LostDays:days,EmpID:emp,RootCause:cause,Status:'Open',InjuryFactor:'Máy',Position:'Vận hành'},extra||{});
const emps={E1:{Gender:'Nữ'},E2:{Gender:'Nam'},E3:{Gender:'F'}};
const acc=[A('A1','2026-02-03T09:00:00','Nghỉ việc','Nhẹ',3,'E1','không có ppe'),A('A2','2026-03-03T09:00:00','Nghỉ việc','Nghiêm trọng',20,'E2','vi phạm quy trình'),
 A('A3','2026-04-03T09:00:00','Điều trị y tế','Nhẹ',0,'E3','khách quan'),A('A4','2026-05-03T09:00:00','Sơ cứu','Nhẹ',0,'E2',''),A('A5','2026-06-03T09:00:00','Suýt','Nhẹ',0,'E2',''),
 A('A6','2026-07-03T09:00:00','Tử vong','Tử vong',0,'E2','nguyên nhân lạ'),A('A7','2025-12-31T09:00:00','Nghỉ việc','Nhẹ',5,'E2','khách quan'),A('A8','2026-08-03T09:00:00','Nghỉ việc','Nhẹ',2,'E1','khách quan',{Status:'Archived'})];
const T=(rule,extra)=>E.tnld(Object.assign({year:2026,rule:rule,resolve:R,employees:emps,accidents:acc,costs:[],medical:[]},extra||{}));
ok('đếm vụ theo quy tắc mặc định: ca nghỉ việc + tử vong, loại năm khác/đã lưu trữ/sơ cứu/suýt',()=>{const t=T();assert.strictEqual(t.total.cases,3);assert.strictEqual(t.total.dead,1);assert.strictEqual(t.total.fatalCases,1);assert.strictEqual(t.total.severe,1);assert.strictEqual(t.excluded,3);});
ok('quy tắc WITH_MEDICAL thêm ca điều trị y tế',()=>{const t=T('WITH_MEDICAL');assert.strictEqual(t.total.cases,4);assert.strictEqual(t.total.female,2);});
ok('nữ chỉ tính theo EMPLOYEE.Gender; nạn nhân thiếu hồ sơ nhân viên không bị tính là nữ',()=>{const t=T();assert.strictEqual(t.total.female,1);const t2=T('LOST_OR_FATAL',{employees:{}});assert.strictEqual(t2.total.female,0);});
ok('nguyên nhân: nhóm NSDLĐ/NLĐ/khách quan và vụ chưa phân loại',()=>{const t=T();assert.strictEqual(t.emp.cases,1);assert.strictEqual(t.wkr.cases,1);assert.strictEqual(t.obj.cases,0);assert.strictEqual(t.unclassified.cases,1);assert.strictEqual(t.byCode.EMP_NO_PPE.cases,1);
  assert.strictEqual(t.emp.cases+t.wkr.cases+t.obj.cases+t.unclassified.cases,t.total.cases);});
ok('số ngày nghỉ = tổng LostDays vụ được tính',()=>{assert.strictEqual(T().damage.days,23);});
ok('chi phí: phân loại theo CostType, đổi sang nghìn đồng, bỏ vụ không tính, ngoại tệ không cộng',()=>{
  const costs=[{AccidentID:'A1',CostType:'Chi phí y tế',Amount:2000000,Currency:'VND'},{AccidentID:'A1',CostType:'Trả lương ngày nghỉ',Amount:1000000,Currency:'VND'},{AccidentID:'A2',CostType:'Bồi thường',Amount:5000000,Currency:'VND'},{AccidentID:'A4',CostType:'Y tế',Amount:999999,Currency:'VND'},{AccidentID:'A1',CostType:'Y tế',Amount:50,Currency:'USD'},{AccidentID:'A1',CostType:'Thiệt hại tài sản',Amount:3000000,Currency:'VND'},{AccidentID:'A2',CostType:'Khác',Amount:100000,Currency:'VND'}];
  const d=T('LOST_OR_FATAL',{costs}).damage;assert.strictEqual(d.medicalK,2000);assert.strictEqual(d.wageK,1000);assert.strictEqual(d.compensationK,5000);assert.strictEqual(d.propertyK,3000);assert.strictEqual(d.otherK,100);assert.strictEqual(d.costTotalK,8100);assert.strictEqual(d.foreignCurrencyRows,1);});
ok('MEDICAL chỉ dùng khi vụ chưa có khoản y tế trong COST (không cộng trùng)',()=>{
  const d=T('LOST_OR_FATAL',{costs:[{AccidentID:'A1',CostType:'Y tế',Amount:1000000,Currency:'VND'}],medical:[{AccidentID:'A1',MedicalCost:9000000},{AccidentID:'A2',MedicalCost:500000}]}).damage;assert.strictEqual(d.medicalK,1500);});
ok('ATVSLĐ: chỉ tiêu thiếu dữ liệu để MISSING, không tự điền 0; nhập tay thắng số tự tính và có ghi chú',()=>{
  const rep=E.atvsld({workforce_total:{value:100},tnld_cases:{value:3}},{workforce_total:'120',staff_medical:2});
  const all={};rep.sections.forEach(s=>s.rows.forEach(r=>all[r.key]=r));
  assert.strictEqual(all.workforce_total.source,'MANUAL');assert.strictEqual(all.workforce_total.value,'120');assert.ok(/100/.test(all.workforce_total.note));
  assert.strictEqual(all.tnld_cases.source,'AUTO');assert.strictEqual(all.od_total.source,'MISSING');assert.strictEqual(all.od_total.value,null);assert.strictEqual(all.staff_medical.source,'MANUAL');
  assert.ok(rep.missing.includes('od_total')&&!rep.missing.includes('tnld_cases'));assert.strictEqual(rep.counts.auto+rep.counts.manual+rep.counts.missing,Object.keys(all).length);});
ok('mọi key ATVSLĐ là duy nhất',()=>{const ks=E.ATVSLD.filter(r=>r[0]!=='sec').map(r=>r[0]);assert.strictEqual(new Set(ks).size,ks.length);});
ok('đối chiếu logic: nhóm huấn luyện, kiểm định, quan trắc, sức khỏe, tổng lao động',()=>{
  const rep=E.atvsld({workforce_total:{value:100}},{train_g1_done:10,train_g1_total:5,mach_inuse:10,mach_inspected:6,mach_not_inspected:3,health_1:60,health_2:50,health_3:0,health_4:0,health_5:0,mon_samples:10,mon_failed:12,workforce_female:150});
  const w=E.checks(rep,T()).join(' | ');
  ['Nhóm 1','kiểm định','phân loại sức khỏe','không đạt','Lao động nữ','chưa phân loại'].forEach(k=>assert.ok(w.includes(k),'thiếu cảnh báo: '+k+' -> '+w));});
ok('đối chiếu logic: dữ liệu hợp lệ không cảnh báo sai',()=>{
  const rep=E.atvsld({workforce_total:{value:100}},{train_g1_done:5,train_g1_total:5,mach_inuse:9,mach_inspected:6,mach_not_inspected:3,health_1:60,health_2:40,health_3:0,health_4:0,health_5:0});
  const tn=T('LOST_OR_FATAL',{accidents:[A('X','2026-02-03T09:00:00','Nghỉ việc','Nhẹ',3,'E1','không có ppe')]});
  const w=E.checks(rep,tn).filter(x=>!/không được tính là TNLĐ/.test(x));assert.strictEqual(w.length,0,w.join('|'));});
console.log('\n'+n+' test đạt');
