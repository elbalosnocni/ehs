/**
 * Bộ tính số liệu cho báo cáo nhà nước năm (thuần hàm, kiểm thử bằng node):
 *  - Báo cáo tổng hợp TNLĐ cấp cơ sở (Phụ lục XII, NĐ 39/2016/NĐ-CP)
 *  - Báo cáo công tác ATVSLĐ của doanh nghiệp (Phụ lục II, TT 07/2016/TT-BLĐTBXH)
 * Mỗi chỉ tiêu có nguồn: AUTO (hệ thống tính), MANUAL (đã nhập tay), MISSING (chưa có, để trống, KHÔNG tự điền 0).
 */
const StateReportEngine = {
  // ---- nguyên nhân TNLĐ (mục 1.1 Phụ lục XII). group: EMP = do người sử dụng lao động, WKR = do người lao động, OBJ = khách quan
  CAUSES: [
    ['EMP_NO_SAFETY_DEVICE','EMP','Không có thiết bị an toàn hoặc thiết bị không đảm bảo an toàn','Employer: no safety equipment or unsafe equipment','雇主：无安全设备或设备不安全','không có thiết bị an toàn|thiết bị không an toàn|thiết bị không đảm bảo'],
    ['EMP_NO_PPE','EMP','Không có phương tiện bảo vệ cá nhân hoặc phương tiện bảo vệ cá nhân không tốt','Employer: no PPE or defective PPE','雇主：无劳保用品或劳保用品不良','không có ppe|ppe không tốt|không có phương tiện bảo vệ'],
    ['EMP_WORK_ORG','EMP','Tổ chức lao động chưa hợp lý','Employer: poor work organisation','雇主：劳动组织不合理','tổ chức lao động'],
    ['EMP_NO_TRAINING','EMP','Chưa huấn luyện hoặc huấn luyện an toàn, vệ sinh lao động chưa đầy đủ','Employer: no or inadequate OSH training','雇主：未培训或培训不足','chưa huấn luyện|huấn luyện chưa đầy đủ'],
    ['EMP_NO_PROCEDURE','EMP','Không có quy trình an toàn hoặc biện pháp làm việc an toàn','Employer: no safe procedure','雇主：无安全规程或安全作业措施','không có quy trình|không có biện pháp'],
    ['EMP_WORK_CONDITION','EMP','Điều kiện làm việc không tốt','Employer: poor working conditions','雇主：作业条件不良','điều kiện làm việc không tốt'],
    ['WKR_VIOLATION','WKR','Vi phạm nội quy, quy trình, quy chuẩn, biện pháp làm việc an toàn','Worker: violated rules or safe procedures','劳动者：违反规章、规程或安全措施','vi phạm nội quy|vi phạm quy trình|vi phạm'],
    ['WKR_NO_PPE','WKR','Không sử dụng phương tiện bảo vệ cá nhân','Worker: did not use PPE','劳动者：未使用劳保用品','không sử dụng ppe|không dùng ppe|không sử dụng phương tiện bảo vệ'],
    ['OBJECTIVE','OBJ','Khách quan khó tránh / Nguyên nhân chưa kể đến','Objective, hard to avoid / other','客观难以避免/其他','khách quan|khó tránh|nguyên nhân khác']
  ],
  COST_TYPES: { MEDICAL:/y tế|medical|viện phí|thuốc|hospital/i, WAGE:/lương|wage|salary|nghỉ/i, COMPENSATION:/bồi thường|trợ cấp|compensat|allowance/i, PROPERTY:/tài sản|property|thiệt hại vật chất|damage/i },
  FEMALE: /^(nữ|nu|female|f|女)$/i,

  S: function(v){ return v==null?'':String(v).trim(); },
  num: function(v){ if(v===''||v==null) return null; const n=Number(String(v).replace(/,/g,'')); return isNaN(n)?null:n; },
  yearOf: function(v){ const p=PlanEngine.ymd(v); return p?p.y:null; },

  /** Quy tắc đếm vụ TNLĐ. LOST_OR_FATAL (mặc định): ca nghỉ việc/tử vong/LostDays>0. WITH_MEDICAL: thêm ca điều trị y tế.
   * Đây là giả định cần HSE xác nhận với Sở Nội vụ; số liệu loại ra được trả về để đối chiếu. */
  countable: function(a,resolve,rule){
    const cls=resolve('CLASSIFICATION',a.Classification)||'', sev=resolve('SEVERITY',a.Severity)||'';
    const lost=this.num(a.LostDays)||0;
    if(cls==='NEAR_MISS') return false;
    if(cls==='FATAL'||sev==='FATAL'||cls==='LOST_TIME'||lost>0) return true;
    if(rule==='WITH_MEDICAL'&&cls==='MEDICAL_TREATMENT') return true;
    return false;
  },

  /** accidents: hàng ACCIDENT; emps: map EmpID -> {Gender}; costs: hàng COST; medical: hàng MEDICAL. */
  tnld: function(o){
    const resolve=o.resolve, year=o.year, rule=o.rule||'LOST_OR_FATAL';
    const empIdx=o.employees||{};
    const inYear=(o.accidents||[]).filter(a=>!/^archived$/i.test(this.S(a.Status))&&this.yearOf(a.IncidentDate)===year);
    const counted=[],excluded=[];
    inYear.forEach(a=>{ (this.countable(a,resolve,rule)?counted:excluded).push(a); });
    const mk=()=>({cases:0,fatalCases:0,multi:0,persons:0,female:0,dead:0,severe:0});
    const byCode={}; this.CAUSES.forEach(c=>byCode[c[0]]=mk());
    const unclassified=mk(), total=mk();
    const add=(t,a,isF,dead,severe)=>{ t.cases++; if(dead) t.fatalCases++; t.persons++; if(isF) t.female++; if(dead) t.dead++; if(severe) t.severe++; };
    const factors={},jobs={};
    counted.forEach(a=>{
      const cls=resolve('CLASSIFICATION',a.Classification), sev=resolve('SEVERITY',a.Severity);
      const dead=(cls==='FATAL'||sev==='FATAL'), severe=!dead&&(sev==='SERIOUS'||sev==='CRITICAL');
      const emp=empIdx[this.S(a.EmpID)], isF=!!(emp&&this.FEMALE.test(this.S(emp.Gender)));
      let code=resolve('TNLD_CAUSE',a.RootCause)||resolve('TNLD_CAUSE',a.ImmediateCause);
      add(total,a,isF,dead,severe);
      if(code&&byCode[code]) add(byCode[code],a,isF,dead,severe); else add(unclassified,a,isF,dead,severe);
      const f=this.S(a.InjuryFactor)||'(chưa ghi)'; factors[f]=(factors[f]||0)+1;
      const j=this.S(a.Position)||'(chưa ghi)'; jobs[j]=(jobs[j]||0)+1;
    });
    const sum=g=>{ const t=mk(); this.CAUSES.filter(c=>c[1]===g).forEach(c=>Object.keys(t).forEach(k=>t[k]+=byCode[c[0]][k])); return t; };
    // thiệt hại
    const ids={}; counted.forEach(a=>ids[this.S(a.AccidentID)]=true);
    let days=0; counted.forEach(a=>days+=this.num(a.LostDays)||0);
    const cost={MEDICAL:0,WAGE:0,COMPENSATION:0,PROPERTY:0,OTHER:0}; const costAcc={};
    (o.costs||[]).forEach(c=>{
      if(!ids[this.S(c.AccidentID)]) return;
      const amt=this.num(c.Amount)||0; const cur=this.S(c.Currency).toUpperCase();
      if(cur&&cur!=='VND'&&cur!=='VNĐ') { cost.OTHER+=0; cost.foreign=(cost.foreign||0)+1; return; }
      const type=this.S(c.CostType); let k='OTHER';
      for(const key of ['COMPENSATION','PROPERTY','MEDICAL','WAGE']) if(this.COST_TYPES[key].test(type)){ k=key; break; }
      cost[k]+=amt; if(k==='MEDICAL') costAcc[this.S(c.AccidentID)]=true;
    });
    (o.medical||[]).forEach(m=>{ const id=this.S(m.AccidentID); if(ids[id]&&!costAcc[id]) cost.MEDICAL+=this.num(m.MedicalCost)||0; });
    const toK=v=>Math.round(v/1000*100)/100; // đồng -> nghìn đồng (1.000 đ)
    return {
      year:year,rule:rule,counted:counted.length,excluded:excluded.length,
      excludedByClass:excluded.reduce((m,a)=>{const k=resolve('CLASSIFICATION',a.Classification)||'(khác)';m[k]=(m[k]||0)+1;return m;},{}),
      total:total,unclassified:unclassified,byCode:byCode,emp:sum('EMP'),wkr:sum('WKR'),obj:sum('OBJ'),
      factors:Object.keys(factors).map(k=>({name:k,cases:factors[k]})).sort((a,b)=>b.cases-a.cases),
      jobs:Object.keys(jobs).map(k=>({name:k,cases:jobs[k]})).sort((a,b)=>b.cases-a.cases),
      damage:{days:days,costTotalK:toK(cost.MEDICAL+cost.WAGE+cost.COMPENSATION+cost.OTHER),medicalK:toK(cost.MEDICAL),wageK:toK(cost.WAGE),compensationK:toK(cost.COMPENSATION),propertyK:toK(cost.PROPERTY),otherK:toK(cost.OTHER),foreignCurrencyRows:cost.foreign||0}
    };
  },

  // ---- Báo cáo công tác ATVSLĐ: danh sách chỉ tiêu. type: 'auto' (tính), 'manual' (nhập tay), 'text'.
  // Mỗi mục: [key, mã mục, nhãn, ĐVT, type]
  ATVSLD: [
    ['sec','A.1','1. Lao động'],
    ['workforce_total','1.1','Tổng số lao động','Người','auto'],
    ['staff_atvsld','1.1','+ Người làm công tác an toàn, vệ sinh lao động','Người','manual'],
    ['staff_medical','1.1','+ Người làm công tác y tế','Người','manual'],
    ['workforce_female','1.1','+ Lao động nữ','Người','auto'],
    ['workforce_hazard','1.1','+ Lao động làm việc trong điều kiện nặng nhọc, độc hại, nguy hiểm (loại IV, V, VI)','Người','manual'],
    ['workforce_minor','1.1','+ Lao động là người chưa thành niên','Người','auto'],
    ['workforce_under15','1.1','+ Người dưới 15 tuổi','Người','auto'],
    ['workforce_disabled','1.1','+ Người khuyết tật','Người','manual'],
    ['workforce_elderly','1.1','+ Lao động là người cao tuổi','Người','manual'],
    ['sec','A.2','2. Tai nạn lao động'],
    ['tnld_cases','2','- Tổng số vụ tai nạn lao động','Vụ','auto'],
    ['tnld_fatal_cases','2','+ Trong đó, số vụ có người chết','Vụ','auto'],
    ['tnld_persons','2','- Tổng số người bị tai nạn lao động','Người','auto'],
    ['tnld_dead','2','+ Trong đó, số người chết vì tai nạn lao động','Người','auto'],
    ['tnld_cost','2','- Tổng chi phí cho tai nạn lao động (cấp cứu, điều trị, trả lương ngày nghỉ, bồi thường, trợ cấp…)','Triệu đồng','auto'],
    ['tnld_days','2','- Số ngày công nghỉ vì tai nạn lao động','Ngày','auto'],
    ['sec','A.3','3. Bệnh nghề nghiệp'],
    ['od_total','3','- Tổng số người bị bệnh nghề nghiệp cộng dồn tại thời điểm báo cáo','Người','manual'],
    ['od_new','3','+ Trong đó, số người mắc mới bệnh nghề nghiệp','Người','manual'],
    ['od_days','3','- Số ngày công nghỉ vì bệnh nghề nghiệp','Ngày','manual'],
    ['od_early_retire','3','- Số người phải nghỉ trước tuổi hưu vì bệnh nghề nghiệp','Người','manual'],
    ['od_cost','3','- Tổng chi phí cho người bị bệnh nghề nghiệp phát sinh trong năm','Triệu đồng','manual'],
    ['sec','A.4','4. Kết quả phân loại sức khỏe của người lao động (khám sức khỏe định kỳ)'],
    ['health_1','4','+ Loại I','Người','manual'],['health_2','4','+ Loại II','Người','manual'],['health_3','4','+ Loại III','Người','manual'],['health_4','4','+ Loại IV','Người','manual'],['health_5','4','+ Loại V','Người','manual'],
    ['sec','A.5','5. Huấn luyện về an toàn, vệ sinh lao động (số người được huấn luyện / số người hiện có của nhóm)'],
    ['train_g1_done','5a','a) Nhóm 1: số người được huấn luyện','Người','manual'],['train_g1_total','5a','a) Nhóm 1: số người hiện có','Người','manual'],
    ['train_g2_done','5b','b) Nhóm 2: số người được huấn luyện','Người','manual'],['train_g2_total','5b','b) Nhóm 2: số người hiện có','Người','manual'],
    ['train_g3_done','5c','c) Nhóm 3: số người được huấn luyện','Người','manual'],['train_g3_total','5c','c) Nhóm 3: số người hiện có','Người','manual'],
    ['train_g3_self','5c','- Trong đó tự huấn luyện (nhóm 3)','Người','manual'],['train_g3_hired','5c','- Trong đó thuê tổ chức cung cấp dịch vụ huấn luyện (nhóm 3)','Người','manual'],
    ['train_g4_done','5d','d) Nhóm 4: số người được huấn luyện','Người','manual'],['train_g4_total','5d','d) Nhóm 4: số người hiện có','Người','manual'],
    ['train_g5_done','5đ','đ) Nhóm 5: số người được huấn luyện','Người','manual'],['train_g5_total','5đ','đ) Nhóm 5: số người hiện có','Người','manual'],
    ['train_g6_done','5e','e) Nhóm 6: số người được huấn luyện','Người','manual'],['train_g6_total','5e','e) Nhóm 6: số người hiện có','Người','manual'],
    ['train_cost','5g','g) Tổng chi phí huấn luyện','Triệu đồng','manual'],
    ['sec','A.6','6. Máy, thiết bị, vật tư có yêu cầu nghiêm ngặt về an toàn, vệ sinh lao động'],
    ['mach_total','6','- Tổng số','Cái','manual'],['mach_inuse','6','+ Đang được sử dụng','Cái','manual'],['mach_inspected','6','+ Số đã được kiểm định','Cái','manual'],['mach_not_inspected','6','+ Số chưa được kiểm định','Cái','manual'],['mach_declared','6','+ Số đã được khai báo','Cái','manual'],['mach_not_declared','6','+ Số chưa được khai báo','Cái','manual'],
    ['sec','A.7','7. Thời giờ làm việc, thời giờ nghỉ ngơi'],
    ['ot_people','7','- Tổng số người làm thêm trong năm','Người','manual'],['ot_hours','7','- Tổng số giờ làm thêm trong năm','Giờ','manual'],['ot_max_month','7','- Số giờ làm thêm cao nhất trong 01 tháng','Giờ','manual'],
    ['sec','A.8','8. Bồi dưỡng chống độc hại bằng hiện vật'],
    ['inkind_people','8','- Tổng số người','Người','manual'],['inkind_cost','8','- Tổng chi phí','Triệu đồng','manual'],
    ['sec','A.9','9. Tình hình quan trắc môi trường lao động'],
    ['mon_samples','9','- Số mẫu quan trắc môi trường lao động','Mẫu','manual'],['mon_failed','9','- Số mẫu không đạt tiêu chuẩn','Mẫu','manual'],
    ['mon_temp_failed','9','+ Nhiệt độ: số mẫu không đạt','Mẫu','manual'],['mon_temp_total','9','+ Nhiệt độ: tổng số mẫu','Mẫu','manual'],
    ['mon_humidity_failed','9','+ Độ ẩm: số mẫu không đạt','Mẫu','manual'],['mon_humidity_total','9','+ Độ ẩm: tổng số mẫu','Mẫu','manual'],
    ['mon_wind_failed','9','+ Tốc độ gió: số mẫu không đạt','Mẫu','manual'],['mon_wind_total','9','+ Tốc độ gió: tổng số mẫu','Mẫu','manual'],
    ['mon_light_failed','9','+ Ánh sáng: số mẫu không đạt','Mẫu','manual'],['mon_light_total','9','+ Ánh sáng: tổng số mẫu','Mẫu','manual'],
    ['mon_noise_failed','9','+ Ồn: số mẫu không đạt','Mẫu','manual'],['mon_noise_total','9','+ Ồn: tổng số mẫu','Mẫu','manual'],
    ['mon_dust_failed','9','+ Bụi: số mẫu không đạt','Mẫu','manual'],['mon_dust_total','9','+ Bụi: tổng số mẫu','Mẫu','manual'],
    ['mon_vibration_failed','9','+ Rung: số mẫu không đạt','Mẫu','manual'],['mon_vibration_total','9','+ Rung: tổng số mẫu','Mẫu','manual'],
    ['mon_gas_failed','9','+ Hơi khí độc: số mẫu không đạt','Mẫu','manual'],['mon_gas_total','9','+ Hơi khí độc: tổng số mẫu','Mẫu','manual'],
    ['mon_radiation_failed','9','+ Phóng xạ: số mẫu không đạt','Mẫu','manual'],['mon_radiation_total','9','+ Phóng xạ: tổng số mẫu','Mẫu','manual'],
    ['mon_emf_failed','9','+ Điện từ trường: số mẫu không đạt','Mẫu','manual'],['mon_emf_total','9','+ Điện từ trường: tổng số mẫu','Mẫu','manual'],
    ['mon_other_failed','9','+ Khác: số mẫu không đạt','Mẫu','manual'],['mon_other_total','9','+ Khác: tổng số mẫu','Mẫu','manual'],
    ['sec','A.10','10. Chi phí thực hiện kế hoạch an toàn, vệ sinh lao động'],
    ['cost_safety_tech','10','- Các biện pháp kỹ thuật an toàn','Triệu đồng','manual'],['cost_hygiene_tech','10','- Các biện pháp kỹ thuật vệ sinh','Triệu đồng','manual'],['cost_ppe','10','- Trang bị phương tiện bảo vệ cá nhân','Triệu đồng','manual'],['cost_health','10','- Chăm sóc sức khỏe người lao động','Triệu đồng','manual'],['cost_training_comm','10','- Tuyên truyền, huấn luyện','Triệu đồng','manual'],['cost_risk_assessment','10','- Đánh giá nguy cơ rủi ro về an toàn, vệ sinh lao động','Triệu đồng','manual'],['cost_other','10','- Chi khác','Triệu đồng','manual'],
    ['sec','A.11','11. Tổ chức cung cấp dịch vụ'],
    ['svc_osh','11a','a) Dịch vụ về an toàn, vệ sinh lao động được thuê (nếu thuê): tên tổ chức','Tên tổ chức','text'],['svc_medical','11b','b) Dịch vụ về y tế được thuê (nếu thuê): tên tổ chức','Tên tổ chức','text'],
    ['sec','A.12','12. Đánh giá nguy cơ rủi ro và hiệu quả biện pháp phòng chống'],
    ['risk_assessment_month','12','Thời điểm tổ chức đánh giá định kỳ nguy cơ rủi ro về ATVSLĐ (tháng/năm)','Tháng, năm','text'],
    ['hazards_identified','13a','a) Số yếu tố nguy hiểm, yếu tố có hại đã được nhận diện trong kỳ đánh giá','Yếu tố','auto'],
    ['hazards_improved','13b','b) Số yếu tố nguy hiểm, yếu tố có hại đã được cải thiện trong năm','Yếu tố','manual']
  ],

  /** Dựng báo cáo ATVSLĐ. auto = {key:{value,note}}; manual = {key:value}. */
  atvsld: function(auto,manual){
    const sections=[]; let cur=null; const missing=[]; let nAuto=0,nManual=0;
    this.ATVSLD.forEach(r=>{
      if(r[0]==='sec'){ cur={code:r[1],title:r[2],rows:[]}; sections.push(cur); return; }
      const key=r[0], type=r[4], a=auto[key], m=manual[key];
      let value=null,source='MISSING',note='';
      if(m!==undefined&&m!==null&&m!==''){ value=m; source='MANUAL'; nManual++; if(a&&a.value!==null&&a.value!==undefined&&String(a.value)!==String(m)) note='Hệ thống tính '+a.value+'; đang dùng số nhập tay.'; }
      else if(a&&a.value!==null&&a.value!==undefined){ value=a.value; source='AUTO'; note=a.note||''; nAuto++; }
      else { note=(a&&a.note)||''; missing.push(key); }
      cur.rows.push({key:key,ref:r[1],label:r[2],unit:r[3],type:type,value:value,source:source,note:note});
    });
    return {sections:sections,missing:missing,counts:{auto:nAuto,manual:nManual,missing:missing.length}};
  },

  /** Đối chiếu logic trước khi nhập cổng. Trả về cảnh báo (không chặn). */
  checks: function(rep,tn){
    const val={}; rep.sections.forEach(s=>s.rows.forEach(r=>{ val[r.key]=r.value; }));
    const w=[]; const N=k=>{ const n=this.num(val[k]); return n; };
    const tot=N('workforce_total');
    [['workforce_female','Lao động nữ'],['staff_atvsld','Người làm ATVSLĐ'],['staff_medical','Người làm y tế'],['workforce_hazard','Lao động nặng nhọc, độc hại']].forEach(p=>{ const v=N(p[0]); if(tot!==null&&v!==null&&v>tot) w.push(p[1]+' ('+v+') lớn hơn tổng số lao động ('+tot+').'); });
    const hs=[1,2,3,4,5].map(i=>N('health_'+i)); if(hs.every(x=>x!==null)&&tot!==null){ const s=hs.reduce((a,b)=>a+b,0); if(s>tot) w.push('Tổng phân loại sức khỏe ('+s+') lớn hơn tổng số lao động ('+tot+').'); }
    for(let g=1;g<=6;g++){ const d=N('train_g'+g+'_done'),t=N('train_g'+g+'_total'); if(d!==null&&t!==null&&d>t) w.push('Nhóm '+g+': số được huấn luyện ('+d+') lớn hơn số hiện có ('+t+').'); }
    const g3=N('train_g3_done'),sf=N('train_g3_self'),hr=N('train_g3_hired'); if(g3!==null&&sf!==null&&hr!==null&&sf+hr!==g3) w.push('Nhóm 3: tự huấn luyện + thuê ('+(sf+hr)+') khác tổng được huấn luyện ('+g3+').');
    const mi=N('mach_inuse'),ins=N('mach_inspected'),ni=N('mach_not_inspected'); if(mi!==null&&ins!==null&&ni!==null&&ins+ni!==mi) w.push('Máy thiết bị: đã + chưa kiểm định ('+(ins+ni)+') khác số đang sử dụng ('+mi+').');
    const dc=N('mach_declared'),nd=N('mach_not_declared'); if(mi!==null&&dc!==null&&nd!==null&&dc+nd!==mi) w.push('Máy thiết bị: đã + chưa khai báo ('+(dc+nd)+') khác số đang sử dụng ('+mi+').');
    const ms=N('mon_samples'),mf=N('mon_failed'); if(ms!==null&&mf!==null&&mf>ms) w.push('Số mẫu không đạt ('+mf+') lớn hơn tổng số mẫu ('+ms+').');
    ['temp','humidity','wind','light','noise','dust','vibration','gas','radiation','emf','other'].forEach(f=>{ const a=N('mon_'+f+'_failed'),b=N('mon_'+f+'_total'); if(a!==null&&b!==null&&a>b) w.push('Quan trắc '+f+': số mẫu không đạt lớn hơn tổng số mẫu.'); });
    const ot=N('ot_hours'),om=N('ot_max_month'); if(ot!==null&&om!==null&&om>ot) w.push('Giờ làm thêm cao nhất 1 tháng lớn hơn tổng giờ làm thêm cả năm.');
    if(tn){ if(tn.unclassified.cases>0) w.push(tn.unclassified.cases+' vụ TNLĐ chưa phân loại nguyên nhân chính: cổng Sở yêu cầu 01 nguyên nhân chính cho mỗi vụ.');
      if(tn.excluded>0) w.push(tn.excluded+' hồ sơ sự cố không được tính là TNLĐ theo quy tắc đếm hiện hành ('+JSON.stringify(tn.excludedByClass)+'). HSE xác nhận quy tắc.'); }
    return w;
  }
};
