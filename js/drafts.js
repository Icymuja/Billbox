'use strict';
/* =====================================================================
   Drafts: leaving a new order / bulk order / bill (not a non-GST bill) before saving
   keeps what was typed as a draft on this phone. Resume or discard from Orders or Billing.
   Drafts are local to the phone and take no bill number until they are saved.
   ===================================================================== */
const DR={nw:0,h:location.hash||'#/dash'};
DR.key=()=>'invapp_drafts:'+((typeof CL!=='undefined'&&CL.mail&&CL.mail())||'');
DR.all=()=>{try{return JSON.parse(localStorage.getItem(DR.key())||'[]')}catch(e){return[]}};
DR.put=l=>{try{localStorage.setItem(DR.key(),JSON.stringify(l))}catch(e){}};
DR.get=id=>DR.all().find(x=>x.id===id);
DR.drop=id=>DR.put(DR.all().filter(x=>x.id!==id));
DR.list=g=>DR.all().filter(x=>!g||g==='all'||(g==='ord'?isOrd(x.type):!isOrd(x.type))).sort((a,b)=>b.at-a.at);
DR.dirty=e=>!!(e&&(e.pend||e.clientId||(e.cu&&(e.cu.name||e.cu.company))||(e.items&&e.items.length)||(e.mlines&&e.mlines.length)||+e.amt>0));
DR.keep=e=>{
 const l=DR.all().filter(x=>x.id!==e.id);
 l.push({id:e.id,type:e.type,at:Date.now(),who:(e.cu&&(e.cu.company||e.cu.name))||'',n:(e.mlines&&e.mlines.length)||(e.items&&e.items.length)||0,ed:clone(e)});
 DR.put(l.slice(-30));
};
/* called on every page change: was the page we just left an unfinished new document? */
DR.leave=()=>{
 const h=location.hash,p=DR.h;DR.h=h;
 if(h===p)return;
 if(/^#\/(new|draft)\b/.test(p)&&ed&&DR.nw&&!find(ed.id)){
  if(typeof lmStash==='function')lmStash();
  if(ed.type!=='NB'&&DR.dirty(ed)){DR.keep(ed);toast('Saved as draft')}
  else if(ed.type==='NB'||!DR.dirty(ed))DR.drop(ed.id);
  ed=null;DR.nw=0;
 }
};
{
 const rn=R.new,re=R.edit;
 R.new=t=>{DR.nw=1;rn(t)};
 R.edit=id=>{DR.nw=0;re(id)};
 R.draft=id=>{const x=DR.get(id);if(!x||!TYPES[x.ed.type])return go('#/drafts');ed=clone(x.ed);DR.nw=1;editor();if(ed.pend&&typeof A.pendOpen==='function')A.pendOpen()};
}
R.drafts=g=>{
 const L=DR.list(g);
 app.innerHTML=`<div class="row"><h2>Drafts</h2></div><p class="mut">Unfinished orders and bills. They stay on this phone and get their number when you save them.</p>
 ${L.map(x=>`<div class="card"><div class="row" style="margin:0"><b>${esc(TYPES[x.type].n)}</b><small>${new Date(x.at).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</small></div>
  <small>${esc(x.who||'No customer yet')}${x.n?' \u00B7 '+x.n+(isOrd(x.type)?' garment line(s)':' item(s)'):''}</small>
  <div class="bar" style="margin-top:8px"><button class="b pri sm" data-act="drOpen" data-id="${x.id}">Continue</button><button class="b sm del" data-act="drDel" data-id="${x.id}">Discard</button></div></div>`).join('')||'<div class="empty"><span>\uD83D\uDCDD</span><b>No drafts</b><small>If you leave a new order or bill without saving, it waits here.</small></div>'}`;
};
A.drOpen=id=>go('#/draft/'+id);
A.drDel=id=>{if(confirm('Discard this draft?')){DR.drop(id);render()}};

/* every change on an unsaved new order / bill is kept straight away, so closing the app or the phone dying loses nothing */
DR.auto=()=>{
 if(!ed||!DR.nw||ed.type==='NB'||find(ed.id)||!/^#\/(new|draft)\b/.test(location.hash))return;
 const e=clone(ed),p=typeof lmPend==='function'?lmPend():null;if(p)e.pend=p;
 if(DR.dirty(e))DR.keep(e);
};
{let t=null;const q=()=>{clearTimeout(t);t=setTimeout(DR.auto,600)};
 document.addEventListener('input',q);document.addEventListener('click',q);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)DR.auto()});
 window.addEventListener('pagehide',DR.auto);
}
A.edCancel=()=>{
 const isNew=ed&&!find(ed.id);
 if(isNew&&DR.dirty(ed)&&!confirm('Discard what you entered? It will not be kept as a draft.'))return;
 const t=ed.type,id=ed.id;
 if(isNew){DR.drop(id);DR.nw=0}
 ed=null;LM=null;closeM();
 go(!isNew?'#/view/'+id:isOrd(t)?'#/orders':'#/list/'+(t==='NB'?'INV':t));
};
