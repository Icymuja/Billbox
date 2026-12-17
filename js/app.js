'use strict';
/* =====================================================================
   Billbook boot - event wiring, navigation, router, service worker.
   ===================================================================== */
A.close=closeM;
A.nav=id=>go('#/'+id);
A.list=t=>go('#/list/'+t);
A.new=t=>go('#/new/'+t);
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
 if(ds.lm&&LM){                                  /* line modal field */
  const k=ds.lm,v=t.value;
  LM.L[k]=/^(q|fl|r|g)$/.test(k)?(+v||0):v;
  if(k==='r')LM.L.ra=0;
  if(k==='fl'||k==='q')lineAuto();
  return;
 }
 if(ds.mk!==undefined&&LM){LM.L.m[ds.mk]=t.value;return}
 if(ds.cf!==undefined&&ed){ed.cu=ed.cu||{};ed.cu[ds.cf]=t.value;return}
 const f=ds.f;if(!f||!ed)return;
 const v=t.value;
 ed[f]=t.type==='checkbox'?t.checked:(f==='ship'||f==='ro'||f==='amt')?(+v||0):v;
 if(f==='tax'||f==='ship'||f==='ro')drawItems();
});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.f&&t.type==='checkbox'&&ed)ed[t.dataset.f]=t.checked});
window.addEventListener('resize',fit);

/* bottom navigation; deeper pages highlight the tab they belong to */
const NAV=[['dash','Home','\uD83C\uDFE0'],['clients','Customers','\uD83D\uDC65'],['products','Products','\uD83D\uDCE6'],['reports','Reports','\uD83D\uDCCA'],['settings','Settings','\u2699\uFE0F']];
$('#nav').innerHTML=NAV.map(n=>`<a href="#/${n[0]}" data-t="${n[0]}"><span>${n[2]}</span>${n[1]}</a>`).join('');

function render(){
 closeM();LM=null;
 const [p0,a]=location.hash.slice(2).split('/'),p=R[p0]?p0:'dash';
 const tab=['clients','products','reports','settings'].includes(p)?p:'dash';
 document.querySelectorAll('#nav a').forEach(x=>x.classList.toggle('on',x.dataset.t===tab));
 R[p](a);scrollTo(0,0);
}
window.addEventListener('hashchange',render);
render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
