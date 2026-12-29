/**
 * Danh mục tổ chức: Nhà máy (PLANT) > Phân xưởng (WORKSHOP) > Bộ phận/Phòng ban (DEPARTMENT).
 * Bộ phận và phòng ban dùng chung trường Department (cột Kind phân biệt BO_PHAN / PHONG_BAN khi cần).
 * Giá trị lưu trong bản ghi nghiệp vụ là tên tiếng Việt (cột vi) hoặc một Alias; không sửa dữ liệu cũ.
 */
const Org = {
  TYPES: ['PLANT','WORKSHOP','DEPARTMENT'],
  _idx: null,
  slug: function(t){
    return String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D')
      .toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,40);
  },
  index: function(){
    if(this._idx) return this._idx;
    const map={PLANT:{},WORKSHOP:{},DEPARTMENT:{}}, rows={PLANT:{},WORKSHOP:{},DEPARTMENT:{}};
    Utils.getSheetData(CONFIG.SHEETS.ORG_UNIT).filter(r=>Lookup.isOn(r.Active)).forEach(r=>{
      const t=String(r.Type||'').toUpperCase(), c=String(r.Code||''); if(!map[t]||!c) return;
      rows[t][c]=r;
      [c,r.vi,r.en,r.zh].concat(String(r.Aliases||'').split(/[|;]/)).forEach(x=>{ const k=Lookup.norm(x); if(k&&!map[t][k]) map[t][k]=c; });
    });
    this._idx={map:map,rows:rows}; return this._idx;
  },
  label: function(type, raw, lang){
    const idx=this.index(), k=Lookup.norm(raw);
    if(!k) return '';
    const code=idx.map[type]&&idx.map[type][k];
    if(!code) return String(raw);
    return Lookup.pickLabel(idx.rows[type][code], lang, raw);
  },
  /** Chuẩn hóa một giá trị thô về giá trị lưu chuẩn (tên vi) nếu nhận ra, ngược lại giữ nguyên. */
  canonical: function(type, raw){
    const idx=this.index(), code=idx.map[type]&&idx.map[type][Lookup.norm(raw)];
    return code?String(idx.rows[type][code].vi||raw):String(raw||'').trim();
  },

  /** Tạo ORG_UNIT từ dữ liệu hiện có (chỉ thêm mới, không sửa). Bản dịch en/zh để trống, trạng thái DRAFT. */
  seedFromData: function(){
    const sources=[CONFIG.SHEETS.EMPLOYEE,CONFIG.SHEETS.ACCIDENT,CONFIG.SHEETS.CAPA,CONFIG.SHEETS.WORKING_HOURS,CONFIG.SHEETS.NEAR_MISS,CONFIG.SHEETS.UNSAFE_ACT,CONFIG.SHEETS.UNSAFE_CONDITION,CONFIG.SHEETS.INSPECTION,CONFIG.SHEETS.TRAINING,CONFIG.SHEETS.PPE,CONFIG.SHEETS.RISK_ASSESSMENT,CONFIG.SHEETS.USER];
    const found={PLANT:{},WORKSHOP:{},DEPARTMENT:{}}, parentVotes={};
    sources.forEach(n=>Utils.getSheetData(n).forEach(r=>{
      const p=Utils.sanitize(r.Plant), w=Utils.sanitize(r.Workshop), d=Utils.sanitize(r.Department);
      if(p) found.PLANT[p]=true;
      if(w){ found.WORKSHOP[w]=true; if(p){ parentVotes['W|'+w]=parentVotes['W|'+w]||{}; parentVotes['W|'+w][p]=(parentVotes['W|'+w][p]||0)+1; } }
      if(d){ found.DEPARTMENT[d]=true; const par=w||p; if(par){ parentVotes['D|'+d]=parentVotes['D|'+d]||{}; parentVotes['D|'+d][par]=(parentVotes['D|'+d][par]||0)+1; } }
    }));
    this._idx=null; const idx=this.index();
    const codeOfRaw=(t,raw)=>idx.map[t][Lookup.norm(raw)]||null;
    let added=0; const used={};
    this.TYPES.forEach(t=>Object.keys(found[t]).forEach(raw=>{
      if(codeOfRaw(t,raw)) return;
      let code=this.slug(raw)||('X'+Date.now()); const base=code; let i=2;
      while((idx.rows[t][code]||used[t+'|'+code])) code=base+'_'+(i++);
      used[t+'|'+code]=true;
      const votes=parentVotes[(t==='WORKSHOP'?'W|':'D|')+raw]; let parentRaw='';
      if(votes&&t!=='PLANT'){ parentRaw=Object.keys(votes).sort((a,b)=>votes[b]-votes[a])[0]; }
      let parentCode='';
      if(parentRaw){ parentCode=codeOfRaw('WORKSHOP',parentRaw)||codeOfRaw('PLANT',parentRaw)||(this.slug(parentRaw)); }
      Utils.appendObject(CONFIG.SHEETS.ORG_UNIT,{UnitID:Utils.generateId('ORG',CONFIG.SHEETS.ORG_UNIT,'UnitID'),Type:t,Code:code,ParentCode:parentCode,vi:raw,en:'',zh:'',Aliases:'',Kind:'',Active:true,TranslationStatus:'DRAFT',ApprovedBy:'',ApprovedDate:'',UpdatedDate:new Date()});
      added++;
    }));
    this._idx=null; return added;
  },

  get: function(payload){
    const s=Utils.requireAuth(payload.token); const lang=Lookup.lang(payload,s);
    return Utils.ok({lang:lang,data:this.listFor(s,lang),canApprove:Lookup.canApprove(s),isAdmin:s.role===CONFIG.ROLES.ADMIN});
  },
  listFor: function(s, lang){
    const all=Utils.getSheetData(CONFIG.SHEETS.ORG_UNIT).filter(r=>Lookup.isOn(r.Active));
    const byCode={}; all.forEach(r=>byCode[String(r.Code)]=r);
    const units=all.map(r=>{
      const par=byCode[String(r.ParentCode||'')];
      return {UnitID:r.UnitID,Type:String(r.Type).toUpperCase(),Code:r.Code,ParentCode:r.ParentCode||'',parentValue:par?String(par.vi):'',value:String(r.vi||''),label:Lookup.pickLabel(r,lang),vi:r.vi,en:r.en,zh:r.zh,Aliases:r.Aliases,Kind:r.Kind,TranslationStatus:r.TranslationStatus};
    });
    // Giới hạn theo phạm vi tài khoản
    const keep=units.filter(u=>{
      if(u.Type==='PLANT'&&s.plant) return u.value===String(s.plant);
      if(u.Type==='WORKSHOP'&&s.workshop) return u.value===String(s.workshop);
      if(u.Type==='DEPARTMENT'&&s.department) return u.value===String(s.department);
      return true;
    });
    return keep;
  },
  save: function(payload){
    const s=Utils.requireAuth(payload.token,[CONFIG.ROLES.ADMIN]); const d=payload.data||{};
    const type=String(d.Type||'').toUpperCase(); if(this.TYPES.indexOf(type)<0||!Utils.sanitize(d.vi)) throw new Error('INVALID_ORG_UNIT');
    const code=Utils.sanitize(d.Code).toUpperCase().replace(/[^A-Z0-9_]/g,'_')||this.slug(d.vi);
    const all=Utils.getSheetData(CONFIG.SHEETS.ORG_UNIT);
    const existing=all.find(r=>String(r.UnitID)===String(d.UnitID||'')) || all.find(r=>String(r.Type).toUpperCase()===type&&String(r.Code)===code);
    const o={Type:type,Code:code,ParentCode:Utils.sanitize(d.ParentCode),vi:Utils.sanitize(d.vi),en:Utils.sanitize(d.en),zh:Utils.sanitize(d.zh),Aliases:Utils.sanitize(d.Aliases),Kind:Utils.sanitize(d.Kind),Active:d.Active===undefined?true:Utils.parseBool(d.Active),TranslationStatus:'DRAFT',ApprovedBy:'',ApprovedDate:'',UpdatedDate:new Date()};
    this._idx=null;
    if(existing){ const r=Utils.updateObject(CONFIG.SHEETS.ORG_UNIT,existing.UnitID,'UnitID',o); Utils.writeAudit(s,'UPDATE','ORG_UNIT',existing.UnitID,r.old,r.new,'SUCCESS',''); return Utils.ok({id:existing.UnitID},'OK'); }
    o.UnitID=Utils.generateId('ORG',CONFIG.SHEETS.ORG_UNIT,'UnitID'); Utils.appendObject(CONFIG.SHEETS.ORG_UNIT,o); Utils.writeAudit(s,'CREATE','ORG_UNIT',o.UnitID,null,o,'SUCCESS','');
    return Utils.ok({id:o.UnitID},'OK');
  },
  approve: function(payload){
    const s=Utils.requireAuth(payload.token); if(!Lookup.canApprove(s)) throw new Error('FORBIDDEN');
    const id=String(payload.id||''); const r=Utils.updateObject(CONFIG.SHEETS.ORG_UNIT,id,'UnitID',{TranslationStatus:'APPROVED',ApprovedBy:s.username,ApprovedDate:new Date(),UpdatedDate:new Date()});
    Utils.writeAudit(s,'APPROVE_TRANSLATION','ORG_UNIT',id,r.old,r.new,'SUCCESS',''); this._idx=null;
    return Utils.ok({},'OK');
  },
  seed: function(payload){
    const s=Utils.requireAuth(payload.token,[CONFIG.ROLES.ADMIN]);
    const n=this.seedFromData(); Utils.writeAudit(s,'SEED_ORG','ORG_UNIT','',null,{added:n},'SUCCESS','');
    return Utils.ok({added:n},'OK');
  }
};
