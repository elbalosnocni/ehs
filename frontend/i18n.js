// Lớp dịch giao diện vi / en / zh-CN. Giá trị lưu trong dữ liệu KHÔNG đổi theo ngôn ngữ.
const I18N={
  langs:['vi','en','zh'],
  locales:{vi:'vi-VN',en:'en-US',zh:'zh-CN'},
  lang:'vi',
  init(){
    let l=localStorage.getItem('ehs_lang');
    if(!l){try{l=(JSON.parse(localStorage.getItem('ehs_user')||'null')||{}).lang}catch(e){}}
    this.lang=this.langs.includes(l)?l:'vi';
    document.documentElement.lang=this.lang==='zh'?'zh-CN':this.lang;
    return this.lang;
  },
  t(key,params){
    const d=window.I18N_DICT||{};
    let s=(d[this.lang]&&d[this.lang][key])??(d.vi&&d.vi[key])??key;
    if(params)s=s.replace(/\{(\w+)\}/g,(m,k)=>params[k]!==undefined?params[k]:m);
    return s;
  },
  locale(){return this.locales[this.lang]},
  num(v,opt){return v===null||v===undefined||v===''||isNaN(Number(v))?'—':Number(v).toLocaleString(this.locale(),opt||{maximumFractionDigits:2})},
  monthShort(m){return new Date(2000,m-1,1).toLocaleString(this.locale(),{month:'short'})},
  error(r){ // r = phản hồi lỗi của API
    if(!r)return this.t('err.generic');
    const k='err.'+(r.code||r.message);const d=window.I18N_DICT||{};
    return(d.vi&&d.vi[k])?this.t(k):(r.message||this.t('err.generic'));
  },
  async set(l,{sync=true}={}){
    if(!this.langs.includes(l))return;
    this.lang=l;localStorage.setItem('ehs_lang',l);document.documentElement.lang=l==='zh'?'zh-CN':l;
    try{const u=JSON.parse(localStorage.getItem('ehs_user')||'null');if(u){u.lang=l;localStorage.setItem('ehs_user',JSON.stringify(u));if(sync&&u.token)API.post('setLanguage',{lang:l})}}catch(e){}
  },
  switcherHTML(){return `<select aria-label="${this.t('lang.label')}" onchange="changeLang(this.value)" class="text-xs rounded-lg px-2 py-1 border bg-white text-slate-800">${this.langs.map(l=>`<option value="${l}" ${l===this.lang?'selected':''}>${this.t('lang.'+l)}</option>`).join('')}</select>`}
};
I18N.init();
const t=(k,p)=>I18N.t(k,p);
