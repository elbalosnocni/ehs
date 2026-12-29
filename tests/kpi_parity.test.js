/**
 * Test KPI 3.3 so với 3.2. Chạy:  node tests/kpi_parity.test.js [đường dẫn tới thư mục backend 3.2]
 * Mặc định tìm bản gốc 3.2 ở biến môi trường EHS_V32_BACKEND hoặc tham số dòng lệnh.
 */
const fs=require('fs'), path=require('path'), vm=require('vm'), assert=require('assert');
const v33=path.join(__dirname,'..','backend');
const v32=process.argv[2]||process.env.EHS_V32_BACKEND;
const read=(d,f)=>fs.readFileSync(path.join(d,f),'utf8');

// ---------- dữ liệu mẫu (có hạt giống cố định) ----------
let seed=12345; const rnd=()=>{ seed=(seed*1664525+1013904223)%4294967296; return seed/4294967296; };
const pick=a=>a[Math.floor(rnd()*a.length)];
const CLASS=['Lost Time','Medical Treatment','First Aid','Near Miss','Fatal','Nghỉ việc','Điều trị y tế','',' lost time '];
const accidents=[];
for(let i=1;i<=400;i++){
  const m=1+Math.floor(rnd()*12), d=1+Math.floor(rnd()*27);
  accidents.push({AccidentID:'INC-2026-'+String(i).padStart(6,'0'),IncidentDate:new Date(2026,m-1,d,8,0,0),Plant:pick(['A','B']),Department:pick(['X','Y','Z']),
    Classification:pick(CLASS),MedicalRequired:pick([true,false,'',  'Có','no']),LostTime:pick([true,false,'','1']),LostDays:pick([0,0,0,1,3,10,'']),Severity:pick(['Nhẹ','Trung bình','Nghiêm trọng'])});
}
accidents.push({AccidentID:'INC-2025-000001',IncidentDate:new Date(2025,5,5),Plant:'A',Department:'X',Classification:'Lost Time',LostDays:4});
const bhxhAll=[]; for(let i=0;i<60;i++){ const a=pick(accidents); bhxhAll.push({AccidentID:a.AccidentID,StartDate:new Date(2026,1+Math.floor(rnd()*10),3),TotalDaysOff:pick([2,5,20,40])}); }
const H=(y,p,dep,per,h,st)=>({HoursID:'H'+Math.floor(rnd()*1e9),Year:y,Period:per,Plant:p,Department:dep,Hours:h,Status:st});
const hours=[
  H(2026,'','', 'ANNUAL',900000,'APPROVED'),
  H(2026,'A','', '01',40000,'APPROVED'),H(2026,'A','', '02',41000,'APPROVED'),H(2026,'A','', '03',42000,'APPROVED'),H(2026,'A','', '04',40000,'DRAFT'),H(2026,'A','', '06',43000,'APPROVED'),
  H(2026,'B','', 'ANNUAL',300000,'APPROVED'),
  H(2026,'A','X','01',9000,'APPROVED'),H(2026,'A','X','05',9500,'APPROVED'),
  H(2026,'B','Y','ANNUAL',80000,'APPROVED'),
  H(2025,'','', 'ANNUAL',700000,'APPROVED')
];

// ---------- chạy 3.2 ----------
function runOld(){
  const ctx=vm.createContext({console,Date,Math,Number,String,Object,Array,Set,JSON,Utilities:{},LockService:{},PropertiesService:{}});
  ['Config.gs','Utils.gs','Dashboard.gs'].forEach(f=>vm.runInContext(read(v32,f),ctx,{filename:'v32/'+f}));
  return ctx;
}
function oldStats(ctx,sheets,params,setting){
  vm.runInContext(`
    Utils.getSheetData=function(n){ return (__SHEETS[n]||[]).slice(); };
    Utils.requireAuth=function(){ return {plant:'',department:'',role:'Administrator'}; };
    Utils.ok=function(d){return d;};`,Object.assign(ctx,{__SHEETS:Object.assign({},sheets,{SETTING:setting||[]})}));
  ctx.__P=params; return vm.runInContext('Dashboard.getStats(__P)',ctx);
}

// ---------- chạy 3.3 ----------
function loadNew(){
  const ctx=vm.createContext({console,Date,Math,Number,String,Object,Array,Set,JSON});
  vm.runInContext(read(v33,'KpiEngine.gs'),ctx);
  ctx.__E=vm.runInContext('KpiEngine',ctx); return ctx.__E;
}
const E=loadNew();

function newSummary(sheets,year,scope,setting){
  const monthly=E.aggregateMonthly({accidents:sheets.ACCIDENT,bhxh:sheets.BHXH,capa:[],nearMiss:[],unsafeAct:[],unsafeCondition:[]},null,'t');
  const legacy=(setting||[]).find(x=>x.Key==='WORKING_HOURS_'+year);
  return E.periodSummary(monthly,sheets.WORKING_HOURS,[],year,scope,[],legacy?Number(legacy.Value):0);
}
const eqNum=(a,b,msg)=>assert.strictEqual(a===null?null:Number(a),b===null?null:Number(b),msg+` (cũ=${a} mới=${b})`);

let passed=0; const ok=(name,fn)=>{ try{fn();passed++;console.log('  ok  '+name);}catch(e){console.log('FAIL  '+name+'\n      '+e.message);process.exitCode=1;} };

if(!v32){ console.log('Bỏ qua so sánh với 3.2 (không có đường dẫn backend 3.2). Chỉ chạy test đơn vị.'); }
else {
  const old=runOld();
  const scenarios=[
    ['toàn công ty, có BHXH, giờ công cả năm',{year:2026},{},{BHXH:bhxhAll}],
    ['nhà máy A, giờ công theo tháng (thiếu tháng) - không BHXH',{year:2026,plant:'A'},{plant:'A'},{BHXH:[]}],
    ['nhà máy B, giờ công cả năm - không BHXH',{year:2026,plant:'B'},{plant:'B'},{BHXH:[]}],
    ['A / X, giờ công theo tháng bộ phận - không BHXH',{year:2026,plant:'A',department:'X'},{plant:'A',department:'X'},{BHXH:[]}],
    ['B / Y, giờ công cả năm bộ phận - không BHXH',{year:2026,plant:'B',department:'Y'},{plant:'B',department:'Y'},{BHXH:[]}],
    ['B / Z, thiếu giờ công',{year:2026,plant:'B',department:'Z'},{plant:'B',department:'Z'},{BHXH:[]}],
    ['năm 2025, cả công ty',{year:2025},{},{BHXH:[]}],
    ['năm 2024 không dữ liệu',{year:2024},{},{BHXH:[]}]
  ];
  scenarios.forEach(([name,params,scope,extra])=>ok('parity 3.2: '+name,()=>{
    const sheets=Object.assign({ACCIDENT:accidents,EMPLOYEE:[],CAPA:[],INVESTIGATION:[],WORKING_HOURS:hours,BHXH:[]},extra);
    const o=oldStats(old,sheets,params,[]);
    const n=newSummary(sheets,params.year,scope,[]);
    assert.strictEqual(n.tRate.Incidents,o.kpi.accident,'accident');
    assert.strictEqual(n.tRate.Recordable,o.kpi.recordable,'recordable');
    assert.strictEqual(n.tRate.LostTimeCases,o.kpi.lostTimeCases,'lostTimeCases');
    assert.strictEqual(n.tRate.LostDays,o.kpi.lostDays,'lostDays');
    eqNum(o.kpi.FR,n.rates.FR,'FR'); eqNum(o.kpi.TRIR,n.rates.TRIR,'TRIR'); eqNum(o.kpi.SR,n.rates.SR,'SR');
    assert.strictEqual(o.kpi.workingHoursStatus,n.hours.status,'status');
    eqNum(o.kpi.workingHours,n.hours.hours>0?n.hours.hours:null,'hours');
    assert.deepStrictEqual(Array.from(o.kpi.workingHoursMonths),Array.from(n.hours.months),'months');
  }));
  ok('parity 3.2: giờ công cũ trong SETTING (chỉ cấp công ty)',()=>{
    const setting=[{Key:'WORKING_HOURS_2026',Value:'500000'}];
    const sheets={ACCIDENT:accidents,EMPLOYEE:[],CAPA:[],INVESTIGATION:[],WORKING_HOURS:[],BHXH:[]};
    const o=oldStats(old,sheets,{year:2026},setting), n=newSummary(sheets,2026,{},setting);
    assert.strictEqual(o.kpi.workingHoursStatus,'LEGACY_SETTING'); assert.strictEqual(n.hours.status,'LEGACY_SETTING');
    eqNum(o.kpi.FR,n.rates.FR,'FR'); eqNum(o.kpi.SR,n.rates.SR,'SR');
  });
  // Khác biệt có chủ đích: 3.2 bỏ BHXH khi lọc nhà máy vì sheet BHXH không có cột Plant
  ok('khác biệt có chủ đích: lọc nhà máy vẫn tính ngày nghỉ BHXH (3.2 bỏ sót)',()=>{
    const sheets={ACCIDENT:accidents,EMPLOYEE:[],CAPA:[],INVESTIGATION:[],WORKING_HOURS:hours,BHXH:bhxhAll};
    const o=oldStats(old,sheets,{year:2026,plant:'B'},[]), n=newSummary(sheets,2026,{plant:'B'},[]);
    assert.ok(n.tRate.LostDays>=o.kpi.lostDays,'3.3 không được ít hơn 3.2'); 
    const base=newSummary(Object.assign({},sheets,{BHXH:[]}),2026,{plant:'B'},[]);
    assert.strictEqual(o.kpi.lostDays,base.tRate.LostDays,'3.2 khi lọc nhà máy = chỉ LostDays của sự cố');
    assert.ok(n.tRate.LostDays>base.tRate.LostDays,'3.3 phải cộng thêm BHXH');
  });
}

// ---------- test đơn vị riêng của 3.3 ----------
ok('đổi nhãn Anh/Trung không đổi phân loại recordable/lost time (resolver mô phỏng)',()=>{
  const map={'LOST_TIME':['lost time','nghỉ việc','损失工时'],'MEDICAL_TREATMENT':['medical treatment','điều trị y tế','医疗处理'],'FIRST_AID':['first aid','sơ cứu','急救']};
  const resolve=(g,raw)=>{ const k=String(raw||'').trim().toLowerCase(); for(const c in map) if(map[c].indexOf(k)>=0) return c; return null; };
  [['Lost Time','损失工时','Nghỉ việc'],['Medical Treatment','医疗处理','Điều trị y tế'],['First Aid','急救','Sơ cứu']].forEach(g=>{
    const r=g.map(v=>[E.isRecordable({Classification:v},resolve),E.isLostTime({Classification:v},resolve)]);
    assert.deepStrictEqual(r[0],r[1],g.join('/')); assert.deepStrictEqual(r[0],r[2],g.join('/'));
  });
  assert.strictEqual(E.isRecordable({Classification:'损失工时'},null),false,'không có resolver thì chữ Trung không nhận ra (đúng như 3.2)');
  assert.strictEqual(E.isRecordable({Classification:'损失工时'},resolve),true);
});
ok('giờ công theo phân xưởng: không lấy giờ nhà máy chia cho phân xưởng',()=>{
  const rows=[{Year:2026,Period:'ANNUAL',Plant:'A',Workshop:'',Department:'',Hours:100000,Status:'APPROVED'}];
  const r=E.pick(rows,2026,{plant:'A',workshop:'W1'},'Hours','sum',[]);
  assert.strictEqual(r.hasData,false);
  const rows2=rows.concat([{Year:2026,Period:'ANNUAL',Plant:'A',Workshop:'W1',Department:'',Hours:30000,Status:'APPROVED'}]);
  assert.strictEqual(E.pick(rows2,2026,{plant:'A',workshop:'W1'},'Hours','sum',[]).value,30000);
  assert.strictEqual(E.pick(rows2,2026,{plant:'A'},'Hours','sum',[]).value,100000,'cấp nhà máy ưu tiên dòng cấp nhà máy');
});
ok('giờ công cả năm không chia được theo tháng: ANNUAL_ONLY',()=>{
  const rows=[{Year:2026,Period:'ANNUAL',Plant:'',Workshop:'',Department:'',Hours:900000,Status:'APPROVED'}];
  const info=E.pick(rows,2026,{},'Hours','sum',[3]); const hs=E.hoursStatus(info,0,{});
  assert.strictEqual(hs.status,'ANNUAL_ONLY'); assert.strictEqual(hs.hours,0);
});
ok('giờ công theo tháng: lọc đúng một tháng',()=>{
  const rows=[1,2,3].map(m=>({Year:2026,Period:String(m).padStart(2,'0'),Plant:'',Workshop:'',Department:'',Hours:1000*m,Status:'APPROVED'}));
  const r=E.pick(rows,2026,{},'Hours','sum',[2]); assert.strictEqual(r.value,2000); assert.strictEqual(r.partial,false);
  const q=E.pick(rows,2026,{},'Hours','sum',[1,2,3]); assert.strictEqual(q.value,6000);
  const q2=E.pick(rows,2026,{},'Hours','sum',[3,4,5]); assert.strictEqual(q2.partial,true); assert.deepStrictEqual(Array.from(q2.missing),[4,5]);
});
ok('số người BHXH: lấy trung bình các tháng, không cộng dồn; dòng cả năm dùng được cho một tháng',()=>{
  const rows=[1,2,3].map((m,i)=>({Year:2026,Period:'0'+m,Plant:'',Workshop:'',Department:'',InsuredCount:[100,110,120][i],Status:'APPROVED'}));
  assert.strictEqual(E.pick(rows,2026,{},'InsuredCount','avg',[]).value,110);
  const ann=[{Year:2026,Period:'ANNUAL',Plant:'',Workshop:'',Department:'',InsuredCount:500,Status:'APPROVED'}];
  assert.strictEqual(E.pick(ann,2026,{},'InsuredCount','avg',[4]).value,500);
});
ok('tần suất TNLĐ / 1.000 người BHXH',()=>{ assert.strictEqual(E.freqPer1000(3,1500),2); assert.strictEqual(E.freqPer1000(3,0),null); });
ok('dòng DRAFT không được tính',()=>{
  const rows=[{Year:2026,Period:'ANNUAL',Plant:'',Workshop:'',Department:'',Hours:1,Status:'DRAFT'}];
  const r=E.pick(rows,2026,{},'Hours','sum',[]); assert.strictEqual(r.hasData,false); assert.strictEqual(r.pending,1);
});
ok('aggregateMonthly: CAPA theo phạm vi của sự cố, ngày đóng tính vào tháng đóng',()=>{
  const acc=[{AccidentID:'I1',IncidentDate:new Date(2026,2,3),Plant:'A',Workshop:'W1',Department:'X',Classification:'Lost Time',LostDays:2}];
  const capa=[{CapaID:'C1',AccidentID:'I1',Plant:'',CreatedDate:new Date(2026,2,5),ClosedDate:new Date(2026,3,9)}];
  const rows=E.aggregateMonthly({accidents:acc,capa:capa},null,'t');
  const mar=rows.find(r=>r.Month===3), apr=rows.find(r=>r.Month===4);
  assert.strictEqual(mar.Workshop,'W1'); assert.strictEqual(mar.CapaCreated,1); assert.strictEqual(apr.CapaClosed,1); assert.strictEqual(mar.LostTimeCases,1);
});
ok('compare: kỳ trước bằng 0 thì pct = null',()=>{ assert.strictEqual(E.compare(3,0).pct,null); assert.strictEqual(E.compare(3,2).pct,50); assert.strictEqual(E.compare(null,2).delta,null); });
console.log(`\n${passed} test đạt`+(process.exitCode?' - CÓ TEST LỖI':''));
