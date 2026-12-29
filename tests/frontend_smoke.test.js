/** Smoke test giao diện bằng jsdom: dựng index.html, giả lập API, kiểm tra dashboard V2 ở 3 ngôn ngữ và 3 trang mới.
 *  Chạy: NODE_PATH=<thư mục chứa node_modules có jsdom> node tests/frontend_smoke.test.js */
const fs=require('fs'),path=require('path'),assert=require('assert');
const {JSDOM}=require('jsdom');
const fe=path.join(__dirname,'..','frontend');
const dict={}; ['vi','en','zh'].forEach(l=>{const w={};new Function('window',fs.readFileSync(path.join(fe,'i18n',l+'.js'),'utf8'))(w);dict[l]=w.I18N_DICT[l];});
// 1) từ điển: cùng bộ khoá + cùng tham số
const kv=Object.keys(dict.vi);['en','zh'].forEach(l=>{assert.deepStrictEqual(Object.keys(dict[l]),kv,'khoá lệch '+l);kv.forEach(k=>assert.deepStrictEqual((dict[l][k].match(/\{\w+\}/g)||[]).sort(),(dict.vi[k].match(/\{\w+\}/g)||[]).sort(),'tham số '+k));});
console.log('  ok  từ điển: '+kv.length+' khoá giống nhau ở vi/en/zh');
// 2) mọi t('...') trong frontend phải tồn tại
const src=['app.js','login.html','public-dashboard.html','index.html'].map(f=>fs.readFileSync(path.join(fe,f),'utf8')).join('\n');
const used=new Set();for(const m of src.matchAll(/\bt\('([\w.]*\w)'[,)]/g))used.add(m[1]);for(const m of src.matchAll(/data-i="([\w.]+)"/g))used.add(m[1]);
const dyn=['hours.READY','hours.PARTIAL','hours.LEGACY_SETTING','hours.MISSING','hours.ANNUAL_ONLY'].flatMap(p=>[p+'.title',p+'.msg']);
used.forEach(k=>assert.ok(dict.vi[k]!==undefined,'thiếu khoá '+k));dyn.forEach(k=>assert.ok(dict.vi[k]!==undefined,k));
['org.plant','kpi.FR','nav.headcount','nav.translations'].forEach(k=>assert.ok(dict.vi[k]));
['plant','workshop','department'].forEach(l=>assert.ok(dict.vi['chart.breakdown.'+l]));
console.log('  ok  '+used.size+' khoá dùng trong mã đều có bản dịch');

const compare=(v,p)=>({value:v,previous:p,delta:p==null?null:v-p,pct:p>0?Number(((v-p)*100/p).toFixed(1)):null});
const dashResp=(lang,status)=>({status:'success',year:2026,months:[],lang,stale:false,filters:{options:{plants:[{value:'Nhà máy A',label:lang==='zh'?'A 工厂':'Plant A',parentValue:''}],workshops:[{value:'PX1',label:'WS1',parentValue:'Nhà máy A'},{value:'PX2',label:'WS2',parentValue:'Nhà máy B'}],departments:[{value:'CNC',label:'CNC',parentValue:'PX1'}]}},
 fatalities:0,targets:{TRIR:{value:null,status:'PROPOSED',rag:null,green:2,amber:3,direction:'LOWER_BETTER',basis:'BENCHMARK'},FR:{value:2.5,status:'APPROVED',rag:'GREEN',green:3,amber:6,direction:'LOWER_BETTER',basis:'BENCHMARK'},SR:{status:'NONE'},FATALITY:{value:0,status:'APPROVED',rag:'GREEN',green:0,amber:0,direction:'LOWER_BETTER'},CAPA_ONTIME:{value:75,status:'APPROVED',rag:'RED',green:90,amber:80,direction:'HIGHER_BETTER'},INSPECTION_COMPLETION:{value:null,status:'NONE'}},remediation:{total:9,open:5,overdue:2,noDue:1,levels:{0:7,1:1,2:1,3:0},buckets:{NOT_DUE:3,D1_7:1,D8_30:1,D31_60:0,D60P:0},onTimeRate:75,doneInPeriod:4,onTime:3,late:1,unknownDoneDate:1,byDepartment:[],bySource:{}},inspection:{planned:0,done:0,missed:0,rate:null,monthsCounted:0},
 kpi:{incident:10,recordable:4,lostTimeCases:2,lostDays:15,nearMiss:7,capaClosed:3,openCapa:5,overdueCapa:1,missingWorkshop:3,FR:2.5,TRIR:null,SR:18.75,workingHours:800000,insured:1200,accidentFreq1000:3.33,hours:{status,source:'WORKING_HOURS',rows:5,pending:1,missing:[4,5]}},
 compare:{incident:compare(10,8),recordable:compare(4,4),lostTimeCases:compare(2,null),lostDays:compare(15,20),nearMiss:compare(7,7),FR:compare(2.5,null),TRIR:compare(null,1),SR:compare(18.75,20),accidentFreq1000:compare(3.33,2)},
 charts:{monthly:{incident:Array(12).fill(1),recordable:Array(12).fill(0),nearMiss:Array(12).fill(2),unsafe:Array(12).fill(0)},breakdown:{level:'workshop',rows:[{value:'PX1',label:'WS1',incidents:6,recordable:2,lostTimeCases:1,lostDays:9,FR:3,TRIR:null,hoursStatus:'READY'},{value:'',label:'',incidents:1,recordable:0,lostTimeCases:0,lostDays:0,FR:null,TRIR:null,hoursStatus:'MISSING'}]},cause:{labels:['x'],data:[1]},severity:{labels:['S'],data:[1]}}});

async function boot(lang){
  const html=fs.readFileSync(path.join(fe,'index.html'),'utf8').replace(/<script[^>]*src="https?:[^"]*"[^>]*><\/script>/g,'');
  const calls=[];
  const dom=new JSDOM(html,{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true});
  const w=dom.window;
  w.localStorage.setItem('ehs_user',JSON.stringify({token:'T',username:'admin',role:'Administrator',lang}));w.localStorage.setItem('ehs_lang',lang);
  w.Chart=function(el,cfg){this.cfg=cfg;this.destroy=()=>{};w.__charts=(w.__charts||[]).concat([cfg])};
  w.XLSX={};w.CONFIG={API_URL:'x'};
  w.__status='READY';
  w.fetch=async(u,o)=>{const p=JSON.parse(o.body);calls.push(p);
    const R=x=>({json:async()=>x});
    switch(p.action){
      case'getDashboardV2':return R(dashResp(p.lang,w.__status));
      case'getOrgUnits':return R({status:'success',canApprove:true,isAdmin:true,data:[{UnitID:'O1',Type:'PLANT',Code:'A',value:'Nhà máy A',label:'Plant A',vi:'Nhà máy A',en:'Plant A',zh:'A 工厂',TranslationStatus:'DRAFT',Aliases:'',Kind:'',ParentCode:''}]});
      case'getLookups':return R({status:'success',canApprove:true,data:[{LookupID:'L1',Group:'SEVERITY',Code:'MINOR',vi:'Nhẹ',en:'Minor',zh:'轻微',TranslationStatus:'DRAFT',Aliases:'',Sort:1}]});
      case'getHeadcount':return R({status:'success',canEdit:true,data:[{HeadcountID:'H1',Year:2026,Period:'ANNUAL',Plant:'Nhà máy A',Workshop:'',Department:'',InsuredCount:1200,Source:'BHXH',Status:'APPROVED'}]});
      case'getWorkingHours':return R({status:'success',data:[{HoursID:'W1',Year:2026,Period:'01',Plant:'Nhà máy A',Workshop:'PX1',Department:'',Hours:40000,Source:'cc',Status:''}]});
      case'getKpiTargets':return R({status:'success',canEdit:true,canApprove:true,approverRoles:['Administrator'],data:[{TargetID:'T1',KpiCode:'TRIR',Year:'',Plant:'',Workshop:'',Department:'',Green:2,Amber:3,Direction:'LOWER_BETTER',Source:'BENCHMARK',Status:'DRAFT',Notes:'ghi chu'}]});
      case'getInspectionPlan':return R({status:'success',canEdit:true,year:2026,data:[{PlanID:'P1',Year:2026,Month:3,Plant:'Nhà máy A',Workshop:'',Department:'',Area:'FIRE_PROTECTION',AreaLabel:'Fire protection',Frequency:'MONTHLY',PlannedCount:1,Status:'ACTIVE'}]});
      case'getInspectionCompletion':return R({status:'success',completion:{planned:2,done:1,missed:1,rate:50,monthsCounted:2,byArea:[{area:'FIRE_PROTECTION',label:'Fire protection',planned:2,done:1,rate:50}],byMonth:[]}});
      case'getInspectionAreas':return R({status:'success',data:[{code:'FIRE_PROTECTION',label:'Fire protection',frequency:'MONTHLY',kind:'LEGAL',basis:'b',sector:'A'}]});
      case'getRemediation':return R({status:'success',year:2026,total:1,truncated:false,escalation:[7,30],summary:{open:1,overdue:1,noDue:0,onTimeRate:null,doneInPeriod:0,unknownDoneDate:0,buckets:{NOT_DUE:0,D1_7:0,D8_30:1,D31_60:0,D60P:0},levels:{0:0,1:0,2:1,3:0},byDepartment:[{department:'Kho',overdue:1,open:1}]},items:[{Source:'CAPA',ID:'C1',Title:'Sửa che chắn',Owner:'An',Plant:'Nhà máy A',Workshop:'',Department:'Kho',Status:'OPEN',DueDate:'2026-11-01',daysOverdue:20,level:2,isOverdue:true}]});
      case'getStateReport':return R({status:'success',year:2026,rule:'LOST_OR_FATAL',canEdit:true,company:{name:'CÔNG TY CỔ PHẦN LIWAYWAY VIỆT NAM',address:'Số 14',industry:'Sản xuất các loại bánh từ bột',industryCode:'1071',typeName:'FDI',typeCode:'1600',receiver:'Sở Nội vụ'},checks:['Lao động nữ (150) lớn hơn tổng'],
        tnld:{counted:2,excluded:1,excludedByClass:{},total:{cases:2,fatalCases:0,persons:2,female:1,dead:0,severe:0},emp:{cases:1,fatalCases:0,persons:1,female:1,dead:0,severe:0},wkr:{cases:0,fatalCases:0,persons:0,female:0,dead:0,severe:0},obj:{cases:0,fatalCases:0,persons:0,female:0,dead:0,severe:0},unclassified:{cases:1,fatalCases:0,persons:1,female:0,dead:0,severe:0},causes:[{code:'EMP_NO_PPE',group:'EMP',label:'Không có phương tiện bảo vệ cá nhân',vals:{cases:1,fatalCases:0,persons:1,female:1,dead:0,severe:0}}],factors:[{name:'Máy',cases:2}],jobs:[{name:'Vận hành',cases:2}],damage:{days:5,costTotalK:100,medicalK:50,wageK:50,compensationK:0,propertyK:0}},
        atvsld:{counts:{auto:1,manual:0,missing:1},missing:['od_total'],sections:[{code:'A.1',title:'1. Lao động',rows:[{key:'workforce_total',label:'Tổng số lao động',unit:'Người',type:'auto',value:100,source:'AUTO',note:'ghi chu tu tinh'},{key:'od_total',label:'Tổng số người bị bệnh nghề nghiệp',unit:'Người',type:'manual',value:null,source:'MISSING',note:''}]}]}});
      default:return R({status:'success',data:[]});}};
  // chạy theo thứ tự như index.html
  for(const f of ['config.js','i18n/vi.js','i18n/en.js','i18n/zh.js','i18n.js','api.js','app.js']){
    let code=fs.readFileSync(path.join(fe,f),'utf8');
    if(f==='config.js')continue;
    // const/let ở top-level không lộ ra window: đưa các tên cần dùng lên window
    code=code.replace(/^(const|let) /gm,'var ');
    w.eval(code);
  }
  await new Promise(r=>setTimeout(r,60));
  return {w,calls,doc:w.document};
}
(async()=>{
  for(const lang of ['vi','en','zh']){
    const {w,calls,doc}=await boot(lang);
    const app=doc.getElementById('app').textContent;
    assert.ok(app.includes(dict[lang]['kpi.FR']),lang+': thẻ FR');
    assert.ok(app.includes(dict[lang]['hours.READY.title']),lang+': banner giờ công');
    assert.ok(app.includes(dict[lang]['dash.missingWorkshop'].replace('{n}','3')),lang+': cảnh báo thiếu phân xưởng');
    assert.ok(doc.getElementById('nav').textContent.includes(dict[lang]['nav.headcount']),lang+': menu số người BHXH');
    assert.ok(app.includes('▲')&&app.includes('▼'),lang+': mũi tên tăng/giảm');
    assert.strictEqual(calls.find(c=>c.action==='getDashboardV2').lang,lang,'lang gửi lên API');
    assert.ok(/—/.test(app),'giá trị null hiển thị —');
    assert.strictEqual((w.__charts||[]).length,4,lang+': 4 biểu đồ');
    assert.strictEqual(doc.documentElement.lang,lang==='zh'?'zh-CN':lang);
    // lọc phân tầng: chọn nhà máy A -> chỉ còn phân xưởng thuộc A
    const plant=doc.getElementById('dashPlant');plant.value='Nhà máy A';w.dashFilterChange('plant');
    const wsOpts=[...doc.getElementById('dashWorkshop').options].map(o=>o.value).filter(Boolean);
    assert.deepStrictEqual(wsOpts,['PX1'],lang+': lọc phân tầng');
    console.log('  ok  dashboard V2 ('+lang+')');
  }
  // đổi ngôn ngữ giữa chừng: gọi lại API với lang mới + gọi setLanguage
  { const {w,calls,doc}=await boot('vi'); await w.changeLang('zh'); await new Promise(r=>setTimeout(r,60));
    assert.ok(calls.some(c=>c.action==='setLanguage'&&c.lang==='zh'),'setLanguage');
    assert.strictEqual(calls.filter(c=>c.action==='getDashboardV2').pop().lang,'zh');
    assert.ok(doc.getElementById('app').textContent.includes(dict.zh['kpi.TRIR']));
    console.log('  ok  đổi ngôn ngữ vi→zh tải lại dashboard + lưu vào tài khoản'); }
  // các trạng thái giờ công
  for(const st of ['PARTIAL','MISSING','ANNUAL_ONLY','LEGACY_SETTING']){
    const {w,doc}=await boot('en');w.__status=st;await w.dashboard();
    const txt=doc.getElementById('app').textContent;assert.ok(txt.includes(dict.en['hours.'+st+'.title']),st);
    if(st==='PARTIAL')assert.ok(/Apr, May|Apr.*May/.test(txt),'liệt kê tháng thiếu');
  }
  console.log('  ok  banner giờ công: PARTIAL/MISSING/ANNUAL_ONLY/LEGACY_SETTING');
  // các trang mới
  { const {w,doc}=await boot('en');
    await w.go('workingHours');assert.ok(doc.getElementById('app').textContent.includes(dict.en['org.workshop'])&&doc.getElementById('app').textContent.includes('PX1'));
    await w.workingHoursForm();assert.ok(doc.querySelector('input[name=Workshop]'));
    await w.go('headcount');assert.ok(doc.getElementById('app').textContent.includes('1,200'));
    await w.headcountForm();assert.ok(doc.querySelector('input[name=InsuredCount]'));
    await w.go('translations');const tx=doc.getElementById('app').textContent;assert.ok(tx.includes('Minor')&&tx.includes('轻微')&&tx.includes(dict.en['common.approve']));
    await w.go('accidents');assert.ok(doc.getElementById('app').textContent.includes(dict.en.pagePartial),'trang chưa dịch có thông báo');
    console.log('  ok  trang giờ công / BHXH / bản dịch / thông báo trang chưa dịch'); }
  { const {w,doc}=await boot('en');const A=()=>doc.getElementById('app').textContent;
    await w.go('dashboard');assert.ok(A().includes(dict.en['rag.GREEN'])&&A().includes(dict.en['rag.RED'])&&A().includes(dict.en['rag.PROPOSED'])&&A().includes(dict.en['dash.targetsDraft']),'RAG + đề xuất');
    await w.go('targets');assert.ok(A().includes(dict.en['tg.proposalNote'])&&A().includes('ghi chu')&&A().includes(dict.en['status.APPROVED']),'trang mục tiêu có nút duyệt');
    await w.targetForm();assert.ok(doc.querySelector('select[name=KpiCode]')&&doc.querySelector('input[name=Green]'));
    await w.go('inspectionPlan');assert.ok(A().includes('Fire protection')&&A().includes('50%'),'kế hoạch kiểm tra');
    await w.ipGenForm?.();
    await w.go('remediation');assert.ok(A().includes('Sửa che chắn')&&A().includes(dict.en['rm.bucket.D8_30']),'theo dõi khắc phục');
    assert.ok(!A().includes(dict.en.pagePartial),'trang mới đã dịch');
    console.log('  ok  trang mục tiêu / kế hoạch kiểm tra / theo dõi khắc phục / RAG dashboard'); }
  { const {w,doc}=await boot('en');const A=()=>doc.getElementById('app').textContent;
    await w.go('stateReport');assert.ok(A().includes(dict.en['sr.part1'])&&A().includes('LIWAYWAY')&&A().includes(dict.en['sr.unclassified'])&&A().includes('Lao động nữ (150)'),'báo cáo nhà nước');
    assert.ok(doc.querySelector('input[data-key=od_total]')&&!doc.querySelector('input[data-key=workforce_total]'),'ô nhập chỉ cho chỉ tiêu chưa tự tính');
    assert.ok(A().includes(dict.en['sr.src.MISSING'])&&A().includes(dict.en['sr.src.AUTO']),'nhãn nguồn bằng chữ');
    assert.ok(!A().includes(dict.en.pagePartial));
    console.log('  ok  trang báo cáo nhà nước'); }
  console.log('\nFrontend smoke test: đạt');
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
