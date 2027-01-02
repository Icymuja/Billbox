'use strict';
/* =====================================================================
   Billbook tailoring - garment catalogue, fabric stock, retail & uniform orders,
   measurements, workshop slips.
   Order lines (doc.mlines): {n person, gid, i garment, u unit, q qty, fm G|S|N fabric mode,
   fid shop fabric id, fl metres/piece, fd description, f label, r price/piece, g gst, m {field:value}, t notes, sz size}
   ===================================================================== */
const mf=()=>String(db.biz.mfields||MF).split(/[,\n]/).map(x=>x.trim()).filter(Boolean);
const pcs=d=>(d.mlines||[]).reduce((n,l)=>n+(+l.q||0),0);
/* pickers: one entry per name (admin's shared copy wins), in A-Z order */
const uniqBy=(a,k)=>{const s=new Set();return a.filter(x=>{const n=k(x);if(s.has(n))return false;s.add(n);return true})};
const gKey=g=>String(g.name||'').trim().toLowerCase().replace(/\s+/g,' ');
const fKey=f=>(String(f.name||'').trim()+'|'+String(f.color||'').trim()).toLowerCase().replace(/\s+/g,' ');
/* admin-shared items are editable: saving makes the owner's OWN copy (db.biz.hid hides the shared original on this account only) */
const hidIds=()=>new Set(db.biz.hid||[]);
const visA=a=>{const h=hidIds();return a.filter(x=>!h.has(x.id))};
const hideShared=id=>{db.biz.hid=[...new Set([...(db.biz.hid||[]),id])]};
const unhideShared=id=>{if(id)db.biz.hid=(db.biz.hid||[]).filter(x=>x!==id)};
const gList=()=>uniqBy(visA(db.garments).slice().sort((a,b)=>(!!b._cat-!!a._cat)),gKey).sort((a,b)=>a.name.localeCompare(b.name));
const fList=()=>uniqBy(visA(db.fabrics).slice().sort((a,b)=>(!!b._cat-!!a._cat)),fKey).sort((a,b)=>a.name.localeCompare(b.name)||String(a.color||'').localeCompare(String(b.color||'')));
/* merge garment types that share a name (older data / two phones); orders are re-pointed to the one kept */
const dedupeGar=()=>{
 const keep={},drop={};
 db.garments.slice().sort((a,b)=>(!!b._cat-!!a._cat)).forEach(g=>{const k=gKey(g);if(keep[k])drop[g.id]=keep[k].id;else keep[k]=g});
 if(!Object.keys(drop).length)return false;
 db.garments=db.garments.filter(g=>!drop[g.id]);
 db.docs.forEach(d=>(d.mlines||[]).forEach(l=>{if(l.gid&&drop[l.gid])l.gid=drop[l.gid]}));
 return true;
};
/* remove duplicate garments / fabrics (same name; fabric = name + colour). Shared admin copies win; lines are re-pointed. */
const dedupeMasters=()=>{
 let ch=0;
 const run=(arr,key,field)=>{
  const keep=new Map(),drop=new Map();
  visA(arr).slice().sort((a,b)=>(!!b._cat-!!a._cat)).forEach(x=>{const k=key(x);if(!k.replace('|',''))return;if(keep.has(k)){if(!x._cat)drop.set(x.id,keep.get(k).id)}else keep.set(k,x)});
  if(!drop.size)return arr;
  ch+=drop.size;
  db.docs.forEach(d=>(d.mlines||[]).forEach(l=>{if(drop.has(l[field]))l[field]=drop.get(l[field])}));
  return arr.filter(x=>!drop.has(x.id));
 };
 db.garments=run(db.garments,gKey,'gid');
 db.fabrics=run(db.fabrics,fKey,'fid');
 return ch;
};
const gOf=l=>db.garments.find(g=>g.id===l.gid)||db.garments.find(g=>g.name.toLowerCase()===String(l.i||'').toLowerCase())||null;
const fabLabel=L=>{
 if(L.fm==='S'){const f=db.fabrics.find(x=>x.id===L.fid);return f?f.name+(f.color?' - '+f.color:''):''}
 if(L.fm==='G')return 'Customer fabric'+(L.fd?' ('+L.fd+')':'');
 return L.fd||'';
};
/* lines -> billable items (same garment + fabric + price + gst) */
const aggr=ls=>{const m=new Map();ls.forEach(l=>{const n=l.i+(l.f?' - '+l.f:''),k=[n,l.r,l.g].join('|'),e=m.get(k);if(e)e.q+=l.q;else m.set(k,{n,h:'',u:'Nos',q:l.q,r:l.r,d:0,g:l.g})});return[...m.values()]};

/* ---------- Fabric stock: orders reserve metres on save, give them back on edit / void ---------- */
const useOf=ls=>{const u={};(ls||[]).forEach(l=>{if(l.fm==='S'&&l.fid&&l.fl)u[l.fid]=+((u[l.fid]||0)+l.fl*l.q).toFixed(3)});return u};
const stockAdj=(u,sign)=>{Object.entries(u||{}).forEach(([id,m])=>{const f=db.fabrics.find(x=>x.id===id);if(f)f.stock=+((+f.stock||0)+sign*m).toFixed(3)})};
const orderStock=(d,old)=>{
 const bad=[];
 Object.entries(useOf(d.mlines)).forEach(([id,m])=>{const f=db.fabrics.find(x=>x.id===id);if(!f)return;const have=(+f.stock||0)+((old&&old.fu&&old.fu[id])||0);if(have<m-1e-9)bad.push(`${f.name}: ${+have.toFixed(2)} m in stock, need ${m} m`)});
 return !bad.length||confirm('Not enough fabric stock:\n'+bad.join('\n')+'\nSave anyway?');
};
const stockSwap=(old,d)=>{if(old)stockAdj(old.fu,1);d.fu=useOf(d.mlines);stockAdj(d.fu,-1)};
/* walk-in retail customers can be kept for next time */
const saveWalkin=d=>{
 if(d.type!=='OD'||!d.keep||d.clientId||!d.cu||!d.cu.name)return;
 const ex=db.clients.find(c=>c.name.toLowerCase()===d.cu.name.toLowerCase()&&(c.phone||'')===(d.cu.phone||''));
 if(ex)d.clientId=ex.id;
 else{const c={id:uid(),name:d.cu.name,company:'',phone:d.cu.phone||'',gstin:'',email:'',state:'',addr:'',branches:[]};db.clients.push(c);d.clientId=c.id}
};

/* ---------- Order editor (retail walk-in / corporate uniform) ---------- */
const ordEditor=()=>{
 const t=ed.type,T=TYPES[t],corp=t==='UO',isNew=!find(ed.id),cu=ed.cu||{};
 const clients=db.clients.slice().sort((a,b)=>partyLabel(a).localeCompare(partyLabel(b))).map(c=>`<option value="${c.id}"${c.id===ed.clientId?' selected':''}>${esc(partyLabel(c))}</option>`).join('');
 const b=brSel();
 const cust=corp?`
  <label class="w2">Client *<select data-chg="pickClient"><option value="">Select client\u2026</option>${clients}</select></label>
  <div class="w2 bar" style="margin:0"><button class="b sm" data-act="clientNew">\u2795 New client</button>${CT.can()?'<button class="b sm" data-act="ctClient">\uD83D\uDCC7 Import from contacts</button>':''}</div>
  <div class="w2" id="cu"></div>${b?`<div class="w2">${b}</div>`:''}
  `:`
  <label class="w2">Saved customer (optional)<select data-chg="pickClient"><option value="">\u2014 New / walk-in \u2014</option>${clients}</select></label>
  ${CT.can()?'<div class="w2"><button class="b sm" data-act="ctOrder">\uD83D\uDCC7 Import from phone contacts</button></div>':''}
  <label class="w2">Customer name *<input data-cf="name" value="${esc(cu.name)}" autocomplete="off" placeholder="Enter customer name\u2026"></label>
  <label>Mobile<input type="tel" data-cf="phone" value="${esc(cu.phone)}" placeholder="optional"></label>
  ${b?`<div class="w2">${b}</div>`:''}`;
 app.innerHTML=`<h2>${isNew?'New':'Edit'} ${T.n}</h2>
 <div class="card"><div class="row"><small>${T.n} no. \u00B7 ${isNew?'given when you save':esc(ed.no)}</small></div><div class="g">${cust}</div></div>
 <div class="card"><div class="row"><h3>${corp?'People & garments':'Garments & measurements'}</h3><div class="bar" style="margin:0"><button class="b sm pri" data-act="lineNew">${corp?'+ Add person':'+ Add garment'}</button>${corp?'<button class="b sm" data-act="stdNew">+ Standard size</button>':''}</div></div>${corp&&typeof VO!=='undefined'&&VO.can()?'<div class="bar" style="margin:0 0 8px"><button class="b sm" data-act="voStart">\uD83C\uDFA4 Voice entry (testing)</button></div>':''}<div id="its"></div><div id="tot" class="tot"></div></div>
 ${notesCard()}
 ${!corp&&!ed.clientId?`<label class="chk"><input type="checkbox" data-f="keep"${ed.keep?' checked':''}> Save this customer for next time</label>`:''}
 <div class="card"><div class="g"><label>Order date<input type="date" data-f="date" value="${esc(ed.date)}"></label><label>Target delivery<input type="date" data-f="due" value="${esc(ed.due)}"></label>${paySum(ed)>0&&find(ed.id)?`<label class="w2">Received so far (\u20B9)<input value="${n2(paySum(ed))}" disabled><small>Add more from the order page: Receive money</small></label>`:`<label>Advance received (\u20B9)<input type="number" inputmode="decimal" data-f="adv" value="${ed.adv||''}"></label><label>Advance paid by<select data-f="advM">${sel(ed.advM||'Cash',MODES)}</select></label>`}</div></div>
 <div class="bar"><button class="b pri" data-act="saveDoc">Save order</button><button class="b" data-act="edCancel">Cancel</button></div>`;
 showCu();drawItems();
};
A.setPri=k=>{ed.pri=k;document.querySelectorAll('[data-act=setPri]').forEach(b=>b.classList.toggle('on',b.dataset.id===k))};
const lineRow=(l,i,corp)=>{const fi=fabInfo(l);return `<div class="it"><div class="ib" data-act="lineEdit" data-id="${i}"><b>${corp?esc(l.i):i+1+'. '+esc(l.i)}</b><small>${fi}${fi?' \u00B7 ':''}\u00D7${l.q}${l.tl?' \u00B7 \uD83D\uDC77 '+esc(tlName(l.tl)):''}</small><small>${esc(Object.entries(l.m||{}).filter(x=>x[1]).map(x=>x[0]+' '+x[1]+(l.lo&&l.lo[x[0]]?' loose':'')).join(' \u00B7 '))}</small></div><div class="r"><b>\u20B9${n2(l.q*l.r)}</b><button class="b sm del" data-act="lineDel" data-id="${i}">\u2715</button></div></div>`};
/* bulk order: one card per person, each person can hold several garments */
const pKey=n=>String(n||'').trim().toLowerCase().replace(/\s+/g,' ');
const lineCards=()=>pendCard()+lineCards0();
const lineCards0=()=>{
 const L=ed.mlines||[];
 if(ed.type!=='UO')return L.map((l,i)=>lineRow(l,i,false)).join('');
 const g=[],ix={},sd=[];
 L.forEach((l,i)=>{if(l.std){sd.push(i);return}const k=pKey(l.n);if(!(k in ix)){ix[k]=g.length;g.push({k,n:l.n||'(no name)',rows:[]})}g[ix[k]].rows.push(i)});
 return g.map((p,gi)=>{
  const pc=p.rows.reduce((s,i)=>s+(+L[i].q||0),0),amt=p.rows.reduce((s,i)=>s+L[i].q*L[i].r,0);
  return `<div class="card pg"><div class="row" style="margin:0"><b>${gi+1}. ${esc(p.n)}${(L[p.rows[0]]||{}).ph?' <small style="display:inline">\uD83D\uDCDE '+esc(L[p.rows[0]].ph)+'</small>':''}</b><small>${p.rows.length} garment${p.rows.length>1?'s':''} \u00B7 ${pc} pcs \u00B7 \u20B9${n2(amt)}</small></div>${p.rows.map(i=>lineRow(L[i],i,true)).join('')}<div class="bar" style="margin-top:6px"><button class="b sm" data-act="lineAddFor" data-id="${p.rows[0]}">+ Garment for ${esc(p.n)}</button></div></div>`;
 }).join('')+(sd.length?`<div class="card pg"><div class="row" style="margin:0"><b>Standard sizes</b><small>${sd.length} line${sd.length>1?'s':''} \u00B7 ${sd.reduce((n,i)=>n+(+L[i].q||0),0)} pcs</small></div>${sd.map(i=>lineRow(L[i],i,true)).join('')}</div>`:'');
};
A.lineAddFor=i=>{const l=ed.mlines[+i];if(l)lineModal(-1,{n:l.n,ph:l.ph},false)};

/* ---------- Garment / person line editor (modal) ---------- */
/* a person / garment typed but not saved is kept on the order (and in the draft) until you press Cancel or Discard */
const lmPend=()=>{
 if(!LM||!ed||!isOrd(ed.type))return null;
 const L=LM.L,has=Object.values(L.m||{}).some(v=>String(v).trim())||(String(L.n||'').trim()&&String(L.n||'').trim()!==LM.pn);
 return has?{i:LM.i,L:clone(L),custom:LM.custom,pn:LM.pn}:null;
};
const lmStash=()=>{const p=lmPend();if(p)ed.pend=p;LM=null};
const pendCard=()=>{
 const p=ed.pend;if(!p)return '';
 const n=Object.values(p.L.m||{}).filter(v=>String(v).trim()).length;
 return `<div class="card" style="border:2px solid var(--wa)"><b>\u26A0 Not saved yet: ${esc(p.L.n||p.L.i||'new line')}</b><small>${esc(p.L.i||'No garment chosen')} \u00B7 ${n} measurement${n===1?'':'s'} entered. It is not on the order until you save it.</small><div class="bar" style="margin-top:8px"><button class="b pri sm" data-act="pendOpen">Continue</button><button class="b sm del" data-act="pendDrop">Discard</button></div></div>`;
};
A.pendOpen=()=>{const p=ed.pend;if(!p)return;ed.pend=null;LM={i:p.i,L:p.L,pn:p.pn||'',custom:p.custom};lineDraw()};
A.pendDrop=()=>{if(confirm('Discard this unsaved entry?')){ed.pend=null;drawItems()}};
A.lineCancel=()=>{LM=null;if(ed)ed.pend=null;closeM();drawItems()};
let LM=null; /* {i: index or -1, L: draft line, custom: free-text garment} */
const newLine=pre=>Object.assign({n:'',gid:'',i:'',u:'in',q:1,fm:'N',fid:'',fl:0,fd:'',f:'',r:0,g:gDef(),m:{},lo:{},t:'',sz:'',ra:1,tl:'',eid:'',dept:'',des:'',ph:'',cut:0,sti:0},pre||{});
const lineModal=(i,pre,custom)=>{
 if(i>=0&&ed.mlines[i]&&ed.mlines[i].std)return stdModal(i);
 const L=i>=0?clone(ed.mlines[i]):newLine(pre);
 if(i>=0){if(!L.fm){L.fm='N';L.fd=L.fd||L.f||''}L.ra=0;L.m=L.m||{}}
 LM={i,L,pn:(pre&&pre.n)||(i>=0?L.n:''),custom:custom!==undefined?custom:(!!L.i&&!gOf(L))};
 lineDraw();
};
/* price per piece = stitching rate + shop fabric (metres x price) unless the price was typed by hand */
const lineAuto=()=>{
 const L=LM.L;if(!L.ra)return;
 const g=gOf(L),fab=L.fm==='S'?db.fabrics.find(f=>f.id===L.fid):null;
 if(!g&&!fab)return;
 L.r=+(((g?+g.rate||0:0)+(fab?(+L.fl||0)*(+fab.price||0):0)).toFixed(2));
 const e=$('#l_r');if(e)e.value=L.r||'';
};
const lineDraw=()=>{
 const L=LM.L,corp=ed.type==='UO',g=gOf(L),flds0=g?g.fields:mf().map(l=>({l,req:0})),flds=flds0.concat(Object.keys(L.m||{}).filter(k=>String((L.m||{})[k]||'').trim()&&!flds0.some(f=>f.l===k)).map(l=>({l,req:0}))),gst=ed.tax!=='N'&&ed.gm!=='O';
 const fab=db.fabrics.find(f=>f.id===L.fid),need=(+L.fl||0)*(+L.q||0);
 modal(`<h3>${LM.i>=0?'Edit':'Add'} ${corp?'person / garment':'garment'}</h3>
 ${corp?`<label style="margin-top:10px">Name *<input data-lm="n" value="${esc(L.n)}" autocomplete="off" placeholder="Person name"></label><label style="margin-top:8px">Mobile (optional)<input data-lm="ph" type="tel" inputmode="tel" value="${esc(L.ph)}" placeholder="for calling when ready"></label><div class="g mg3" style="margin-top:8px"><label>Emp ID<input data-lm="eid" value="${esc(L.eid)}"></label><label>Department<input data-lm="dept" value="${esc(L.dept)}"></label><label>Designation<input data-lm="des" value="${esc(L.des)}"></label></div>`:''}
 <div class="row" style="margin-top:12px"><h3>Garment</h3><div class="qty"><span class="mut">Qty</span><button class="b sm" data-act="qtyDec">\u2212</button><input id="l_q" data-lm="q" type="number" inputmode="decimal" value="${L.q}"><button class="b sm" data-act="qtyInc">+</button></div></div>
 <div class="chips">${gList().map(x=>`<button class="chip${x.id===L.gid?' on':''}" data-act="lineGarment" data-id="${x.id}">${esc(x.name)}</button>`).join('')}<button class="chip${LM.custom&&!g?' on':''}" data-act="lineGarment" data-id="">Other</button><button class="chip" style="border-style:dashed;color:var(--p)" data-act="lineNewGar">+ New garment type</button></div>
 ${!g&&LM.custom?`<label>Garment name *<input data-lm="i" value="${esc(L.i)}" placeholder="e.g. Safari suit"></label>`:''}
 ${!g&&!LM.custom?'<small>Choose a garment above</small>':''}
 <h3 style="margin:12px 0 6px">Fabric</h3>
 <div class="chips">${[['G','Fabric given'],['S','From our fabrics'],['N','Skip']].map(([k,t])=>`<button class="chip${L.fm===k?' on':''}" data-act="lineFm" data-id="${k}">${t}</button>`).join('')}</div>
 ${L.fm==='S'?`<div class="g"><label class="w2">Shop fabric<select data-chg="lineFab"><option value="">Select fabric\u2026</option><option value="__new">+ Create new fabric\u2026</option>${fList().map(f=>`<option value="${f.id}"${f.id===L.fid?' selected':''}>${esc(f.name)}${f.color?' - '+esc(f.color):''} (${+(+f.stock||0).toFixed(2)} m)</option>`).join('')}</select></label><label>Length per piece (m)<input data-lm="fl" type="number" inputmode="decimal" value="${L.fl||''}"></label>${fab?`<small style="align-self:end;${need>(+fab.stock||0)?'color:#b91c1c':''}">\u20B9${n2(fab.price)}/m \u00B7 ${+(+fab.stock||0).toFixed(2)} m in stock${need?' \u00B7 needs '+(+need.toFixed(2))+' m':''}</small>`:''}</div>${db.fabrics.length?'':'<small>No fabrics in stock yet \u2013 add them under Fabrics.</small>'}`
  :`<label>Fabric description / colour (optional)<input data-lm="fd" value="${esc(L.fd)}" placeholder="e.g. Navy blue linen"></label>`}
 <h3 style="margin:12px 0 6px">Measurements <span class="mut" style="text-transform:none">(${g?g.unit:'in'})</span></h3>
 <small class="mut">Fit by default. For a <b>loose</b> value, press <b>space</b> before typing it - it gets a line above.</small>
 ${g&&Object.keys(g.sizes||{}).length?`<div class="chips"><small style="align-self:center">Default sizes (fills the boxes - you can edit them)</small>${Object.keys(g.sizes).map(s=>`<button class="chip" data-act="linePreset" data-id="${esc(s)}">${esc(s)}</button>`).join('')}</div>`:''}
 <div class="g mg3">${flds.map(f=>`<label>${esc(f.l)}${f.req?' *':''}<input class="${(L.lo||{})[f.l]&&String((L.m||{})[f.l]||'').trim()?'lo':''}" data-mk="${esc(f.l)}" data-u="${g?g.unit:(L.u||'in')}" inputmode="decimal" enterkeyhint="next" placeholder="##.##" value="${esc(mkClean(String((L.m||{})[f.l]||''),(g?g.unit:(L.u||'in'))==='cm'?3:2))}" autocomplete="off"></label>`).join('')}</div>
 <label style="margin-top:10px">Special notes / styling (optional)<input data-lm="t" value="${esc(L.t)}" placeholder="Double cuff, pencil bottom\u2026"></label>
 ${db.tailors.length?`<label style="margin-top:10px">Assign to tailor<select data-lm="tl"><option value="">\u2014 Unassigned \u2014</option>${db.tailors.map(x=>`<option value="${x.id}"${x.id===L.tl?' selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`:''}
 <div class="g" style="margin-top:10px"><label>Price per piece (\u20B9)<input id="l_r" data-lm="r" type="number" inputmode="decimal" value="${L.r||''}"></label>${gst?`<label>GST %<select data-lm="g">${sel(L.g,GR)}</select></label>`:''}</div>
 <small>Price = stitching rate${g?' (\u20B9'+n2(g.rate)+')':''} + shop fabric cost. You can overwrite it.</small>
 <div class="bar" style="margin-top:12px"><button id="l_save" class="b pri" data-act="lineSave">Save</button>${LM.i<0?`<button class="b" data-act="lineNext">${corp?'Save &amp; next person':'Save &amp; add other garment'}</button>${corp?'<button class="b" data-act="lineSame">Save &amp; another garment (same person)</button>':''}`:''}<button class="b" data-act="lineCancel">Cancel</button></div>`);
};
const lineCommit=()=>{
 const L=LM.L,g=gOf(L),corp=ed.type==='UO';
 L.i=g?g.name:String(L.i||'').trim();L.n=String(L.n||'').trim();
 if(corp&&!L.n){toast('Enter the person name',1);return null}
 if(!L.i){toast('Choose a garment',1);return null}
 if(!(L.q>0)){toast('Qty must be above 0',1);return null}
 if(L.fm==='S'&&(!L.fid||!(L.fl>0))){toast('Choose the shop fabric and its length in metres',1);return null}
 {const cm=(g?g.unit:(L.u||'in'))==='cm';L.m=L.m||{};Object.keys(L.m).forEach(k=>{const v=mkClean(String(L.m[k]||''),cm?3:2);if(v)L.m[k]=v;else delete L.m[k]});L.lo=Object.fromEntries(Object.entries(L.lo||{}).filter(([k,v])=>v&&L.m[k]));L.sz=''}
 if(g){const miss=g.fields.find(f=>f.req&&!String((L.m||{})[f.l]||'').trim());if(miss){toast('Enter '+miss.l,1);return null}}
 const mxd=(g?g.unit:(L.u||'in'))==='cm'?3:2,bad=Object.entries(L.m||{}).find(([k,v])=>String(v).trim()&&!new RegExp('^\\d{1,'+mxd+'}(\\.\\d{1,2})?$').test(String(v).trim()));
 if(bad){toast(bad[0]+': up to '+mxd+' digits, decimals up to 2 places (e.g. 22.75)',1);return null}
 L.m=Object.fromEntries(Object.entries(L.m||{}).map(([k,v])=>[k,String(v).trim()]).filter(x=>x[1]));
 L.t=String(L.t||'').trim();['eid','dept','des'].forEach(k=>L[k]=String(L[k]||'').trim());L.ph=String(L.ph||'').replace(/[^\d+ ]/g,'').trim();L.fd=String(L.fd||'').trim();L.u=g?g.unit:(L.u||'in');L.f=fabLabel(L);
 delete L.ra;
 if(LM.i>=0)ed.mlines[LM.i]=L;else ed.mlines.push(L);
 ed.pend=null;
 return L;
};
A.lineNew=()=>lineModal(-1);
A.lineEdit=i=>lineModal(+i);
A.lineDel=i=>{ed.mlines.splice(+i,1);drawItems()};
A.lineGarment=id=>{
 const L=LM.L,g=db.garments.find(x=>x.id===id);
 if(g){LM.custom=false;L.gid=g.id;L.i=g.name;L.u=g.unit;const keep={};g.fields.forEach(f=>{if(L.m[f.l])keep[f.l]=L.m[f.l]});L.m=keep}
 else{LM.custom=true;L.gid='';L.i=''}
 L.sz='';lineAuto();lineDraw();
};
A.lineFm=k=>{const L=LM.L;L.fm=k;if(k!=='S'){L.fid='';L.fl=0}lineAuto();lineDraw()};
A.lineFab=v=>{if(v==='__new'){RET='f';return fabModal('')}LM.L.fid=v;lineAuto();lineDraw()};
let RET='';   /* set while a garment / fabric is created from inside the order pop-up, so we return to it */
A.lineNewGar=()=>{RET='g';garModal('')};
A.lineBack=()=>{RET='';if(LM)lineDraw();else closeM()};
const retLine=(kind,x)=>{
 RET='';if(!LM){closeM();render();return}
 const L=LM.L;
 if(kind==='g'){LM.custom=false;L.gid=x.id;L.i=x.name;L.u=x.unit;const keep={};x.fields.forEach(f=>{if((L.m||{})[f.l])keep[f.l]=L.m[f.l]});L.m=keep;L.sz=''}
 else{L.fm='S';L.fid=x.id}
 lineAuto();lineDraw();toast('Added');
};
A.linePreset=s=>{
 const L=LM.L,g=gOf(L);if(!g||!g.sizes||!g.sizes[s])return;
 if(Object.values(L.m||{}).some(v=>String(v).trim())&&!confirm('Replace the measurements you entered with the default '+s+' values?'))return;
 const cm=g.unit==='cm';   /* default values REPLACE what was there (never mixed) and are fully editable; the size name is not stored */
 L.m=Object.fromEntries(Object.entries(g.sizes[s]).map(([k,v])=>[k,mkClean(String(v),cm?3:2)]).filter(x=>x[1]));
 L.lo={};L.sz='';lineDraw();
};
A.qtyDec=()=>{const L=LM.L;L.q=Math.max(1,(+L.q||1)-1);$('#l_q').value=L.q};
A.qtyInc=()=>{const L=LM.L;L.q=(+L.q||0)+1;$('#l_q').value=L.q};
A.lineSave=()=>{if(lineCommit()){LM=null;closeM();drawItems()}};
A.lineSame=()=>{
 const L=lineCommit();if(!L)return;
 drawItems();lineModal(-1,{n:L.n,ph:L.ph},false);toast('Added - choose the next garment for '+L.n);
};
A.lineNext=()=>{
 const L=lineCommit();if(!L)return;
 drawItems();
 const corp=ed.type==='UO';
 lineModal(-1,corp?{gid:L.gid,i:L.i,u:L.u,fm:L.fm,fid:L.fid,fl:L.fl,fd:L.fd,r:L.r,g:L.g}:{},corp&&!L.gid);
 toast('Added');
};

/* ---------- Conversions ---------- */
A.toOrder=id=>modal(`<h3>Create order from quotation</h3><p class="mut">Choose the order type. You can then add names, fabric and measurements.</p><div class="bar"><button class="b pri" data-act="toOrderGo" data-id="${id}|OD">Retail order</button><button class="b pri" data-act="toOrderGo" data-id="${id}|UO">Uniform order</button><button class="b" data-act="close">Cancel</button></div>`);
A.toOrderGo=v=>{
 const [id,t]=v.split('|'),q=find(id);closeM();
 const ls=[];
 q.items.forEach(it=>{
  const nm=String(it.n).trim().toLowerCase(),r=Math.round(it.r*(100-it.d))/100;
  const g=db.garments.find(x=>x.name.toLowerCase()===nm)||db.garments.find(x=>nm.includes(x.name.toLowerCase().split(' ')[0]));
  const many=t==='UO'&&Number.isInteger(it.q)&&it.q<=100; /* uniform: one blank line per piece, ready for names */
  for(let x=0;x<(many?it.q:1);x++)ls.push({n:'',gid:g?g.id:'',i:g?g.name:it.n,u:g?g.unit:'in',q:many?1:it.q,fm:'N',fid:'',fl:0,fd:'',f:'',r,g:it.g,m:{},t:'',sz:''});
 });
 const n=Object.assign(blank(t),{clientId:q.clientId,cu:clone(q.cu),branch:q.branch||'',tpl:q.tpl,tax:q.tax,mlines:ls,notes:q.notes||'',terms:q.terms||'',ref:q.no,from:q.no,biz:snap()});
 n.items=aggr(ls);assignNo(n);db.docs.push(n);q.status='Accepted';q.ord=n.no;
 if(save()){toast(`Created ${n.no} - add names & measurements`);go('#/edit/'+n.id)}
};
/* ---------- Delivery: choose exactly which items go out, optionally take money at the same time ---------- */
const dlvRows=d=>isOrd(d.type)?(d.mlines||[]).map((l,i)=>({i,n:(d.type==='UO'&&l.n?l.n+' - ':'')+l.i+(l.f?' ('+l.f+')':''),q:+l.q||0,dv:+l.dv||0})):(d.items||[]).map((it,i)=>({i,n:it.n,q:+it.q||0,dv:+it.dv||0}));
const dlvInfo=d=>{const r=dlvRows(d),tot=r.reduce((s,x)=>s+x.q,0),done=r.reduce((s,x)=>s+Math.min(x.dv,x.q),0);return{rows:r,tot,done,rem:tot-done}};
A.toDN=id=>{
 const d=find(id),f=dlvInfo(d),T=TYPES[d.type],money=isOrd(d.type)||isInv(d.type);
 const bal=Math.max(total(d)-(isOrd(d.type)?+d.adv||0:+d.paid||0),0);
 modal(`<h3>Deliver items</h3><p class="mut">${esc(d.no)} \u00B7 ${f.done} of ${f.tot} delivered${T.money&&money?' \u00B7 Balance \u20B9'+n2(bal):''}</p>
 <small style="margin-bottom:8px">Tick what is going out now and set the quantity.</small>
 ${f.rows.map(r=>{const rem=r.q-Math.min(r.dv,r.q);return rem>0?`<div class="dr"><label class="chk" style="margin:0;flex:1"><input type="checkbox" id="dc${r.i}" checked><span><b>${esc(r.n)}</b><small>Ordered ${r.q}${r.dv?' \u00B7 already delivered '+r.dv:''}</small></span></label><input id="dq${r.i}" class="dqi" type="number" inputmode="decimal" value="${rem}"></div>`:`<div class="dr"><span>\u2705 ${esc(r.n)}<small>Delivered</small></span></div>`}).join('')}
 ${money?`<h3 style="margin-top:16px">Money received now (optional)</h3><div class="g" style="margin-top:8px"><label>Amount (\u20B9)<input id="dm_a" type="number" inputmode="decimal" placeholder="0"></label><label>Paid by<select id="dm_m">${sel('Cash',MODES)}</select></label></div>`:''}
 <div class="bar" style="margin-top:16px"><button class="b pri" data-act="dnGo" data-id="${id}">Create delivery note</button><button class="b" data-act="close">Cancel</button></div>`);
};
A.dnGo=id=>{
 const d=find(id),f=dlvInfo(d),pick=[];
 for(const r of f.rows){
  const c=$('#dc'+r.i);if(!c||!c.checked)continue;
  const q=+$('#dq'+r.i).value||0,rem=r.q-Math.min(r.dv,r.q);
  if(q<=0)continue;
  if(q>rem)return toast(`${r.n}: only ${rem} left to deliver`,1);
  pick.push({r,q});
 }
 if(!pick.length)return toast('Tick at least one item to deliver',1);
 const amt=$('#dm_a')?+$('#dm_a').value||0:0,od=isOrd(d.type);
 const items=pick.map(({r,q})=>{if(od)return{n:r.n,h:'',u:'Nos',q,r:0,d:0,g:0};const c=clone(d.items[r.i]);delete c.dv;c.q=q;return c});
 const n=Object.assign(blank('DN'),{clientId:d.clientId,cu:clone(d.cu),branch:d.branch||'',tpl:d.tpl,ref:d.no,from:d.no,items,tax:'N',biz:snap()});
 assignNo(n);db.docs.push(n);
 pick.forEach(({r,q})=>{const o=od?d.mlines[r.i]:d.items[r.i];o.dv=(+o.dv||0)+q});
 d.dn=(d.dn||[]).concat(n.no);
 if(od&&dlvInfo(d).rem<=0){d.stage='Delivered';if(d.status==='Open')d.status='Delivered'}
 if(amt>0){if(od){payInit(d);d.pays=d.pays||[];d.pays.push({id:uid(),date:today(),amt,mode:$('#dm_m').value,note:'At delivery'});paySet(d)}else if(isInv(d.type))mkRc(d,amt,$('#dm_m').value)}
 if(save()){closeM();toast(`${n.no} created`+(amt>0?` \u00B7 \u20B9${n2(amt)} received`:''));go('#/view/'+n.id)}
};

/* ---------- Garment types ---------- */
const fieldsText=g=>(g.fields||[]).map(f=>f.l+(f.req?' *':'')).join('\n');
const parseFields=t=>t.split('\n').map(x=>x.trim()).filter(Boolean).map(x=>({l:x.replace(/\s*\*$/,'').trim(),req:/\*$/.test(x)?1:0})).filter(f=>f.l);
const sizesText=g=>Object.entries(g.sizes||{}).map(([s,m])=>s+': '+Object.entries(m).map(([k,v])=>k+'='+v).join(', ')).join('\n');
const parseSizes=t=>{const o={};t.split('\n').forEach(line=>{const i=line.indexOf(':');if(i<1)return;const s=line.slice(0,i).trim(),m={};line.slice(i+1).split(',').forEach(p=>{const j=p.indexOf('=');if(j>0){const k=p.slice(0,j).trim(),v=p.slice(j+1).trim();if(k&&v)m[k]=v}});if(s&&Object.keys(m).length)o[s]=m});return o};
R.garments=()=>{
 app.innerHTML=`<div class="row"><h2>Garment types</h2><button class="b pri" data-act="garAdd">+ Add</button></div><p class="mut">Stitching rate, measurement fields and standard size charts used when taking orders.</p>`+
 (gList().map(g=>`<div class="li" data-act="garEdit" data-id="${g.id}"><div><b>${esc(g.name)}</b>${g._cat?' <span class="tg">Shared</span>':g.ovr?' <span class="tg">Your copy</span>':''} <span class="badge Open">${esc(g.cat)}</span><small>Stitching \u20B9${n2(g.rate)} / pc \u00B7 ${Object.keys(g.sizes||{}).length} sizes \u00B7 ${esc(g.unit)}</small><small>${esc(g.fields.map(f=>f.l+(f.req?'*':'')).join(', '))}</small></div></div>`).join('')||'<p class="mut">No garments yet</p>');
};
const garModal=id=>{
 const g=db.garments.find(x=>x.id===id)||{cat:'Top',rate:0,unit:'in',fields:[],sizes:{}};
 modal(`<h3>${id?'Edit':'New'} garment type</h3><div class="g" style="margin-top:10px">
 <label class="w2">Garment name *<input id="g_name" value="${esc(g.name)}" placeholder="e.g. Shirt, Safari suit"></label>
 <label>Category<select id="g_cat">${sel(g.cat,['Top','Bottom','Outerwear','Traditional','Specialty','Other'].map(x=>[x,x]))}</select></label>
 <label>Stitching rate (\u20B9 / pc)<input id="g_rate" type="number" inputmode="decimal" value="${g.rate||''}"></label>
 <label>Unit<select id="g_unit">${sel(g.unit,[['in','Inches'],['cm','Centimetres']])}</select></label>
 <label class="w2">Measurement fields (one per line, add * for mandatory)<textarea id="g_fields" rows="6">${esc(fieldsText(g))}</textarea></label>
 <label class="w2">Standard size chart (optional) \u2013 one size per line, like <i>M: Chest=40, Waist=34</i><textarea id="g_sizes" rows="4">${esc(sizesText(g))}</textarea></label></div>
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="garSave" data-id="${id||''}">Save</button><button class="b" data-act="${RET==='g'?'lineBack':'close'}">Cancel</button>${id&&!g._cat?`<button class="b del" data-act="garDel" data-id="${id}">Delete</button>`:''}</div>${g._cat?'<p class="mut">Shared by the admin. Saving makes your own copy; other users are not affected.</p>':''}`);
};
A.garAdd=()=>garModal('');
A.garEdit=id=>garModal(id);
A.garSave=id=>{
 const sh=id&&db.garments.find(x=>x.id===id&&x._cat),old=db.garments.find(x=>x.id===id)||{};
 const g={id:sh?'o'+uid():(id||uid()),name:gv('g_name'),cat:$('#g_cat').value,rate:+$('#g_rate').value||0,unit:$('#g_unit').value,fields:parseFields($('#g_fields').value),sizes:parseSizes($('#g_sizes').value)};
 if(sh)g.ovr=id;else if(old.ovr)g.ovr=old.ovr;
 if(!g.name)return toast('Garment name required',1);
 if(visA(db.garments).some(x=>x.id!==g.id&&x.id!==id&&gKey(x)===gKey(g)))return toast('A garment named "'+g.name+'" already exists',1);
 if(!g.fields.length)return toast('Add at least one measurement field',1);
 if(sh){db.garments.push(g);hideShared(id)}else if(id)db.garments[db.garments.findIndex(x=>x.id===id)]=g;else db.garments.push(g);
 if(save()){if(RET==='g'&&LM)return retLine('g',g);closeM();render()}
};
A.garDel=id=>{if(confirm('Delete this garment type? Existing orders keep their measurements.')){const x=db.garments.find(g=>g.id===id);if(x&&x.ovr)unhideShared(x.ovr);db.garments=db.garments.filter(g=>g.id!==id);if(save()){closeM();render()}}};

/* ---------- Fabric inventory ---------- */
R.fabrics=()=>{
 app.innerHTML=`<div class="row"><h2>Fabric inventory</h2><button class="b pri" data-act="fabAdd">+ Add</button></div><p class="mut">Roll stock in metres. Orders using shop fabric reduce the stock automatically.</p><input id="q" class="search" placeholder="Search name, code or colour"><div id="lst"></div>`;
 const fill=()=>{const q=$('#q').value.toLowerCase();$('#lst').innerHTML=fList().filter(f=>(f.name+f.code+(f.color||'')).toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name)).map(f=>`<div class="li" data-act="fabEdit" data-id="${f.id}"><div style="display:flex;gap:10px;align-items:center"><span class="sw" style="background:${esc(f.swatch||'#cccccc')}"></span><div><b>${esc(f.name)}</b>${f._cat?' <span class="tg">Shared</span>':''}<small>${esc(f.code)} \u00B7 ${esc(f.cat||'')}${f.color?' \u00B7 '+esc(f.color):''}</small><small>${esc(f.comp||'')}</small></div></div><div class="r"><b style="color:${(+f.stock||0)>0?'#15803d':'#b91c1c'}">${+(+f.stock||0).toFixed(2)} m</b><small>\u20B9${n2(f.price)}/m</small></div></div>`).join('')||'<p class="mut">No fabrics yet</p>'};
 $('#q').oninput=fill;fill();
};
const fabModal=id=>{
 const f=db.fabrics.find(x=>x.id===id)||{code:'FAB-'+String(db.fabrics.length+1).padStart(3,'0'),cat:'Suiting',swatch:'#1f2937'};
 modal(`<h3>${id?'Edit':'Add'} fabric</h3><div class="g" style="margin-top:10px">
 <label>Fabric code *<input id="f_code" value="${esc(f.code)}"></label><label>Category<input id="f_cat" value="${esc(f.cat)}" placeholder="Suiting, Shirting\u2026"></label>
 <label class="w2">Fabric name *<input id="f_name" value="${esc(f.name)}" placeholder="e.g. Egyptian cotton poplin"></label>
 <label>Colour name<input id="f_color" value="${esc(f.color)}" placeholder="Midnight navy"></label><label>Swatch colour<input id="f_sw" type="color" value="${esc(f.swatch||'#1f2937')}"></label>
 <label class="w2">Composition &amp; GSM<input id="f_comp" value="${esc(f.comp)}" placeholder="70% wool, 30% poly, 260 GSM"></label>
 <label>Stock (metres)<input id="f_stock" type="number" inputmode="decimal" value="${f.stock!=null?f.stock:''}"></label><label>Price per metre (\u20B9)<input id="f_price" type="number" inputmode="decimal" value="${f.price||''}"></label>
 <label class="w2">Notes / supplier<input id="f_notes" value="${esc(f.notes)}"></label></div>
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="fabSave" data-id="${id||''}">Save</button><button class="b" data-act="${RET==='f'?'lineBack':'close'}">Cancel</button>${id&&!f._cat?`<button class="b del" data-act="fabDel" data-id="${id}">Delete</button>`:''}</div>`);
};
A.fabAdd=()=>fabModal('');
A.fabEdit=id=>fabModal(id);
const stockModal=f=>modal(`<h3>${esc(f.name)}</h3><p class="mut">Shared by admin. You can only set your own stock.</p><label>Stock (metres)<input id="f_stock" type="number" inputmode="decimal" value="${f.stock!=null?f.stock:''}"></label><div class="bar" style="margin-top:12px"><button class="b pri" data-act="fabStock" data-id="${f.id}">Save</button><button class="b" data-act="close">Cancel</button></div>`);
A.fabStock=id=>{const f=db.fabrics.find(x=>x.id===id);if(f){f.stock=+$('#f_stock').value||0;if(save()){closeM();render()}}};
A.fabSave=id=>{
 const sh=id&&db.fabrics.find(x=>x.id===id&&x._cat),oldF=db.fabrics.find(x=>x.id===id)||{};
 const f={id:sh?'o'+uid():(id||uid()),code:gv('f_code'),cat:gv('f_cat'),name:gv('f_name'),color:gv('f_color'),swatch:$('#f_sw').value,comp:gv('f_comp'),stock:+$('#f_stock').value||0,price:+$('#f_price').value||0,notes:gv('f_notes')};
 if(!f.name||!f.code)return toast('Fabric code and name required',1);
 if(sh)f.ovr=id;else if(oldF.ovr)f.ovr=oldF.ovr;
 if(visA(db.fabrics).some(x=>x.id!==f.id&&x.id!==id&&x.code.toLowerCase()===f.code.toLowerCase()))return toast('That fabric code already exists',1);
 if(visA(db.fabrics).some(x=>x.id!==f.id&&x.id!==id&&fKey(x)===fKey(f)))return toast('This fabric (name and colour) already exists',1);
 if(sh){db.fabrics.push(f);hideShared(id)}else if(id)db.fabrics[db.fabrics.findIndex(x=>x.id===id)]=f;else db.fabrics.push(f);
 if(save()){if(RET==='f'&&LM)return retLine('f',f);closeM();render()}
};
A.fabDel=id=>{if(confirm('Delete this fabric? Existing orders keep their fabric name.')){const x=db.fabrics.find(f=>f.id===id);if(x&&x.ovr)unhideShared(x.ovr);db.fabrics=db.fabrics.filter(f=>f.id!==id);if(save()){closeM();render()}}};

/* ---------- Tailors ---------- */
const tlName=id=>{const t=db.tailors.find(x=>x.id===id);return t?t.name:''};
const pending=id=>db.docs.filter(d=>isOrd(d.type)&&d.status==='Open').reduce((n,d)=>n+(d.mlines||[]).filter(l=>l.tl===id&&!l.sti&&(+l.dv||0)<l.q).reduce((s,l)=>s+(+l.q||0),0),0);
R.tailors=()=>{
 app.innerHTML=`<div class="row"><h2>Tailors</h2><button class="b pri" data-act="tlAdd">+ Add</button></div><p class="mut">Assign garments to tailors in an order line or in Workshop, then send each tailor only their own slip.</p>`+
 (db.tailors.map(t=>`<div class="li" data-act="tlEdit" data-id="${t.id}"><div><b>${esc(t.name)}</b><small>${esc(t.phone||'')}</small></div><div class="r"><b>${pending(t.id)}</b><small>pcs pending</small></div></div>`).join('')||'<p class="mut">No tailors yet</p>');
};
const tlModal=id=>{
 const t=db.tailors.find(x=>x.id===id)||{};
 modal(`<h3>${id?'Edit':'New'} tailor</h3><div class="g" style="margin-top:10px"><label class="w2">Name *<input id="t_n" value="${esc(t.name)}"></label><label class="w2">Phone<input id="t_p" type="tel" value="${esc(t.phone)}"></label></div>
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="tlSave" data-id="${id||''}">Save</button><button class="b" data-act="close">Cancel</button>${id?`<button class="b del" data-act="tlDel" data-id="${id}">Delete</button>`:''}</div>`);
};
A.tlAdd=()=>tlModal('');
A.tlEdit=id=>tlModal(id);
A.tlSave=id=>{
 const t={id:id||uid(),name:gv('t_n'),phone:gv('t_p')};
 if(!t.name)return toast('Name required',1);
 if(id)db.tailors[db.tailors.findIndex(x=>x.id===id)]=t;else db.tailors.push(t);
 if(save()){closeM();render()}
};
A.tlDel=id=>{
 if(!confirm('Delete this tailor? Their pieces become unassigned.'))return;
 db.tailors=db.tailors.filter(t=>t.id!==id);
 db.docs.forEach(d=>(d.mlines||[]).forEach(l=>{if(l.tl===id)l.tl=''}));
 if(save()){closeM();render()}
};

/* ---------- Workflow ---------- */
/* stage only moves forward on its own: first cut -> Cutting, first stitched -> In Stitching, all stitched -> Completed/Ready */
const autoStage=d=>{
 const S=STAGES[d.type],ls=d.mlines||[],up=s=>{if(S.indexOf(d.stage)<S.indexOf(s))d.stage=s};
 if(!ls.length)return;
 if(ls.every(l=>l.sti))up('Packing');
 else if(ls.some(l=>l.sti))up('In Stitching');
 else if(ls.some(l=>l.cut))up('Cutting');
};
A.setStage=(v,el)=>{
 const d=find(el.dataset.id);if(!d)return;
 d.stage=v;
 if(v==='Delivered'&&d.status==='Open')d.status='Delivered';
 else if(v!=='Delivered'&&d.status==='Delivered'&&!(d.dn||[]).length)d.status='Open';
 if(save()){if($('#ws_list'))wsDraw();else render()}
};

/* ---------- Workshop board: filter, select, assign, track, export ---------- */
const WS={q:'',basis:'date',from:'',to:'',g:'ALL',tl:'ALL',st:'ALL',show:'open',sel:{}};
const wsMatch=()=>{
 const q=WS.q.trim().toLowerCase();
 return db.docs.filter(d=>isOrd(d.type)&&d.status!=='Void'&&(WS.show==='all'||d.status==='Open')).filter(d=>{
  if(WS.st!=='ALL'&&d.stage!==WS.st)return false;
  const dt=WS.basis==='due'?d.due:d.date;
  if((WS.from||WS.to)&&!dt)return false;
  if(WS.from&&dt<WS.from)return false;
  if(WS.to&&dt>WS.to)return false;
  if(q&&!(d.no+' '+(d.cu.company||'')+' '+(d.cu.name||'')+' '+(d.cu.phone||'')+' '+(d.branch||'')).toLowerCase().includes(q))return false;
  return true;
 }).map(d=>({d,ix:(d.mlines||[]).map((l,i)=>i).filter(i=>{const l=d.mlines[i];return!(WS.show==='open'&&(+l.dv||0)>=l.q)&&(WS.g==='ALL'||l.i===WS.g)&&(WS.tl==='ALL'||(WS.tl==='NONE'?!l.tl:l.tl===WS.tl))})}))
 .filter(x=>x.ix.length)
 .sort((a,b)=>'EUN'.indexOf(a.d.pri||'N')-'EUN'.indexOf(b.d.pri||'N')||(a.d.due||'9').localeCompare(b.d.due||'9')||a.d.no.localeCompare(b.d.no));
};
const wsPick=()=>{const m=wsMatch(),s=m.filter(x=>WS.sel[x.d.id]);return s.length?s:m};
const wsTag=()=>[WS.g!=='ALL'?WS.g:'',WS.tl==='NONE'?'Unassigned':WS.tl!=='ALL'?'Tailor: '+tlName(WS.tl):''].filter(Boolean).join(' \u00B7 ');
/* a copy of the order holding only the chosen lines (original numbering kept) */
const slipSub=(d,ix,tag)=>{const c=clone(d);c.mlines=ix.map(i=>Object.assign({},d.mlines[i],{_n:i+1}));c.items=aggr(c.mlines);c._tag=tag||'';return c};
const wsGarments=()=>[...new Set([...db.garments.map(g=>g.name),...db.docs.filter(d=>isOrd(d.type)).flatMap(d=>(d.mlines||[]).map(l=>l.i))])].filter(Boolean).sort();
const wsDraw=()=>{
 const m=wsMatch(),pc=m.reduce((s,x)=>s+x.ix.reduce((n,i)=>n+(+x.d.mlines[i].q||0),0),0),ns=m.filter(x=>WS.sel[x.d.id]).length,td=today();
 $('#ws_sum').textContent=`${m.length} order${m.length===1?"":"s"} \u00B7 ${pc} pcs`+(ns?` \u00B7 ${ns} selected`:'');
 const tl='<option value="">Unassigned</option>';
 $('#ws_list').innerHTML=m.map(({d,ix})=>`<div class="card ws"><div class="row"><label class="chk" style="margin:0"><input type="checkbox" data-chg="wsSel" data-id="${d.id}"${WS.sel[d.id]?' checked':''}><b>${esc(d.no)}</b></label>${d.pri&&d.pri!=='N'?`<span class="badge pri${d.pri}">${PRI[d.pri]}</span>`:''}<select data-chg="setStage" data-id="${d.id}" style="max-width:150px">${sel(d.stage,STAGES[d.type].map(x=>[x,x]))}</select></div>
  <div data-act="view" data-id="${d.id}"><div>${esc(d.cu.company||d.cu.name)}${d.branch?' \u00B7 '+esc(d.branch):''}</div><small style="${d.due&&d.due<td&&d.status==='Open'?'color:#b91c1c':''}">${fd(d.date)}${d.due?' \u00B7 due '+fd(d.due):''}${d.trial?' \u00B7 trial '+fd(d.trial):''}</small></div>
  ${ix.map(i=>{const l=d.mlines[i];return `<div class="pc"><div class="pn"><b>${esc(d.type==='UO'?(l.n||l.i):l.i)}</b><small>${d.type==='UO'?esc(l.i)+' \u00B7 ':''}${esc(l.f||'')} \u00D7${l.q}</small></div><select data-chg="pcTl" data-id="${d.id}|${i}">${tl}${db.tailors.map(t=>`<option value="${t.id}"${t.id===l.tl?' selected':''}>${esc(t.name)}</option>`).join('')}</select><label class="tg"><input type="checkbox" data-chg="pcSet" data-id="${d.id}|${i}|cut"${l.cut?' checked':''}>Cut</label><label class="tg"><input type="checkbox" data-chg="pcSet" data-id="${d.id}|${i}|sti"${l.sti?' checked':''}>Stitched</label></div>`}).join('')}</div>`).join('')||'<p class="mut">No orders match these filters</p>';
};
R.workshop=()=>{
 const sts=[...new Set([...STAGES.OD,...STAGES.UO])];
 app.innerHTML=`<h2>Workshop</h2>
 <div class="card"><div class="g">
  <label class="w2">Search order / customer / mobile<input id="ws_q" value="${esc(WS.q)}" autocomplete="off"></label>
  <label>Date by<select data-chg="wsSet" data-k="basis">${sel(WS.basis,[['date','Order date'],['due','Delivery date']])}</select></label>
  <label>Show<select data-chg="wsSet" data-k="show">${sel(WS.show,[['open','Open orders'],['all','All orders']])}</select></label>
  <label>From<input type="date" data-chg="wsSet" data-k="from" value="${esc(WS.from)}"></label><label>To<input type="date" data-chg="wsSet" data-k="to" value="${esc(WS.to)}"></label>
  <label>Garment<select data-chg="wsSet" data-k="g">${sel(WS.g,[['ALL','All garments'],...wsGarments().map(x=>[x,x])])}</select></label>
  <label>Tailor<select data-chg="wsSet" data-k="tl">${sel(WS.tl,[['ALL','All tailors'],['NONE','Unassigned'],...db.tailors.map(t=>[t.id,t.name])])}</select></label>
  <label class="w2">Stage<select data-chg="wsSet" data-k="st">${sel(WS.st,[['ALL','All stages'],...sts.map(x=>[x,x])])}</select></label>
 </div><div class="bar" style="margin-top:8px"><button class="b" data-act="wsAll">Select all shown</button><button class="b" data-act="wsNone">Clear selection</button><button class="b" data-act="wsClear">Reset filters</button></div></div>
 <div class="row"><small id="ws_sum" style="display:inline"></small></div>
 <p class="mut">Exports use the ticked orders, or everything shown if none are ticked. Garment and tailor filters also trim the slips.</p>
 <div class="bar"><small style="display:inline;align-self:center">Slips</small><button class="b pri" data-act="wsSlips" data-id="1">Share</button><button class="b" data-act="wsSlips" data-id="0">Download</button></div>
 <div class="bar"><small style="display:inline;align-self:center">Tailor-wise</small><button class="b pri" data-act="wsTailor" data-id="1">Share</button><button class="b" data-act="wsTailor" data-id="0">Download</button></div>
 <div class="bar"><small style="display:inline;align-self:center">Cutting sheet</small><button class="b pri" data-act="wsCut" data-id="1">Share</button><button class="b" data-act="wsCut" data-id="0">Download</button></div>
 <div id="ws_list"></div>`;
 $('#ws_q').oninput=e=>{WS.q=e.target.value;wsDraw()};
 wsDraw();
};
A.wsSet=(v,el)=>{WS[el.dataset.k]=v;if(el.dataset.k==='from'&&WS.to&&WS.to<v)WS.to=v;wsDraw()};
A.wsSel=(v,el)=>{WS.sel[el.dataset.id]=el.checked;wsDraw()};
A.wsAll=()=>{wsMatch().forEach(x=>WS.sel[x.d.id]=true);wsDraw()};
A.wsNone=()=>{WS.sel={};wsDraw()};
A.wsClear=()=>{Object.assign(WS,{q:'',basis:'date',from:'',to:'',g:'ALL',tl:'ALL',st:'ALL',show:'open',sel:{}});R.workshop()};
A.pcTl=(v,el)=>{const [id,i]=el.dataset.id.split('|'),d=find(id);if(!d)return;d.mlines[+i].tl=v;if(save())wsDraw()};
A.pcSet=(v,el)=>{
 const [id,i,k]=el.dataset.id.split('|'),d=find(id);if(!d)return;
 const l=d.mlines[+i];l[k]=el.checked?1:0;
 if(k==='sti'&&el.checked)l.cut=1;
 autoStage(d);
 if(save())wsDraw();
};
const wsNeed=()=>{const p=wsPick();if(!p.length)toast('No orders to export',1);return p.length?p:null};
A.wsSlips=v=>{const p=wsNeed();if(p)return bundlePdf(p.map(x=>slipSub(x.d,x.ix,wsTag())),slipHtml,'Workshop-Slips-'+today()+'.pdf',v==='1')};
A.wsTailor=v=>{
 const p=wsNeed();if(!p)return;
 const L=[];
 p.forEach(({d,ix})=>{const by={};ix.forEach(i=>{const k=d.mlines[i].tl||'';(by[k]=by[k]||[]).push(i)});Object.entries(by).forEach(([k,a])=>L.push(slipSub(d,a,k?'Tailor: '+tlName(k):'Unassigned')))});
 L.sort((a,b)=>a._tag.localeCompare(b._tag)||a.no.localeCompare(b.no));
 return bundlePdf(L,slipHtml,'Tailor-Slips-'+today()+'.pdf',v==='1');
};
/* cutting sheet: every piece grouped by garment, with fabric needed, for the cutter */
const cutHtml=rows=>{
 const B=db.biz,G={};
 rows.forEach(r=>{(G[r.l.i]=G[r.l.i]||[]).push(r)});
 const hd=`<div class="hd pb">${logoHd(B)}<div class="bz"><div class="bn">${esc(B.name)}</div></div><div class="ttl" style="width:150px">CUTTING SHEET<br><small>${fd(today())}</small></div></div>`;
 const body=Object.keys(G).sort().map(n=>{
  const a=G[n],q=a.reduce((s,r)=>s+(+r.l.q||0),0),m=a.reduce((s,r)=>s+(r.l.fm==='S'?(+r.l.fl||0)*r.l.q:0),0);
  const rs=a.map((r,i)=>{
   const l=r.l,g=gOf(l),f0=g?g.fields.map(f=>f.l):mf(),mm=l.m||{},keys=[...f0.filter(f=>mm[f]),...Object.keys(mm).filter(f=>!f0.includes(f)&&mm[f])];
   return `<tr class="pb"><td>${i+1}</td><td><b>${esc(r.d.no)}</b>${r.d.pri&&r.d.pri!=='N'?` <b class="vd">${PRI[r.d.pri]}</b>`:''}<br><small>${esc(l.n||r.d.cu.company||r.d.cu.name)}</small></td><td class="r">${l.q}</td><td>${fabInfo(l)}</td><td>${keys.map(k=>esc(k)+' <b>'+esc(mm[k])+'</b>').join(' \u00B7 ')}${l.t?`<br><i>\u270E ${esc(l.t)}</i>`:''}</td><td>${esc(tlName(l.tl))}</td></tr>`;
  }).join('');
  return `<h4 class="sh pb">${esc(n.toUpperCase())} \u2013 ${q} pcs${m?` \u00B7 fabric from shop ${+m.toFixed(2)} m`:''}</h4><table class="dtb"><thead><tr class="pb"><th>#</th><th>ORDER / NAME</th><th class="r">QTY</th><th>FABRIC</th><th>MEASUREMENTS</th><th>TAILOR</th></tr></thead><tbody>${rs}</tbody></table>`;
 }).join('');
 return `<div class="doc cut" style="--ac:${esc(B.accent||'#4f46e5')}">${hd}${body}<div class="nt pb">${rows.length} line${rows.length===1?'':'s'} \u00B7 ${rows.reduce((s,r)=>s+(+r.l.q||0),0)} pcs${wsTag()?' \u00B7 '+esc(wsTag()):''}<br>Master Cutter Sign: ____________________</div></div>`;
};
A.wsCut=v=>{
 const p=wsNeed();if(!p)return;
 const rows=[];p.forEach(({d,ix})=>ix.forEach(i=>rows.push({d,l:d.mlines[i]})));
 return bundlePdf([rows],cutHtml,'Cutting-Sheet-'+today()+'.pdf',v==='1');
};

/* ---------- Bulk order: standard-size line = garment type + size + total pieces (no measurements) ---------- */
let STD=null;
const stdRead=()=>{if(!STD)return;const z=$('#s_sz'),q=$('#s_q');if(z)STD.sz=z.value;if(q)STD.q=q.value};
const stdModal=i=>{
 if(i!==undefined&&i>=0){const l=ed.mlines[i];STD={i,gid:l.gid,sz:l.sz||'',q:l.q,r:l.r}}
 else if(!STD||STD.i!==-1)STD={i:-1,gid:'',sz:'',q:''};
 const g=db.garments.find(x=>x.id===STD.gid),sz=g&&g.sizes?Object.keys(g.sizes):[];
 modal(`<h3>${STD.i>=0?'Edit':'Add'} standard size</h3>
 <div class="chips">${gList().map(x=>`<button class="chip${x.id===STD.gid?' on':''}" data-act="stdGar" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div>
 ${sz.length?`<div class="chips"><small style="align-self:center">Size</small>${sz.map(s=>`<button class="chip${STD.sz===s?' on':''}" data-act="stdSz" data-id="${esc(s)}">${esc(s)}</button>`).join('')}</div>`:''}
 <div class="g"><label>Size<input id="s_sz" value="${esc(STD.sz)}" placeholder="e.g. 40 or L" autocomplete="off"></label><label>Total pieces<input id="s_q" type="number" inputmode="numeric" value="${esc(STD.q)}" placeholder="0"></label></div>
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="stdSave">Save</button>${STD.i<0?'<button class="b" data-act="stdNext">Save &amp; add another</button>':''}<button class="b" data-act="stdCancel">Cancel</button></div>`);
};
A.stdNew=()=>{STD=null;stdModal(-1)};
A.stdGar=id=>{stdRead();STD.gid=id;const g=db.garments.find(x=>x.id===id);if(g&&g.sizes&&!g.sizes[STD.sz])STD.sz='';stdModal(STD.i)};
A.stdSz=s=>{stdRead();STD.sz=s;stdModal(STD.i)};
A.stdCancel=()=>{STD=null;closeM()};
const stdCommit=()=>{
 stdRead();const g=db.garments.find(x=>x.id===STD.gid),sz=String(STD.sz||'').trim(),q=+STD.q;
 if(!g){toast('Choose a garment',1);return null}
 if(!sz){toast('Enter the size',1);return null}
 if(!(q>0)){toast('Enter total pieces',1);return null}
 const old=STD.i>=0?ed.mlines[STD.i]:null;
 const L=Object.assign(newLine({n:'',gid:g.id,i:g.name,u:g.unit,q,sz,std:1,f:'Size '+sz,r:old?old.r:+g.rate||0}),old?{dv:old.dv,tl:old.tl,g:old.g}:{});
 if(old)ed.mlines[STD.i]=L;else ed.mlines.push(L);
 return L;
};
A.stdSave=()=>{if(stdCommit()){STD=null;closeM();drawItems()}};
A.stdNext=()=>{const L=stdCommit();if(!L)return;const g=L.gid;drawItems();STD={i:-1,gid:g,sz:'',q:''};stdModal(-1);toast('Added')};
