'use strict';
/* =====================================================================
   Billbook boot - event wiring, navigation, router, service worker.
   ===================================================================== */
A.close=closeM;
A.nav=id=>go('#/'+id);
A.list=t=>go('#/list/'+t);
A.new=t=>go('#/new/'+(t==='INV'&&typeof gstOn==='function'&&!gstOn()?'NB':t));
A.view=id=>go('#/view/'+id);
A.edit=id=>go('#/edit/'+id);

document.addEventListener('click',e=>{
 if(e.target.id==='modal')return closeM();
 const b=e.target.closest('[data-act]');
 if(b&&A[b.dataset.act])A[b.dataset.act](b.dataset.id,b);
});
document.addEventListener('change',e=>{const a=e.target.dataset.chg;if(a&&A[a])A[a](e.target.value,e.target)});
document.addEventListener('input',e=>{
 const t=e.target,ds=t.dataset;
 if(t.id==='i_n'&&A.itemFind&&$('#i_res')){A.itemFind(t.value);return}
 if(ds.lm&&LM){                                  /* line modal field */
  const k=ds.lm,v=t.value;
  LM.L[k]=/^(q|fl|r|g)$/.test(k)?(+v||0):v;
  if(k==='r')LM.L.ra=0;
  if(k==='fl'||k==='q')lineAuto();
  return;
 }
 if(ds.mk!==undefined&&LM){mkInput(t);return}
 if(ds.cf!==undefined&&ed){ed.cu=ed.cu||{};ed.cu[ds.cf]=t.value;return}
 const f=ds.f;if(!f||!ed)return;
 const v=t.value;
 ed[f]=t.type==='checkbox'?t.checked:(f==='ship'||f==='ro'||f==='amt'||f==='adv'||f==='gr')?(+v||0):v;
 if(f==='tax'||f==='ship'||f==='ro'||f==='gr')drawItems();
});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.f&&t.type==='checkbox'&&ed)ed[t.dataset.f]=t.checked});
window.addEventListener('resize',fit);

/* ---------- Measurement typing: ##.## with auto-advance (inches: 2 digits, cm: 3) ----------
   2 whole digits -> pause 550ms (type "." for decimals) -> next field; ".##" -> next at once;
   a 3rd digit spills into the next field; Enter / Tab / arrows move; last field -> Save button. */
let mkT=null;
const mkAll=()=>[...document.querySelectorAll('#modal input[data-mk]')];
const mkGo=(el,dir)=>{
 clearTimeout(mkT);
 const a=mkAll(),n=a[a.indexOf(el)+dir];
 if(n){n.focus();n.select()}else if(dir>0){const b=$('#l_save');if(b){b.focus();b.scrollIntoView({block:'center'})}}
};
const mkClean=(s,mx)=>{
 s=s.replace(/[^\d.]/g,'');
 const p=s.split('.');if(p.length>2)s=p[0]+'.'+p.slice(1).join('');
 const i=s.indexOf('.');
 return i<0?s.slice(0,mx):s.slice(0,i).slice(0,mx)+'.'+s.slice(i+1).slice(0,2);
};
const mkInput=t=>{
 clearTimeout(mkT);
 /* a value started with a space (or - / +) is a LOOSE measurement: it gets a line above it; anything else is Fit */
 const mx=t.dataset.u==='cm'?3:2,k=t.dataset.mk,raw=t.value,trail=/\d\s+$/.test(raw),lead=trail||/^[\s\-+]/.test(raw),body=raw.replace(/^[\s\-+]+/,''),L=LM.L;
 L.lo=L.lo||{};
 if(lead)L.lo[k]=1;else if(body.replace(/\D/g,'').length<=1)delete L.lo[k];
 const lo=!!L.lo[k],pre=lo?' ':'';
 t.classList.toggle('lo',lo);
 if(new RegExp('^\\d{'+(mx+1)+'}$').test(body)){          /* extra digit goes to the next field */
  const sp=body.slice(mx);t.value=pre+body.slice(0,mx);L.m[k]=body.slice(0,mx);
  const a=mkAll(),n=a[a.indexOf(t)+1];
  if(n){n.focus();n.value=sp;L.m[n.dataset.mk]=sp;n.classList.remove('lo');delete L.lo[n.dataset.mk];try{n.setSelectionRange(sp.length,sp.length)}catch(e){}}else mkGo(t,1);
  return;
 }
 const v=mkClean(body,mx);t.value=pre+v;
 L.m[k]=v;
 if(trail&&v){mkGo(t,1);return}      /* space after a value: loose (line above) and on to the next box */
 if(new RegExp('^\\d{0,'+mx+'}\\.\\d{2}$').test(v))mkGo(t,1);
};
/* tapping a filled field selects it so the next digits replace it (select must be synchronous, or fast typing loses a digit) */
document.addEventListener('focusin',e=>{if(e.target.dataset&&e.target.dataset.mk!==undefined){try{e.target.select()}catch(x){}}});
document.addEventListener('mouseup',e=>{if(e.target.dataset&&e.target.dataset.mk!==undefined)e.preventDefault()});
document.addEventListener('keydown',e=>{
 const t=e.target;if(!t.dataset||t.dataset.mk===undefined)return;
 const k=e.key,end=t.selectionStart===t.value.length,st=t.selectionStart===0;
 if(k==='Enter'||k==='ArrowDown'||(k==='ArrowRight'&&end)){e.preventDefault();mkGo(t,1)}
 else if(k==='ArrowUp'||(k==='ArrowLeft'&&st)){e.preventDefault();mkGo(t,-1)}
 else clearTimeout(mkT);
});

/* bottom navigation; deeper pages highlight the tab they belong to */
const NAV=[['dash','Home','\uD83C\uDFE0'],['orders','Orders','\u2702\uFE0F'],['billing','Billing','\uD83E\uDDFE'],['reports','Reports','\uD83D\uDCCA'],['settings','Settings','\u2699\uFE0F']];
const drawNav=()=>{const L=typeof EM!=='undefined'&&EM.on()?EM.navL():NAV.concat(typeof CL!=='undefined'&&CL.isAdmin&&CL.isAdmin()?[['admin','Admin','\uD83D\uDD11']]:[]);$('#nav').innerHTML=L.map(n=>`<a href="#/${n[0]}" data-t="${n[0]}"><span>${n[2]}</span>${n[1]}</a>`).join('')};
drawNav();

function render(){
 if(typeof DR!=='undefined')DR.leave();
 closeM();LM=null;drawNav();
 const [p0,a]=location.hash.slice(2).split('/');
 if(typeof EM!=='undefined'&&EM.on()){      /* employee: only My work / Completed */
  const q=EM.route(p0);
  document.querySelectorAll('#nav a').forEach(x=>x.classList.toggle('on',x.dataset.t===q));
  R[q](a);scrollTo(0,0);return;
 }
 const p=R[p0]?p0:'dash';
 const tab=tabOf(p,a);
 if(render.last!==location.hash){render.last=location.hash;app.classList.remove('anim');void app.offsetWidth;app.classList.add('anim');clearTimeout(render.tm);render.tm=setTimeout(()=>app.classList.remove('anim'),700)}
 document.querySelectorAll('#nav a').forEach(x=>x.classList.toggle('on',x.dataset.t===tab));
 R[p](a);scrollTo(0,0);
}
window.addEventListener('hashchange',render);

/* ---------- Android back button: close a popup, step back through pages, leave only from Home ---------- */
const BK={stack:[],skip:0,last:0};
const curH=()=>location.hash||'#/dash';
BK.stack.push(curH());
window.addEventListener('hashchange',()=>{
 if(BK.skip){BK.skip=0;return}
 const h=curH();if(BK.stack[BK.stack.length-1]!==h)BK.stack.push(h);
 if(BK.stack.length>60)BK.stack.shift();
});
BK.to=h=>{if(h!==curH())BK.skip=1;location.hash=h};
BK.exit=()=>{const AP=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.App;if(AP&&AP.exitApp)AP.exitApp()};
const parentOf=h=>{
 const [p,a]=String(h).replace(/^#\//,'').split('/');
 if(!p||p==='dash')return null;
 if(['orders','billing','reports','settings','notif','admin','update'].includes(p))return '#/dash';
 if(p==='person')return '#/view/'+String(a).split('~')[0];
 if(p==='view'){const d=find(a);if(d&&d.type==='UO')OH.tab='UO';else if(d&&isOrd(d.type))OH.tab='OD';return d?(isOrd(d.type)?'#/orders':'#/billing'):'#/dash'}
 if(p==='edit')return find(a)?'#/view/'+a:'#/dash';
 if(p==='new'||p==='list'){if(a==='UO')OH.tab='UO';else if(a==='OD')OH.tab='OD';return isOrd(a)?'#/orders':'#/billing'}
 if(p==='drafts')return a==='ord'?'#/orders':'#/billing';
 if(p==='draft')return '#/orders';
 if(p==='set')return a?'#/settings':'#/dash';
 if(['workshop','tailors','garments','fabrics','assign'].includes(p)){OH.tab='WS';return '#/orders'}
 if(['clients','products','terms','expenses','money'].includes(p))return '#/billing';
 return '#/dash';
};
BK.back=()=>{
 const m=$('#modal');if(m&&m.classList.contains('on')){closeM();return}
 const g=$('#gate');if(g&&g.innerHTML.trim())return BK.exit();      /* sign-in screen */
 if(typeof EM!=='undefined'&&EM.on()){
  if(BK.stack.length>1){BK.stack.pop();BK.to(BK.stack[BK.stack.length-1]);return}
  if(routeOf()!=='dash'){BK.stack=['#/dash'];BK.to('#/dash');return}
 }else{
  if(curH()==='#/orders'&&OH.tab==='UO'&&(OH.cl!==null)){A.ohUp();return}
  const par=parentOf(curH());     /* fixed screen order: detail -> list -> Home -> exit (not the history) */
  if(par){BK.stack=[par];BK.to(par);return}
 }
 if(Date.now()-BK.last<2200)return BK.exit();
 BK.last=Date.now();toast('Press back again to exit');
};
{const AP=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.App;if(AP&&AP.addListener)AP.addListener('backButton',BK.back)}
try{if(typeof dedupeGar==='function'&&dedupeGar())save()}catch(e){}
try{if(dedupeMasters())save()}catch(e){}
render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

/* tap a number box: select what is there (0 / 1) so typing replaces it.
   Must be synchronous - a delayed select() ran after the first typed digit and swallowed it. */
const numBox=t=>t&&t.tagName==='INPUT'&&!t.disabled&&!t.readOnly&&(t.type==='number'||t.inputMode==='decimal')&&!(t.dataset&&t.dataset.mk!==undefined);
document.addEventListener('focusin',e=>{
 const t=e.target;if(!t||t.tagName!=='INPUT')return;
 if(t.id==='i_n'&&!t.value&&A.itemFind&&$('#i_res'))A.itemFind('');
 if(numBox(t)&&t.value!==''){try{t.select()}catch(x){}}
});
document.addEventListener('mouseup',e=>{if(numBox(e.target)&&e.target.value!=='')e.preventDefault()});
