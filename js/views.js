'use strict';
/* =====================================================================
   Billbook views - UI helpers, home, lists, document editor, document view,
   customers / products / terms, settings, document actions.
   ===================================================================== */
const modal=h=>{const m=$('#modal'),old=$('.mb',m),st=old?old.scrollTop:0;m.innerHTML=`<div class="mb">${h}</div>`;m.classList.add('on');const nb=$('.mb',m);if(nb)nb.scrollTop=st};
const closeM=()=>$('#modal').classList.remove('on');
const go=h=>{location.hash=h};
const partyLabel=c=>(c.company||c.name)+(c.company&&c.name?' ('+c.name+')':'');
const rowsHtml=a=>a.map(d=>{const s=stOf(d);return `<div class="li" data-act="view" data-id="${d.id}"><div><b>${esc(d.no)}</b><div>${esc(d.cu.company||d.cu.name)}</div><small>${fd(d.date)}${d.type!=='INV'?' \u00B7 '+TYPES[d.type].n:''}${isOrd(d.type)?' \u00B7 '+pcs(d)+' pcs'+(d.due?' \u00B7 due '+fd(d.due):''):''}</small></div><div class="r"><b>\u20B9${n2(total(d))}</b><br>${isOrd(d.type)&&d.pri&&d.pri!=='N'?`<span class="badge pri${d.pri}">${PRI[d.pri]}</span> `:''}<span class="badge ${s}">${s}</span></div></div>`}).join('')||'<p class="mut">Nothing here yet</p>';
const resize=(file,max,cb)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const s=Math.min(1,max/im.width),c=document.createElement('canvas');c.width=im.width*s;c.height=im.height*s;c.getContext('2d').drawImage(im,0,0,c.width,c.height);cb(c.toDataURL('image/png'))};im.src=r.result};r.readAsDataURL(file)};
const fit=()=>{const p=$('.paper'),d=p&&$('.doc',p);if(!d)return;const s=Math.min(1,p.clientWidth/794);d.style.transformOrigin='0 0';d.style.transform=s<1?`scale(${s})`:'';p.style.height=(d.offsetHeight*s)+'px'};

/* ---------- Home ---------- */
R.dash=()=>{
 const live=db.docs.filter(d=>d.status!=='Void');
 const out=live.filter(d=>isInv(d.type)).reduce((s,d)=>s+Math.max(total(d)-(+d.paid||0),0),0)+live.filter(d=>isOrd(d.type)&&d.status==='Open').reduce((s,d)=>s+Math.max(total(d)-(+d.adv||0),0),0);
 const wk=new Date(Date.now()+7*864e5).toISOString().slice(0,10),oo=live.filter(d=>isOrd(d.type)&&d.status==='Open'),od7=oo.filter(d=>d.due&&d.due<=wk).length;
 const rec=db.docs.slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.seq||0)-(a.seq||0)).slice(0,5);
 const cnt=t=>db.docs.filter(d=>d.type===t).length;
 const ACT=[['new/OD','\u2702\uFE0F','New Order','Measure and stitch','c1'],['new/UO','\uD83C\uDFE2','Bulk Order','Uniforms for a client','c2'],['new/INV','\uD83E\uDDFE','GST Bill','Tax invoice','c3'],['new/NB','\uD83D\uDCD2','Non-GST Bill','Simple bill','c4'],['new/QT','\uD83D\uDCDD','Quotation','Price estimate','c5'],['workshop','\uD83D\uDC77','Workshop','Cutting and tailors','c6']];
 const REC=['OD','UO','INV','NB','QT','RC'];
 const MORE=[['list','PO','\uD83D\uDED2','Purchase Orders'],['list','PI','\uD83D\uDCC4','Proforma'],['list','DN','\uD83D\uDE9A','Delivery Notes'],['nav','clients','\uD83D\uDC64','Customers'],['nav','products','\uD83D\uDCE6','Products'],['nav','garments','\uD83D\uDC54','Garment Types'],['nav','fabrics','\uD83E\uDDF5','Fabrics'],['nav','tailors','\uD83D\uDC77','Tailors'],['nav','terms','\uD83D\uDCDC','Terms'],['nav','settings','\uD83C\uDFE2','Business Info']];
 app.innerHTML=`<div class="hero"><small>Welcome</small><b>${esc(db.biz.name||'TailorBill')}</b></div>
 ${db.biz.name?'':'<div class="card note"><b>First step:</b> tap <a href="#/settings">Business Info</a> and enter your shop name.</div>'}
 <div class="acts">${ACT.map(x=>`<div class="act ${x[4]}" data-act="nav" data-id="${x[0]}"><span>${x[1]}</span><div><b>${x[2]}</b><small>${x[3]}</small></div></div>`).join('')}</div>
 <div class="sum"><div data-act="nav" data-id="workshop"><b>${oo.length}</b><small>Orders in progress</small></div><div data-act="nav" data-id="workshop"><b${od7?' class="warn"':''}>${od7}</b><small>Due in 7 days</small></div><div><b>\u20B9${n2(out).replace(/\.00$/,'')}</b><small>Money to collect</small></div></div>
 <h3 class="sec">My records</h3>
 <div class="recs">${REC.map(t=>`<div data-act="list" data-id="${t}"><span>${TYPES[t].ic}</span><b>${TYPES[t].n}</b><em>${cnt(t)}</em></div>`).join('')}</div>
 <h3 class="sec">Recent</h3>${rowsHtml(rec)}
 <details class="more"><summary>More options</summary><div class="sc">${MORE.map(x=>`<div data-act="${x[0]}" data-id="${x[1]}"><span>${x[2]}</span>${x[3]}</div>`).join('')}</div></details>`;
};

R.list=t=>{
 if(!TYPES[t])return go('#/dash');
 const T=TYPES[t];
 app.innerHTML=`<div class="row"><h2>${T.n}s</h2><button class="b pri" data-act="new" data-id="${t}">+ New</button></div><input id="q" class="search" placeholder="Search number or name"><div id="lst"></div>`;
 const fill=()=>{const q=$('#q').value.toLowerCase();$('#lst').innerHTML=rowsHtml(db.docs.filter(d=>d.type===t&&(d.no+(d.cu.company||'')+d.cu.name).toLowerCase().includes(q)).sort((a,b)=>(b.seq||0)-(a.seq||0)))};
 $('#q').oninput=fill;fill();
};

/* ---------- Document editor (quotation, invoice, bill, PO, proforma, delivery note, receipt) ---------- */
let ed=null;
const blank=t=>{
 const T=TYPES[t],dt=db.biz.defTax||'CS';
 return{id:uid(),type:t,date:today(),due:'',clientId:'',cu:{},branch:'',rel:'',pri:'N',stage:isOrd(t)?STAGES[t][0]:'',trial:'',adv:0,keep:true,mlines:[],fu:{},tax:T.tax?(t==='INV'&&dt==='N'?'CS':dt):'N',tpl:db.biz.defTpl||'1',ref:'',items:[],ship:0,ro:T.money&&t!=='RC'?1:0,notes:'',terms:T.items&&t!=='DN'?((db.terms.find(x=>x.def)||{}).text||''):'',status:isInv(t)?'Active':'Open',paid:0,amt:0,mode:'Cash',inv:'',invNo:'',note:'',applied:0,biz:snap()};
};
R.new=t=>{if(!TYPES[t])return go('#/dash');ed=blank(t);editor()};
R.edit=id=>{const d=find(id);if(!d||d.status==='Void')return go('#/dash');ed=clone(d);editor()};
const showCu=()=>{const c=ed.cu||{};const e=$('#cu');if(e)e.innerHTML=c.name||c.company?`<p style="margin:8px 0 0"><b>${esc(partyLabel(c))}</b><small>${esc([c.phone,c.gstin&&'GSTIN '+c.gstin,c.state].filter(Boolean).join(' \u00B7 '))}</small></p>`:''};
const brSel=()=>{const c=db.clients.find(x=>x.id===ed.clientId),b=(c&&c.branches)||[];return b.length?`<label style="margin-top:8px">Branch<select data-chg="pickBranch"><option value="">\u2014 Select branch \u2014</option>${b.map(x=>`<option${x===ed.branch?' selected':''}>${esc(x)}</option>`).join('')}</select></label>`:''};
const drawItems=()=>{
 if(!$('#its'))return;
 if(isOrd(ed.type))ed.items=aggr(ed.mlines||[]);
 const T=TYPES[ed.type],c=calc(ed),g=ed.tax!=='N';
 $('#its').innerHTML=isOrd(ed.type)?lineCards()||'<p class="mut">Nothing added yet</p>':c.rows.map((r,i)=>`<div class="it"><div class="ib" data-act="itemEdit" data-id="${i}"><b>${esc(r.n)}</b><small>${r.q} ${esc(r.u)}${T.money?' \u00D7 \u20B9'+n2(r.r)+(r.d?' \u2212 '+r.d+'%':'')+(g?' \u00B7 GST '+r.g+'%':''):''}</small></div><div class="r">${T.money?`<b>\u20B9${n2(r.total)}</b>`:''}<button class="b sm del" data-act="itemDel" data-id="${i}">\u2715</button></div></div>`).join('')||'<p class="mut">No items yet</p>';
 $('#tot').innerHTML=T.money?`Taxable: \u20B9${n2(c.sub)}<br>`+(ed.tax==='CS'?`CGST: \u20B9${n2(c.tt/2)} &nbsp; SGST: \u20B9${n2(c.tt/2)}<br>`:ed.tax==='I'?`IGST: \u20B9${n2(c.tt)}<br>`:'')+(c.ship?`Shipping: \u20B9${n2(c.ship)}<br>`:'')+(c.rof?`Round off: ${n2(c.rof)}<br>`:'')+`<span class="gt">Total: \u20B9${n2(c.g)}</span>`:'';
};
const rcInvOpts=()=>{
 const o=db.docs.filter(i=>isInv(i.type)&&i.status!=='Void'&&(!ed.clientId||i.clientId===ed.clientId)).map(i=>({i,bal:total(i)-(+i.paid||0)+(i.id===ed.inv?(+ed.applied||0):0)})).filter(x=>x.bal>0.005||x.i.id===ed.inv);
 return '<option value="">\u2014 None \u2014</option>'+o.map(x=>`<option value="${x.i.id}"${x.i.id===ed.inv?' selected':''}>${esc(x.i.no)} \u00B7 balance \u20B9${n2(x.bal)}</option>`).join('');
};
const taxOpts=()=>ed.type==='INV'&&ed.tax!=='N'?[['CS','GST: CGST + SGST'],['I','GST: IGST']]:[['CS','GST: CGST + SGST'],['I','GST: IGST'],['N','No GST']];
const editor=()=>{
 if(isOrd(ed.type))return ordEditor();
 const t=ed.type,T=TYPES[t],isNew=!find(ed.id);
 const party=`<div class="card"><div class="row"><h3>${T.pn}</h3><button class="b sm" data-act="clientNew">+ New</button></div>
  <select data-chg="pickClient"><option value="">Select ${T.pn.toLowerCase()}\u2026</option>${db.clients.slice().sort((a,b)=>partyLabel(a).localeCompare(partyLabel(b))).map(c=>`<option value="${c.id}"${c.id===ed.clientId?' selected':''}>${esc(partyLabel(c))}</option>`).join('')}</select><div id="cu"></div>${brSel()}</div>`;
 const head=`<div class="card"><div class="g">
  <label>${T.n} no.<input disabled value="${isNew?esc(fmtNo(t))+' (auto)':esc(ed.no)}"></label>
  <label>Date<input type="date" data-f="date" value="${esc(ed.date)}"></label>
  ${T.due?`<label>${T.due}<input type="date" data-f="due" value="${esc(ed.due)}"></label>`:''}
  ${T.tax?`<label>Tax<select data-f="tax">${sel(ed.tax,taxOpts())}</select></label>`:''}
  <label>Design<select data-f="tpl">${sel(ed.tpl,TPL)}</select></label>
  ${t!=='RC'?`<label>Reference<input data-f="ref" value="${esc(ed.ref)}"></label>`:''}</div></div>`;
 let mid;
 if(t==='RC'){
  mid=`<div class="card"><div class="g">
   <label>Amount received (\u20B9)<input type="number" inputmode="decimal" data-f="amt" value="${ed.amt||''}"></label>
   <label>Payment mode<select data-f="mode">${sel(ed.mode,MODES)}</select></label>
   <label class="w2">Against bill (optional)<select data-chg="rcInv">${rcInvOpts()}</select></label>
   <label class="w2">Note<input data-f="note" value="${esc(ed.note)}"></label></div></div>`;
 }else{
  mid=`<div class="card"><div class="row"><h3>Items</h3><button class="b sm pri" data-act="itemNew">+ Add item</button></div><div id="its"></div><div id="tot" class="tot"></div></div>
  ${notesCard()}`;
 }
 app.innerHTML=`<h2>${isNew?'New':'Edit'} ${T.n}</h2>${head}${party}${mid}<div class="bar"><button class="b pri" data-act="saveDoc">Save</button><button class="b" data-act="list" data-id="${t}">Cancel</button></div>`;
 showCu();drawItems();
};
const notesCard=()=>{const t=ed.type,T=TYPES[t];return `<div class="card"><div class="g">
  ${T.money?`<label>Shipping / other (\u20B9)<input type="number" inputmode="decimal" data-f="ship" value="${ed.ship||''}"></label><label>Round off<select data-f="ro">${sel(ed.ro,[[1,'Yes'],[0,'No']])}</select></label>`:''}
  <label class="w2">Notes<textarea data-f="notes" rows="2">${esc(ed.notes)}</textarea></label>
  ${t!=='DN'?`<label class="w2">Terms &amp; conditions<select data-chg="termPick"><option value="">Insert saved terms\u2026</option>${db.terms.map(x=>`<option value="${x.id}">${esc(x.title)}</option>`).join('')}</select><textarea data-f="terms" rows="3">${esc(ed.terms)}</textarea></label>`:''}</div></div>`};
const setClient=c=>{
 ed.clientId=c?c.id:'';ed.cu=c?clone(c):{};ed.branch='';
 if(c&&TYPES[ed.type].tax&&ed.tax!=='N'&&c.state&&db.biz.state)ed.tax=sk(c.state)===sk(db.biz.state)?'CS':'I';
};
A.pickClient=id=>{setClient(db.clients.find(c=>c.id===id));editor()};
A.pickBranch=v=>{ed.branch=v};
A.rcInv=id=>{
 const i=find(id);ed.inv=id;ed.invNo=i?i.no:'';
 if(i){
  if(!ed.cu||!(ed.cu.name||ed.cu.company)){ed.cu=clone(i.cu);ed.clientId=i.clientId}
  if(!(+ed.amt))ed.amt=Math.max(total(i)-(+i.paid||0),0);
 }
 editor();
};
A.termPick=id=>{const x=db.terms.find(t=>t.id===id);if(x){ed.terms=x.text;$('[data-f=terms]').value=x.text}};
A.itemNew=()=>itemModal(-1);
A.itemEdit=i=>itemModal(+i);
A.itemDel=i=>{ed.items.splice(+i,1);drawItems()};
const itemModal=i=>{
 const T=TYPES[ed.type],it=i>=0?ed.items[i]:{n:'',h:'',u:'Nos',q:1,r:0,d:0,g:18};
 modal(`<h3>${i>=0?'Edit':'Add'} item</h3><div class="g" style="margin-top:10px">
 <label class="w2">From saved products<select data-chg="prodFill"><option value="">\u2014 Custom item \u2014</option>${db.products.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
 <label class="w2">Name *<input id="i_n" value="${esc(it.n)}"></label>
 <label>HSN/SAC<input id="i_h" value="${esc(it.h)}"></label><label>Unit<input id="i_u" value="${esc(it.u)}"></label>
 <label>Qty<input id="i_q" type="number" inputmode="decimal" value="${it.q}"></label>
 ${T.money?`<label>Price (\u20B9)<input id="i_r" type="number" inputmode="decimal" value="${it.r}"></label><label>Discount %<input id="i_d" type="number" inputmode="decimal" value="${it.d}"></label>`:''}
 ${T.money&&ed.tax!=='N'?`<label>GST %<select id="i_g">${sel(it.g,GR)}</select></label>`:''}
 ${i<0?'<label class="w2" style="flex-direction:row;align-items:center;gap:8px"><input id="i_s" type="checkbox" style="width:auto"> Save to products</label>':''}</div>
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="itemSave" data-id="${i}">Save item</button><button class="b" data-act="close">Cancel</button></div>`);
};
A.prodFill=id=>{const p=db.products.find(x=>x.id===id);if(!p)return;$('#i_n').value=p.name;$('#i_h').value=p.hsn;$('#i_u').value=p.unit;if($('#i_r'))$('#i_r').value=p.rate;if($('#i_g'))$('#i_g').value=p.gst};
A.itemSave=i=>{
 i=+i;const old=i>=0?ed.items[i]:{g:0};
 const it={n:gv('i_n'),h:gv('i_h'),u:gv('i_u')||'Nos',q:+$('#i_q').value||0,r:$('#i_r')?+$('#i_r').value||0:0,d:$('#i_d')?+$('#i_d').value||0:0,g:$('#i_g')?+$('#i_g').value:old.g,dv:old.dv||0};
 if(!it.n)return toast('Enter item name',1);
 if(it.q<=0)return toast('Qty must be above 0',1);
 if(i>=0)ed.items[i]=it;else{
  ed.items.push(it);
  if($('#i_s')&&$('#i_s').checked&&!db.products.some(p=>p.name.toLowerCase()===it.n.toLowerCase())){db.products.push({id:uid(),name:it.n,hsn:it.h,unit:it.u,rate:it.r,gst:it.g});save()}
 }
 closeM();drawItems();
};
A.saveDoc=async()=>{
 const t=ed.type;
 if(ed._sv)return;
 if(isOrd(t))ed.items=aggr(ed.mlines||[]);
 if(!db.biz.name){toast('Add business details first',1);return go('#/settings')}
 if(!ed.cu||!(ed.cu.name||ed.cu.company))return toast(t==='OD'?'Enter the customer name':'Select a '+TYPES[t].pn.toLowerCase(),1);
 if(t==='RC'){if(!(+ed.amt>0))return toast('Enter the amount received',1)}
 else if(!ed.items.length)return toast(isOrd(t)?'Add at least one garment':'Add at least one item',1);
 const old=find(ed.id),d=clone(ed);
 if(isOrd(t)&&!orderStock(d,old))return;
 if(old)unapply(old);
 if(!old){
  if(t==='INV'&&SY_off())return toast('GST bills need internet, so the bill number is correct',1);
  assignNo(d);
  if(d.draft){ed._sv=1;const okn=await SY.numberNow(d);ed._sv=0;if(!okn)return toast('GST bill needs internet - connect and try again',1)}
 }
 d.applied=0;apply(d);
 if(isOrd(t)){saveWalkin(d);stockSwap(old,d)}
 if(old)db.docs[db.docs.findIndex(x=>x.id===d.id)]=d;else db.docs.push(d);
 if(save()){toast(`${TYPES[t].n} ${d.no} saved`);go('#/view/'+d.id)}
};

/* ---------- Document view ---------- */
let viewId='',vs=0;
R.view=id=>{
 const d=find(id);if(!d)return go('#/dash');
 if(id!==viewId)vs=0;
 viewId=id;
 const s=stOf(d),v=s!=='Void',t=d.type,od=isOrd(t),ng=d.tax==='N',f=dlvInfo(d);
 const links=[d.from&&'From '+d.from,d.ord&&'Order '+d.ord,(d.dn||[]).length&&'Delivery '+d.dn.join(', '),d.inv&&(t==='RC'?'':'Bill ')+d.inv].filter(Boolean).join(' \u00B7 ');
 const canDl=v&&['QT','PI','INV','NB','OD','UO'].includes(t)&&f.tot>0&&f.rem>0;
 app.innerHTML=`<div class="vh"><button class="b sm" data-act="list" data-id="${t}">\u2190 Back</button><div class="vt"><b>${esc(d.no)}</b><span class="badge ${s}">${s}</span></div></div>
 ${links?`<small style="margin-bottom:10px">${esc(links)}</small>`:''}
 <div class="big">
  <button class="b pri" data-act="sharePdf" data-id="${id}">\uD83D\uDCE4 Share PDF</button>
  ${od&&v?`<button class="b pri2" data-act="slipShare" data-id="${id}">\uD83D\uDCCF Send slip to tailor</button>`:''}
  ${canDl?`<button class="b" data-act="toDN" data-id="${id}">\uD83D\uDE9A Deliver items</button>`:''}
  ${isInv(t)&&v&&s!=='Paid'?`<button class="b" data-act="pay" data-id="${id}">\uD83D\uDCB0 Receive money</button>`:''}
  ${v?`<button class="b" data-act="edit" data-id="${id}">\u270F\uFE0F Edit</button>`:''}
 </div>
 ${f.tot>0&&f.done>0&&t!=='DN'?`<div class="card"><div class="row" style="margin:0"><b>Delivered</b><span>${f.done} of ${f.tot}</span></div><div class="pbar"><i style="width:${Math.round(f.done/f.tot*100)}%"></i></div></div>`:''}
 ${od&&v?`<div class="card"><div class="row" style="margin:0"><b>Work progress</b><select data-chg="setStage" data-id="${id}" style="width:auto">${sel(d.stage,STAGES[t].map(x=>[x,x]))}</select></div>${d.trial?`<small>Trial date ${fd(d.trial)}</small>`:''}</div>`:''}
 <details class="more"><summary>More options</summary>
  <div class="bar"><button class="b" data-act="savePdf" data-id="${id}">Download PDF</button><button class="b" data-act="print" data-id="${id}">Print</button><button class="b" data-act="share" data-id="${id}">Share as text</button></div>
  ${od?`<div class="bar"><button class="b" data-act="toggleSlip">${vs?'Show order':'Preview slip'}</button><button class="b" data-act="slipSave" data-id="${id}">Download slip</button></div>`:''}
  <div class="bar">${t==='QT'&&v&&!d.ord?`<button class="b" data-act="toOrder" data-id="${id}">Make an order</button>`:''}${(t==='QT'||t==='PI'||od)&&v&&!d.inv?`<button class="b" data-act="convert" data-id="${id}">${ng?'Make non-GST bill':'Make GST bill'}</button>`:''}${v?`<button class="b del" data-act="void" data-id="${id}">Cancel this ${TYPES[t].lbl.toLowerCase()}</button>`:''}</div>
  <div class="bar"><small style="display:inline">Bill style</small><select data-chg="setTpl">${sel(d.tpl||'1',TPL)}</select></div>
 </details>
 <div class="paper">${vs&&od?slipHtml(d):docHtml(d)}</div>`;
 fit();
};
A.toggleSlip=()=>{vs=!vs;R.view(viewId)};
A.setTpl=v=>{const d=find(viewId);if(d){d.tpl=v;if(save())R.view(viewId)}};
A.share=id=>{
 const d=find(id),T=TYPES[d.type],c=d.type==='RC'?null:calc(d);
 const body=d.type==='RC'?`Received \u20B9${n2(d.amt)} from ${d.cu.company||d.cu.name} (${d.mode})`:`To: ${d.cu.company||d.cu.name}\n`+c.rows.map(r=>`${r.n} ${r.q}${T.money?' x '+r.r+' = '+n2(r.taxable):''}`).join('\n')+(T.money?`\nTotal: \u20B9${n2(c.g)}`:'');
 const t=`${(d.biz||{}).name||''}\n${T.n} ${d.no} (${fd(d.date)})\n${body}`;
 if(navigator.share)navigator.share({text:t}).catch(()=>{});
 else{if(navigator.clipboard)navigator.clipboard.writeText(t);toast('Copied')}
};
const mkRc=(i,a,mode)=>{const r=Object.assign(blank('RC'),{clientId:i.clientId,cu:clone(i.cu),tpl:i.tpl,amt:a,mode:mode||'Cash',inv:i.id,invNo:i.no});assignNo(r);apply(r);db.docs.push(r);return r};
A.pay=id=>{
 const i=find(id),bal=Math.max(total(i)-(+i.paid||0),0);
 modal(`<h3>Receive money</h3><p class="mut">${esc(i.no)} \u00B7 Balance \u20B9${n2(bal)}</p><div class="g"><label>Amount (\u20B9)<input id="py_a" type="number" inputmode="decimal" value="${bal.toFixed(2)}"></label><label>Paid by<select id="py_m">${sel('Cash',MODES)}</select></label></div><div class="bar" style="margin-top:14px"><button class="b pri" data-act="payGo" data-id="${id}">Save</button><button class="b" data-act="close">Cancel</button></div>`);
};
A.payGo=id=>{
 const i=find(id),a=+$('#py_a').value;
 if(!(a>0))return toast('Enter the amount',1);
 const r=mkRc(i,a,$('#py_m').value);
 if(save()){closeM();toast('Receipt '+r.no+' created');render()}
};
A.void=id=>{
 const d=find(id);
 if(!confirm(`Void ${d.no}? The number stays used so the sequence has no gaps.`))return;
 unapply(d);
 if(isOrd(d.type)){stockAdj(d.fu,1);d.fu={}}
 d.status='Void';
 if(save())render();
};
/* quotation / proforma / order -> invoice (GST) or non-GST bill (own series) */
A.convert=id=>{
 const q=find(id),t=q.tax==='N'?'NB':'INV';
 if(t==='INV'&&SY_off())return toast('GST bills need internet, so the bill number is correct',1);
 if(!confirm(`Create ${t==='NB'?'a non-GST bill':'an invoice'} from ${q.no}?`))return;
 const n=Object.assign(clone(q),{id:uid(),type:t,date:today(),due:'',status:'Active',paid:0,from:q.no,biz:snap()});
 ['inv','mlines','dn','ord','fu','pri','rel','stage','trial','adv'].forEach(k=>delete n[k]);
 if(isOrd(q.type))n.paid=Math.min(+q.adv||0,calc(n).g);
 if(t==='NB')n.tax='N';
 assignNo(n);db.docs.push(n);
 q.status=q.type==='QT'?'Accepted':isOrd(q.type)?'Invoiced':'Converted';q.inv=n.no;
 if(save()){toast('Created '+n.no);go('#/view/'+n.id)}
};

/* ---------- Customers ---------- */
R.clients=()=>{
 app.innerHTML=`<div class="row"><h2>Customers</h2><button class="b pri" data-act="clientAdd">+ Add</button></div><input id="q" class="search" placeholder="Search by name or company"><div id="lst"></div>`;
 const fill=()=>{const q=$('#q').value.toLowerCase();$('#lst').innerHTML=db.clients.filter(c=>(c.name+(c.company||'')+c.phone).toLowerCase().includes(q)).sort((a,b)=>partyLabel(a).localeCompare(partyLabel(b))).map(c=>`<div class="li" data-act="clientEdit" data-id="${c.id}"><div><b>${esc(c.name||c.company)}</b><small>${esc(c.company&&c.name?c.company:'')}</small><small>${esc(c.phone)}</small></div><small>${esc(c.state)}${(c.branches||[]).length?' \u00B7 '+c.branches.length+' branches':''}</small></div>`).join('')||'<p class="mut">No customers yet</p>'};
 $('#q').oninput=fill;fill();
};
let pick=false;
const clientModal=(id,p)=>{
 pick=!!p;const c=db.clients.find(x=>x.id===id)||{};
 modal(`<h3>${id?'Edit':'New'} customer / client / vendor</h3><div class="g" style="margin-top:10px">
 <label>Name *<input id="c_name" value="${esc(c.name)}"></label><label>Company<input id="c_company" value="${esc(c.company)}"></label>
 <label>Phone<input id="c_phone" type="tel" value="${esc(c.phone)}"></label><label>GSTIN<input id="c_gstin" value="${esc(c.gstin)}"></label>
 <label>Email<input id="c_email" type="email" value="${esc(c.email)}"></label><label>State name &amp; code<input id="c_state" placeholder="KERALA - 32" value="${esc(c.state)}"></label>
 <label class="w2">Address<textarea id="c_addr" rows="2">${esc(c.addr)}</textarea></label>
 <label class="w2">Branches (one per line, optional)<textarea id="c_br" rows="2">${esc((c.branches||[]).join('\n'))}</textarea></label></div>
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="clientSave" data-id="${id||''}">Save</button><button class="b" data-act="close">Cancel</button>${id?`<button class="b del" data-act="clientDel" data-id="${id}">Delete</button>`:''}</div>`);
};
A.clientAdd=()=>clientModal('');
A.clientNew=()=>clientModal('',1);
A.clientEdit=id=>clientModal(id);
A.clientSave=id=>{
 const c={id:id||uid(),name:gv('c_name'),company:gv('c_company'),phone:gv('c_phone'),gstin:gv('c_gstin').toUpperCase(),email:gv('c_email'),state:gv('c_state'),addr:gv('c_addr'),branches:$('#c_br').value.split('\n').map(x=>x.trim()).filter(Boolean)};
 if(!c.name&&!c.company)return toast('Name required',1);
 if(id)db.clients[db.clients.findIndex(x=>x.id===id)]=c;else db.clients.push(c);
 if(!save())return;
 closeM();
 if(pick&&ed){setClient(c);editor()}else render();
};
A.clientDel=id=>{if(confirm('Delete this customer? Existing documents keep their details.')){db.clients=db.clients.filter(c=>c.id!==id);if(save()){closeM();render()}}};

/* ---------- Products ---------- */
R.products=()=>{
 app.innerHTML=`<div class="row"><h2>Products</h2><button class="b pri" data-act="prodAdd">+ Add</button></div><input id="q" class="search" placeholder="Search"><div id="lst"></div>`;
 const fill=()=>{const q=$('#q').value.toLowerCase();$('#lst').innerHTML=db.products.filter(p=>p.name.toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name)).map(p=>`<div class="li" data-act="prodEdit" data-id="${p.id}"><div><b>${esc(p.name)}</b>${p._cat?' <span class="tg">Shared</span>':''}<small>${p.hsn?'HSN '+esc(p.hsn)+' \u00B7 ':''}GST ${p.gst}%</small></div><b>\u20B9${n2(p.rate)}<small>/ ${esc(p.unit)}</small></b></div>`).join('')||'<p class="mut">No products yet</p>'};
 $('#q').oninput=fill;fill();
};
const prodModal=id=>{
 const p=db.products.find(x=>x.id===id)||{unit:'Nos',gst:18};
 modal(`<h3>${id?'Edit':'New'} product</h3><div class="g" style="margin-top:10px">
 <label class="w2">Name *<input id="p_name" value="${esc(p.name)}"></label>
 <label>HSN/SAC<input id="p_hsn" value="${esc(p.hsn)}"></label><label>Unit<input id="p_unit" value="${esc(p.unit)}"></label>
 <label>Price (\u20B9)<input id="p_rate" type="number" inputmode="decimal" value="${p.rate||''}"></label>
 <label>GST %<select id="p_gst">${sel(p.gst,GR)}</select></label></div>
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="prodSave" data-id="${id||''}">Save</button><button class="b" data-act="close">Cancel</button>${id?`<button class="b del" data-act="prodDel" data-id="${id}">Delete</button>`:''}</div>`);
};
A.prodAdd=()=>prodModal('');
A.prodEdit=id=>{if(roCat(db.products,id))return;prodModal(id)};
A.prodSave=id=>{
 const p={id:id||uid(),name:gv('p_name'),hsn:gv('p_hsn'),unit:gv('p_unit')||'Nos',rate:+$('#p_rate').value||0,gst:+$('#p_gst').value};
 if(!p.name)return toast('Name required',1);
 if(id)db.products[db.products.findIndex(x=>x.id===id)]=p;else db.products.push(p);
 if(save()){closeM();render()}
};
A.prodDel=id=>{if(confirm('Delete this product?')){db.products=db.products.filter(p=>p.id!==id);if(save()){closeM();render()}}};

/* ---------- Terms ---------- */
R.terms=()=>{
 app.innerHTML=`<div class="row"><h2>Terms</h2><button class="b pri" data-act="termAdd">+ Add</button></div><p class="mut">Save reusable terms &amp; conditions. The default one fills new documents automatically.</p>`+
 (db.terms.map(x=>`<div class="li" data-act="termEdit" data-id="${x.id}"><div><b>${esc(x.title)}</b><small>${esc(x.text.slice(0,70))}</small></div>${x.def?'<span class="badge Paid">Default</span>':''}</div>`).join('')||'<p class="mut">No terms yet</p>');
};
const termModal=id=>{
 const x=db.terms.find(t=>t.id===id)||{};
 modal(`<h3>${id?'Edit':'New'} terms</h3><div class="g" style="margin-top:10px">
 <label class="w2">Title *<input id="t_title" value="${esc(x.title)}"></label>
 <label class="w2">Terms &amp; conditions<textarea id="t_text" rows="6">${esc(x.text)}</textarea></label>
 <label class="w2" style="flex-direction:row;align-items:center;gap:8px"><input id="t_def" type="checkbox" style="width:auto"${x.def?' checked':''}> Use as default for new documents</label></div>
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="termSave" data-id="${id||''}">Save</button><button class="b" data-act="close">Cancel</button>${id?`<button class="b del" data-act="termDel" data-id="${id}">Delete</button>`:''}</div>`);
};
A.termAdd=()=>termModal('');
A.termEdit=id=>termModal(id);
A.termSave=id=>{
 const x={id:id||uid(),title:gv('t_title'),text:$('#t_text').value.trim(),def:$('#t_def').checked};
 if(!x.title)return toast('Title required',1);
 if(x.def)db.terms.forEach(t=>t.def=false);
 if(id)db.terms[db.terms.findIndex(t=>t.id===id)]=x;else db.terms.push(x);
 if(save()){closeM();render()}
};
A.termDel=id=>{if(confirm('Delete these terms?')){db.terms=db.terms.filter(t=>t.id!==id);if(save()){closeM();render()}}};

/* ---------- Settings ---------- */
R.settings=()=>{
 const b=db.biz,S=db.seq;
 const f=(id,l,v,w2,t)=>`<label${w2?' class="w2"':''}>${l}<input id="${id}"${t?` type="${t}"`:''} value="${esc(v)}"></label>`;
 app.innerHTML=`<h2>Business Info</h2>
 <div class="card"><div class="g">
  <div class="pv">Logo ${b.logo?`<img src="${b.logo}" height="40"> <button class="b sm del" data-act="rmLogo">Remove</button>`:''}<input type="file" accept="image/*" data-chg="logo"></div>
  <div class="pv">Signature ${b.sign?`<img src="${b.sign}" height="40"> <button class="b sm del" data-act="rmSign">Remove</button>`:''}<input type="file" accept="image/*" data-chg="sign"></div>
  ${f('s_name','Business name',b.name,1)}${f('s_email','Email',b.email)}${f('s_phone','Phone',b.phone,0,'tel')}
  <label class="w2">Address (up to 3 lines)<textarea id="s_addr" rows="3">${esc(b.addr)}</textarea></label>
  ${f('s_gl','Tax label (GSTIN / PAN / VAT)',b.gstLabel)}${f('s_gstin','Tax number',b.gstin)}${f('s_state','State name &amp; code (e.g. TAMIL NADU - 33)',b.state,1)}
  <label class="w2">Payment instructions (bank / UPI)<textarea id="s_pay" rows="4">${esc(payOf(b))}</textarea></label></div></div>
 <div class="card"><h3>Defaults</h3><div class="g" style="margin-top:10px">
  <label>Default design<select id="s_tpl">${sel(b.defTpl||'1',TPL)}</select></label>
  <label>Accent colour<input id="s_ac" type="color" value="${esc(b.accent||'#4f46e5')}"></label>
  <label>Default tax<select id="s_tax">${sel(b.defTax||'CS',[['CS','GST: CGST + SGST'],['N','No GST']])}</select></label>
  <label class="w2">Fallback measurement fields for custom garments (comma separated)<textarea id="s_mf" rows="2">${esc(b.mfields)}</textarea></label></div></div>
 <div class="card"><h3>Numbering</h3><p class="mut">Each document type has its own series: GST invoices and non-GST bills never share numbers. Numbers are assigned on first save, in order, with no gaps. Documents can be voided, never deleted.</p>
  ${TKEYS.map(t=>`<div class="g" style="grid-template-columns:1.3fr 1fr .8fr;margin-bottom:8px"><label>${TYPES[t].n} prefix<input id="n_p_${t}" value="${esc(S[t].prefix)}"></label><label>Next no.<input id="n_n_${t}" type="number" value="${S[t].next}"${syOn()?' disabled':''}></label><label>Digits<input id="n_d_${t}" type="number" min="1" max="8" value="${S[t].pad}"></label></div>`).join('')}</div>
 <button class="b pri" data-act="setSave">Save settings</button>
 ${window.cloudCard?cloudCard():''}
 <div class="card" style="margin-top:12px"><h3>Share this app</h3><p class="mut">Other phones can only open the app from an online (https) link. Host the app once (see HOSTING.txt), paste the link here, then share the link or QR code. Each phone keeps its own data.</p>
  ${f('s_url','App link',b.appUrl||'',1)}
  <div class="bar" style="margin-top:8px"><button class="b pri" data-act="shareApp">Share link</button><button class="b" data-act="showQr">Show QR</button></div><div id="qr"></div></div>
 <div class="card"><h3>Backup &amp; move data</h3><p class="mut">Data is stored on this device only. Export regularly, or share the backup file to move your data to another phone.</p><div class="bar"><button class="b" data-act="export">Export backup</button><button class="b" data-act="shareBackup">Share backup</button><label class="b" style="flex-direction:row;color:inherit;font-size:inherit">Import backup<input type="file" accept=".json,application/json" data-chg="import" hidden></label></div></div>
 <p class="mut">TailorBill v${APPV} \u00B7 data v${VER}</p>`;
};
A.setSave=()=>{
 const ns={};
 for(const t of TKEYS){
  const n=+$('#n_n_'+t).value,p=+$('#n_d_'+t).value;
  if(!Number.isInteger(n)||n<=maxSeq(t))return toast(`${TYPES[t].n}: next no. must be above ${maxSeq(t)}`,1);
  if(!Number.isInteger(p)||p<1||p>8)return toast(`${TYPES[t].n}: digits must be 1-8`,1);
  ns[t]={prefix:gv('n_p_'+t),next:n,pad:p};
 }
 db.biz={...db.biz,name:gv('s_name'),email:gv('s_email'),phone:gv('s_phone'),addr:gv('s_addr'),gstLabel:gv('s_gl')||'GSTIN',gstin:gv('s_gstin').toUpperCase(),state:gv('s_state'),pay:$('#s_pay').value.trim(),defTpl:$('#s_tpl').value,accent:$('#s_ac').value,defTax:$('#s_tax').value,mfields:$('#s_mf').value.trim()||MF,appUrl:gv('s_url')};
 ['bank','acc','ifsc','upi'].forEach(k=>delete db.biz[k]);
 db.seq=ns;
 if(save())toast('Settings saved');
};
A.logo=(v,el)=>{const f=el.files[0];if(f)resize(f,200,u=>{db.biz.logo=u;if(save())render()})};
A.sign=(v,el)=>{const f=el.files[0];if(f)resize(f,240,u=>{db.biz.sign=u;if(save())render()})};
A.rmLogo=()=>{delete db.biz.logo;if(save())render()};
A.rmSign=()=>{delete db.biz.sign;if(save())render()};
A.export=()=>dl(new Blob([JSON.stringify(db)],{type:'application/json'}),'billbook-backup-'+today()+'.json');
A.shareBackup=()=>shareFile(new Blob([JSON.stringify(db)],{type:'application/json'}),'billbook-backup-'+today()+'.json','application/json',1);
A.import=(v,el)=>{
 const f=el.files[0];if(!f)return;
 const r=new FileReader();
 r.onload=()=>{
  try{
   const d=JSON.parse(r.result);
   if(!Array.isArray(d.docs)||!Array.isArray(d.clients))throw 0;
   if(syOn())return toast('Turn sync off before importing a backup',1);
   if(!confirm('Replace ALL current data with this backup?'))return;
   db=norm(d);
   if(save()){toast('Backup imported');render()}
  }catch(e){toast('Invalid backup file',1)}
 };
 r.readAsText(f);el.value='';
};
/* sharing the app itself: needs the https link where it is hosted */
const appLink=()=>{
 const u=($('#s_url')?$('#s_url').value.trim():db.biz.appUrl)||'';if(u)return u;
 return /^https:/.test(location.protocol)&&!/^(localhost|127\.|10\.|192\.168\.)/.test(location.hostname)?location.href.split('#')[0].replace(/[^/]*$/,''):'';
};
A.shareApp=()=>{
 const u=appLink();if(!u)return toast('Host the app online first - see HOSTING.txt',1);
 db.biz.appUrl=u;save();
 if(navigator.share)navigator.share({title:'Billbook',text:'Open this link, then tap "Install app" in Chrome',url:u}).catch(()=>{});
 else{if(navigator.clipboard)navigator.clipboard.writeText(u);toast('Link copied')}
};
A.showQr=async()=>{
 const u=appLink();if(!u)return toast('Host the app online first - see HOSTING.txt',1);
 try{if(!window.qrcode)await loadJs('vendor/qrcode.js');const q=window.qrcode(0,'M');q.addData(u);q.make();$('#qr').innerHTML='<div class="qrb">'+q.createSvgTag(5,2)+'<small>'+esc(u)+'</small></div>'}
 catch(e){toast('Could not create QR code',1)}
};
