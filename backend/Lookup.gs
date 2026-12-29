/**
 * Danh mục mã hóa + bản dịch Việt - Anh - Trung.
 * Dữ liệu nghiệp vụ lưu theo giá trị hiện có (không ghi đè dữ liệu cũ); mã chuẩn hóa tìm qua Code/vi/en/zh/Aliases.
 * Bản dịch en/zh nạp sẵn ở trạng thái DRAFT, cần người được giao duyệt (SETTING TRANSLATION_APPROVER_ROLES).
 */
const Lookup = {
  SEED: [
    ['CAPA_STATUS','NOT_STARTED','Chưa thực hiện','Not started','未开始','open|mở|new',10],
    ['CAPA_STATUS','IN_PROGRESS','Đang thực hiện','In progress','进行中','đang xử lý|in progress',20],
    ['CAPA_STATUS','DONE','Hoàn thành','Completed','已完成','completed|done|hoàn tất',30],
    ['CAPA_STATUS','CLOSED','Đã đóng','Closed','已关闭','closed|verified|đã xác minh',40],
    ['CLASSIFICATION','FIRST_AID','Sơ cứu','First Aid','急救','first aid',10],
    ['CLASSIFICATION','MEDICAL_TREATMENT','Điều trị y tế','Medical Treatment','医疗处理','medical treatment',20],
    ['CLASSIFICATION','LOST_TIME','Nghỉ việc (mất thời gian lao động)','Lost Time','损失工时','lost time|nghỉ việc|lti',30],
    ['CLASSIFICATION','NEAR_MISS','Suýt xảy ra','Near Miss','险兆事件','near miss',40],
    ['CLASSIFICATION','FATAL','Tử vong','Fatal','死亡','fatal|tử vong',50],
    ['SEVERITY','MINOR','Nhẹ','Minor','轻微','nhẹ|minor',10],
    ['SEVERITY','MODERATE','Trung bình','Moderate','中等','trung bình|moderate',20],
    ['SEVERITY','SERIOUS','Nghiêm trọng','Serious','严重','nghiêm trọng|serious',30],
    ['SEVERITY','CRITICAL','Rất nghiêm trọng','Very serious','非常严重','rất nghiêm trọng|very serious|critical',40],
    ['SEVERITY','FATAL','Tử vong','Fatal','死亡','fatal|tử vong',50],
    ['INCIDENT_TYPE','INJURY','Chấn thương','Injury','人身伤害','injury',10],
    ['INCIDENT_TYPE','NEAR_MISS','Suýt xảy ra','Near Miss','险兆事件','near miss',20],
    ['INCIDENT_TYPE','UNSAFE_ACT','Hành vi không an toàn','Unsafe Act','不安全行为','unsafe act',30],
    ['INCIDENT_TYPE','UNSAFE_CONDITION','Điều kiện không an toàn','Unsafe Condition','不安全状态','unsafe condition',40],
    ['INCIDENT_TYPE','PROPERTY_DAMAGE','Thiệt hại tài sản','Property Damage','财产损失','property damage',50],
    ['PRIORITY','LOW','Thấp','Low','低','thấp|low',10],
    ['PRIORITY','MEDIUM','Trung bình','Medium','中','trung bình|medium',20],
    ['PRIORITY','HIGH','Cao','High','高','cao|high',30],
    ['PRIORITY','URGENT','Khẩn cấp','Urgent','紧急','khẩn cấp|urgent',40]
  ],
  _idx: null,

  norm: function(v){ return String(v==null?'':v).trim().toLowerCase().replace(/\s+/g,' '); },
  isOn: function(v){ return !/^(false|no|0|inactive)$/i.test(String(v==null?'':v).trim()); },
  lang: function(payload, user){
    const l=String((payload&&payload.lang)||(user&&user.lang)||'vi').toLowerCase();
    return CONFIG.LANGS.indexOf(l)>=0?l:'vi';
  },
  /** Lấy nhãn theo ngôn ngữ; thiếu thì lùi về vi rồi giá trị gốc. */
  pickLabel: function(row, lang, fallback){
    return String(row[lang]||'').trim()||String(row.vi||'').trim()||String(fallback||row.Code||'');
  },
  index: function(){
    if(this._idx) return this._idx;
    const map={}, rows={};
    Utils.getSheetData(CONFIG.SHEETS.LOOKUP).filter(r=>this.isOn(r.Active)).forEach(r=>{
      const g=String(r.Group||''), c=String(r.Code||''); if(!g||!c) return;
      map[g]=map[g]||{}; rows[g]=rows[g]||{}; rows[g][c]=r;
      [c,r.vi,r.en,r.zh].concat(String(r.Aliases||'').split(/[|;]/)).forEach(t=>{ const k=this.norm(t); if(k&&!map[g][k]) map[g][k]=c; });
    });
    this._idx={map:map,rows:rows};
    return this._idx;
  },
  resolver: function(){
    const idx=this.index();
    return (group,raw)=>{ const g=idx.map[group]; const k=this.norm(raw); return g&&k?(g[k]||null):null; };
  },
  code: function(group, raw){ return this.resolver()(group,raw); },
  label: function(group, raw, lang){
    const idx=this.index(), code=this.code(group,raw);
    if(!code) return String(raw==null?'':raw);
    return this.pickLabel(idx.rows[group][code], lang, raw);
  },
  approverRoles: function(){
    const s=Utils.getSheetData(CONFIG.SHEETS.SETTING).find(x=>String(x.Key)==='TRANSLATION_APPROVER_ROLES');
    return String((s&&s.Value)||'Administrator,Manager').split(',').map(x=>x.trim()).filter(Boolean);
  },
  canApprove: function(user){ return this.approverRoles().indexOf(user.role)>=0; },

  seed: function(){
    const have={}; Utils.getSheetData(CONFIG.SHEETS.LOOKUP).forEach(r=>have[r.Group+'|'+r.Code]=true);
    let added=0;
    this.SEED.forEach(x=>{
      if(have[x[0]+'|'+x[1]]) return;
      Utils.appendObject(CONFIG.SHEETS.LOOKUP,{LookupID:Utils.generateId('LKP',CONFIG.SHEETS.LOOKUP,'LookupID'),Group:x[0],Code:x[1],vi:x[2],en:x[3],zh:x[4],Aliases:x[5],Sort:x[6],Active:true,TranslationStatus:'DRAFT',ApprovedBy:'',ApprovedDate:'',UpdatedDate:new Date()});
      added++;
    });
    this._idx=null;
    return added;
  },

  get: function(payload){
    const s=Utils.requireAuth(payload.token); const lang=this.lang(payload,s);
    const groups=payload.group?[String(payload.group)]:null;
    let rows=Utils.getSheetData(CONFIG.SHEETS.LOOKUP).filter(r=>this.isOn(r.Active)&&(!groups||groups.indexOf(String(r.Group))>=0));
    rows.sort((a,b)=>String(a.Group).localeCompare(String(b.Group))||Number(a.Sort||0)-Number(b.Sort||0));
    const data=rows.map(r=>({LookupID:r.LookupID,Group:r.Group,Code:r.Code,vi:r.vi,en:r.en,zh:r.zh,Aliases:r.Aliases,Sort:r.Sort,TranslationStatus:r.TranslationStatus,label:this.pickLabel(r,lang)}));
    return Utils.ok({lang:lang,data:data,canApprove:this.canApprove(s)});
  },
  save: function(payload){
    const s=Utils.requireAuth(payload.token,[CONFIG.ROLES.ADMIN]); const d=payload.data||{};
    const group=Utils.sanitize(d.Group).toUpperCase(), code=Utils.sanitize(d.Code).toUpperCase().replace(/[^A-Z0-9_]/g,'_');
    if(!group||!code||!Utils.sanitize(d.vi)) throw new Error('INVALID_LOOKUP');
    const existing=Utils.getSheetData(CONFIG.SHEETS.LOOKUP).find(r=>String(r.Group)===group&&String(r.Code)===code);
    const o={Group:group,Code:code,vi:Utils.sanitize(d.vi),en:Utils.sanitize(d.en),zh:Utils.sanitize(d.zh),Aliases:Utils.sanitize(d.Aliases),Sort:Number(d.Sort||0),Active:d.Active===undefined?true:Utils.parseBool(d.Active),TranslationStatus:'DRAFT',ApprovedBy:'',ApprovedDate:'',UpdatedDate:new Date()};
    if(existing){ const r=Utils.updateObject(CONFIG.SHEETS.LOOKUP,existing.LookupID,'LookupID',o); Utils.writeAudit(s,'UPDATE','LOOKUP',existing.LookupID,r.old,r.new,'SUCCESS',''); this._idx=null; return Utils.ok({id:existing.LookupID},'OK'); }
    o.LookupID=Utils.generateId('LKP',CONFIG.SHEETS.LOOKUP,'LookupID'); Utils.appendObject(CONFIG.SHEETS.LOOKUP,o); Utils.writeAudit(s,'CREATE','LOOKUP',o.LookupID,null,o,'SUCCESS',''); this._idx=null;
    return Utils.ok({id:o.LookupID},'OK');
  },
  approve: function(payload){
    const s=Utils.requireAuth(payload.token); if(!this.canApprove(s)) throw new Error('FORBIDDEN');
    const id=String(payload.id||''); const r=Utils.updateObject(CONFIG.SHEETS.LOOKUP,id,'LookupID',{TranslationStatus:'APPROVED',ApprovedBy:s.username,ApprovedDate:new Date(),UpdatedDate:new Date()});
    Utils.writeAudit(s,'APPROVE_TRANSLATION','LOOKUP',id,r.old,r.new,'SUCCESS',''); this._idx=null;
    return Utils.ok({},'OK');
  }
};
