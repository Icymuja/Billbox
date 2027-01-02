'use strict';
/* =====================================================================
   Billbook views - UI helpers, home, lists, document editor, document view,
   customers / products / terms, settings, document actions.
   ===================================================================== */
const modal=h=>{const m=$('#modal'),old=$('.mb',m),st=old?old.scrollTop:0;m.innerHTML=`<div class="mb">${h}</div>`;m.classList.add('on');const nb=$('.mb',m);if(nb)nb.scrollTop=st};
const closeM=()=>{const had=typeof LM!=='undefined'&&LM;if(typeof lmStash==='function')lmStash();$('#modal').classList.remove('on');if(had&&ed&&ed.pend)drawItems()};
const go=h=>{location.hash=h};
const partyLabel=c=>(c.company||c.name)+(c.company&&c.name?' ('+c.name+')':'');
const rowsHtml=a=>a.map(d=>{const s=stOf(d);return `<div class="li" data-act="view" data-id="${d.id}"><div><b>${esc(d.no)}</b><div>${esc(d.cu.company||d.cu.name)}</div>${d.type==='UO'?(()=>{const P=pplOf(d),n=P.slice(0,2).map(p=>esc(p.name)).join(', ');return n?`<small>\uD83D\uDC65 ${n}${P.length>2?' +'+(P.length-2)+' more':''}</small>`:''})():''}<small>${fd(d.date)}${d.type!=='INV'?' \u00B7 '+TYPES[d.type].n:''}${isOrd(d.type)?' \u00B7 '+pcs(d)+' pcs'+(d.due?' \u00B7 due '+fd(d.due):''):''}</small>${typeof TR!=='undefined'?TR.row(d):''}</div><div class="r"><b>\u20B9${n2(total(d))}</b><br>${isOrd(d.type)&&d.pri&&d.pri!=='N'?`<span class="badge pri${d.pri}">${PRI[d.pri]}</span> `:''}<span class="badge ${s}">${s}</span>${typeof TR!=='undefined'&&isOrd(d.type)?'<br>'+TR.callBtn(d):''}</div></div>`}).join('')||'<p class="mut">Nothing here yet</p>';
const resize=(file,max,cb)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const s=Math.min(1,max/im.width),c=document.createElement('canvas');c.width=im.width*s;c.height=im.height*s;c.getContext('2d').drawImage(im,0,0,c.width,c.height);cb(c.toDataURL('image/png'))};im.src=r.result};r.readAsDataURL(file)};
const fit=()=>{const p=$('.paper'),d=p&&$('.doc',p);if(!d)return;const s=Math.min(1,p.clientWidth/794);d.style.transformOrigin='0 0';d.style.transform=s<1?`scale(${s})`:'';p.style.height=(d.offsetHeight*s)+'px'};

R.list=t=>{
 if(!TYPES[t])return go('#/dash');
 const T=TYPES[t],inv=t==='INV',ttl=inv?'Invoices':T.n+'s';
 app.innerHTML=`<input id="q" class="search" placeholder="Search number, name or phone"><div class="row"><h2>${ttl}</h2><button class="b pri" data-act="new" data-id="${t}">+ New ${inv?'invoice':esc(T.lbl.toLowerCase())}</button></div><div id="lst"></div>`;
 const fill=()=>{const q=$('#q').value.toLowerCase();$('#lst').innerHTML=rowsHtml(db.docs.filter(d=>(inv?isInv(d.type):d.type===t)&&(d.no+(d.cu.company||'')+(d.cu.name||'')+(d.cu.phone||'')).toLowerCase().includes(q)).sort((a,b)=>(b.seq||0)-(a.seq||0)))};
 $('#q').oninput=fill;fill();
};

/* ---------- Document editor (quotation, invoice, bill, PO, proforma, delivery note, receipt) ---------- */
let ed=null;
const blank=t=>{
 const T=TYPES[t],dt=db.biz.defTax||'CS';
 return{id:uid(),type:t,date:today(),due:dueDef(t),clientId:'',cu:{},branch:'',rel:'',pri:isOrd(t)?(db.biz.defPri||'N'):'N',stage:isOrd(t)?STAGES[t][0]:'',trial:'',adv:0,keep:true,mlines:[],fu:{},tax:T.tax&&gstOn()?(dt==='N'?'CS':dt):'N',gm:db.biz.gstMode==='order'?'O':'I',gr:db.biz.gstMode==='order'?(db.biz.gstAll!=null&&db.biz.gstAll!==''?+db.biz.gstAll:gDef()):0,tpl:db.biz.defTpl||'1',ref:'',items:[],ship:0,ro:T.money&&t!=='RC'?1:0,notes:'',terms:T.items&&t!=='DN'?((db.terms.find(x=>x.def)||{}).text||''):'',status:isInv(t)?'Active':'Open',paid:0,amt:0,mode:'Cash',inv:'',invNo:'',note:'',applied:0,biz:snap()};
};
R.new=t=>{if(t==='INV'&&!gstOn())t='NB';if(!TYPES[t])return go('#/dash');ed=blank(t);editor()};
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
 const party=`<div class="card"><div class="row"><small>${T.pn}</small><button class="b sm" data-act="clientNew">+ New</button></div>
  <select data-chg="pickClient"><option value="">Select ${T.pn.toLowerCase()}\u2026</option>${db.clients.slice().sort((a,b)=>partyLabel(a).localeCompare(partyLabel(b))).map(c=>`<option value="${c.id}"${c.id===ed.clientId?' selected':''}>${esc(partyLabel(c))}</option>`).join('')}</select><div id="cu"></div>${brSel()}</div>`;
 const head=`<div class="card"><div class="g">
  <label>${T.n} no.<input disabled value="${isNew?'Given when you save':esc(ed.no)}"></label>
  </div></div>`;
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
 app.innerHTML=`<h2>${isNew?'New':'Edit'} ${T.n}</h2>${head}${party}${mid}<div class="card"><div class="g"><label>Date<input type="date" data-f="date" value="${esc(ed.date)}"></label>${T.due?`<label>${T.due}<input type="date" data-f="due" value="${esc(ed.due)}"></label>`:''}</div></div><div class="bar"><button class="b pri" data-act="saveDoc">Save</button><button class="b" data-act="edCancel">Cancel</button></div>`;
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
A.itemFind=q=>{
 q=String(q||'').toLowerCase().trim();const r=$('#i_res');if(!r)return;
 const L=itemList().sort((a,b)=>a.name.localeCompare(b.name));
 r.innerHTML=L.filter(x=>!q||x.name.toLowerCase().includes(q)).slice(0,q?12:40).map(x=>`<button class="chip" data-act="prodPick" data-id="${esc(x.key)}">${esc(x.name)} \u00B7 \u20B9${n2(x.rate)}</button>`).join('')||'<small>No match - type the name below to add a custom item</small>';
};
A.prodPick=k=>{A.prodFill(k);$('#i_res').innerHTML='';const q=$('#i_q');if(q)q.focus()};
A.itemEdit=i=>itemModal(+i);
A.itemDel=i=>{ed.items.splice(+i,1);drawItems()};
const itemModal=i=>{
 const T=TYPES[ed.type],it=i>=0?ed.items[i]:{n:'',h:'',u:'Nos',q:1,r:0,d:0,g:gDef()};
 modal(`<h3>${i>=0?'Edit':'Add'} item</h3><div class="g" style="margin-top:10px">
 <label class="w2">Item *<input id="i_n" value="${esc(it.n)}" placeholder="Pick from the list or type a new item" autocomplete="off"></label><div class="chips ibx w2" id="i_res"></div>
 <label>HSN/SAC<input id="i_h" value="${esc(it.h)}"></label><label>Unit<input id="i_u" value="${esc(it.u)}"></label>
 <label>Qty<input id="i_q" type="number" inputmode="decimal" value="${it.q}"></label>
 ${T.money?`<label>Price (\u20B9)<input id="i_r" type="number" inputmode="decimal" value="${it.r}"></label><label>Discount %<input id="i_d" type="number" inputmode="decimal" value="${it.d}"></label>`:''}
 ${T.money&&ed.tax!=='N'&&ed.gm!=='O'?`<label>GST %<select id="i_g">${sel(it.g,GR)}</select></label>`:''}
 ${i<0?'<label class="w2" style="flex-direction:row;align-items:center;gap:8px"><input id="i_s" type="checkbox" style="width:auto"> Save to products</label>':''}</div>
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="itemSave" data-id="${i}">Save item</button><button class="b" data-act="close">Cancel</button></div>`);
};
A.itemSave=i=>{
 i=+i;const old=i>=0?ed.items[i]:{g:0};
 const it={n:gv('i_n'),h:gv('i_h'),u:gv('i_u')||'Nos',q:+$('#i_q').value||0,r:$('#i_r')?+$('#i_r').value||0:0,d:$('#i_d')?+$('#i_d').value||0:0,g:$('#i_g')?+$('#i_g').value:old.g,dv:old.dv||0};
 if(!it.n)return toast('Enter item name',1);
 if(it.q<=0)return toast('Qty must be above 0',1);
 if(i>=0)ed.items[i]=it;else{
  ed.items.push(it);
  if($('#i_s')&&$('#i_s').checked&&!db.products.some(p=>p.name.toLowerCase()===it.n.toLowerCase())){db.products.push({id:uid(),name:it.n,hsn:it.h,unit:it.u,rate:it.r,gst:it.g});save()}
  else if($('#i_s')&&$('#i_s').checked)toast('Already in your items - not added twice')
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
 payFix(d,old);
 if(!old){
  if(t==='INV'&&SY_off())return toast('GST bills need internet, so the bill number is correct',1);
  assignNo(d);
  if(d.draft){ed._sv=1;const okn=await SY.numberNow(d);ed._sv=0;if(!okn)return toast('GST bill needs internet - connect and try again',1)}
 }
 d.applied=0;apply(d);
 if(isOrd(t)){saveWalkin(d);stockSwap(old,d)}
 if(old)db.docs[db.docs.findIndex(x=>x.id===d.id)]=d;else db.docs.push(d);
 if(save()){if(typeof DR!=='undefined')DR.drop(d.id);toast(`${TYPES[t].n} ${d.no} saved`);go('#/view/'+d.id)}
};

/* ---------- Order view: measurement cards, people list (bulk), quick actions ---------- */
let vp='';   /* '', 'bill' or 'slip' preview shown under an order */
const pplOf=d=>{const m=new Map();(d.mlines||[]).forEach((l,i)=>{const k=String(l.n||'').trim().toLowerCase()||'#'+i;if(!m.has(k))m.set(k,{name:l.std?l.i+' - Size '+l.sz:(l.n||l.i),ix:[]});m.get(k).ix.push(i)});return[...m.values()]};
const lnDone=l=>{if(l.std)return 1;const g=gOf(l),m=l.m||{};if(!Object.values(m).some(v=>String(v).trim()))return 0;return g?(g.fields.every(f=>!f.req||String(m[f.l]||'').trim())?1:0):1};
const mKeys=l=>{const g=gOf(l),m=l.m||{},f0=g?g.fields.map(f=>f.l):[];return[...f0.filter(k=>m[k]),...Object.keys(m).filter(k=>!f0.includes(k)&&m[k])]};
const msCard=(d,i,no)=>{
 const l=d.mlines[i],m=l.m||{},ks=mKeys(l),u=l.u==='cm'?' cm':'\u2033',as=(db.asg||[]).filter(x=>x.doc===d.id&&x.li===i);
 return `<div class="card"><div class="row" style="margin:0"><b>${no?no+'. ':''}${esc(d.type==='UO'||!l.n?l.i:l.n+' - '+l.i)}</b><span class="badge Open">\u00D7${l.q}</span></div>
 <small>${fabInfo(l)}${l.tl?' \u00B7 Tailor: '+esc(tlName(l.tl)):''}</small>
 ${l.std?`<div class="mvals"><div class="mv"><small>Size</small><b>${esc(l.sz)}</b></div></div>`:ks.length?`<div class="mvals">${ks.map(k=>`<div class="mv${l.lo&&l.lo[k]?' lo':''}"><small>${esc(k)}</small><b>${esc(m[k])}</b></div>`).join('')}</div><small>in ${l.u==='cm'?'centimetres':'inches'}</small>`:'<div class="pdt" style="margin:8px 0">No measurements yet</div>'}
 ${l.t?`<small>\u270E ${esc(l.t)}</small>`:''}
 ${as.length&&typeof labName==='function'?`<small>${as.map(x=>esc(x.role)+': '+esc(labName(x.lab))).join(' \u00B7 ')}</small>`:''}</div>`;
};
const actBar=(id,scope)=>`<div class="abar"><button class="b pri" data-act="vAsg" data-id="${id}">\uD83D\uDC77 Assign</button><button class="b" data-act="vCopy" data-id="${scope}">\uD83D\uDCCB Copy slip</button><button class="b pri2" data-act="vSlip" data-id="${scope}">\uD83D\uDCCF Share slip</button><button class="b" data-act="vMore" data-id="${id}">\u22EF More</button></div>`;
const slipText=(d,ix)=>{
 const L=['MEASUREMENT SLIP','Order '+d.no+' | Date '+fd(d.date),''];
 ix.forEach(i=>{const l=d.mlines[i],m=l.m||{};
  if(l.std){L.push(l.i+' - Size '+l.sz+' x'+l.q);L.push('');return}
  L.push((i+1)+'. '+(l.n?l.n+' - ':'')+l.i+(l.q>1?' x'+l.q:'')+(fabInfo(l)?' ('+fabInfo(l).replace(/&amp;/g,'&')+')':''));
  L.push(mKeys(l).map(k=>k+' '+m[k]+(l.lo&&l.lo[k]?' (loose)':'')).join(', ')||'No measurements');
  L.push('')});
 return L.join('\n').trim();
};
const cpFb=t=>{const x=document.createElement('textarea');x.value=t;x.style.cssText='position:fixed;opacity:0';document.body.appendChild(x);x.select();try{document.execCommand('copy');toast('Slip copied')}catch(e){toast('Could not copy',1)}x.remove()};
const copyTxt=t=>{try{if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(t).then(()=>toast('Slip copied'),()=>cpFb(t))}catch(e){}cpFb(t)};
const scopeIx=(d,g)=>g!==undefined&&g!==''?(pplOf(d)[+g]||{ix:[]}).ix:(d.mlines||[]).map((l,i)=>i);
A.vCopy=v=>{const [id,g]=String(v).split('~'),d=find(id);if(d)copyTxt(slipText(d,scopeIx(d,g)))};
A.vSlip=v=>{
 const [id,g]=String(v).split('~'),d=find(id);if(!d)return;
 if(g===undefined||g==='')return pdfGo(id,1,1);
 const P=pplOf(d)[+g];if(!P)return;
 return bundlePdf([slipSub(d,P.ix,P.name)],slipHtml,pdfName(d,1).replace('.pdf','-'+P.name.replace(/[^A-Za-z0-9]+/g,'-')+'.pdf'),1);
};
A.vAsg=id=>{const d=find(id);if(!d)return;if(typeof labOn==='function'&&labOn())return A.asgOrd(id);WS.q=d.no;WS.show='all';go('#/workshop')};
A.ordBack=t=>{OH.tab=t==='UO'?'UO':'OD';go('#/orders')};
A.person=v=>go('#/person/'+v);
A.vDo=v=>{const [a,id]=String(v).split('|');closeM();if(A[a])A[a](id)};
A.vBill=id=>{vp=vp==='bill'?'':'bill';R.view(id)};
A.vSlipPv=id=>{vp=vp==='slip'?'':'slip';R.view(id)};
A.vMore=id=>{
 const d=find(id);if(!d)return;
 const s=stOf(d),v=s!=='Void',ng=d.tax==='N',f=dlvInfo(d);
 const B=(a,l,c)=>`<button class="b${c?' '+c:''}" data-act="vDo" data-id="${a}|${id}">${l}</button>`;
 modal(`<h3>${esc(d.no)} \u00B7 more</h3><div class="mm">
 ${v&&bal(d)>0.005?B('pay','\uD83D\uDCB0 Receive money'):''}${v&&f.tot>0&&f.rem>0?B('toDN','\uD83D\uDE9A Deliver items'):''}${v?B('edit','\u270F\uFE0F Edit order'):''}
 ${B('sharePdf','\uD83D\uDCE4 Share bill PDF')}${B('savePdf','Download bill PDF')}${B('print','Print bill')}${B('share','Share as text')}${B('slipSave','Download slip PDF')}
 ${B('vBill',vp==='bill'?'Hide bill preview':'Preview bill')}${B('vSlipPv',vp==='slip'?'Hide slip preview':'Preview slip')}
 ${v&&!d.inv?B('convert',ng?'Make non-GST bill':'Make GST bill'):''}${v?B('void','Delete this order','del'):''}</div><div class="bar" style="margin-top:10px"><button class="b" data-act="close">Close</button></div>`);
};
const ordHead=d=>{
 const s=stOf(d),v=s!=='Void',c=d.cu||{};
 return `<div class="card"><b>${esc(c.company||c.name||'')}</b>${c.company&&c.name?` <small style="display:inline">${esc(c.name)}</small>`:''}
 <small>${[d.branch,c.phone,d.due?'Due '+fd(d.due):'',pcs(d)+' pcs'].filter(Boolean).map(esc).join(' \u00B7 ')}</small>
 ${v&&bal(d)>0.005?`<button class="b sm pri" style="margin-top:8px" data-act="pay" data-id="${d.id}">\uD83D\uDCB0 Receive money</button>`:''}</div>${payCard(d)}`;
};
const ordView=d=>{
 const id=d.id,s=stOf(d),v=s!=='Void',t=d.type,corp=t==='UO',ls=d.mlines||[];
 const body=corp?(()=>{const P=pplOf(d);return `${P.length>6?'<input id="pq" class="search" placeholder="Search name">':''}<h3 class="sec">${P.length} people \u00B7 ${pcs(d)} pieces</h3><div id="pl">${P.map((p,gi)=>{const L=p.ix.map(i=>ls[i]),dn=L.filter(lnDone).length,x=L[0];return `<div class="prs" data-act="person" data-id="${id}~${gi}" data-s="${esc((p.name+' '+L.map(l=>l.i).join(' ')).toLowerCase())}"><div><b>${esc(p.name)}</b><small>${L.map(l=>esc(l.i)+(l.q>1?' \u00D7'+l.q:'')).join(', ')}${[x.eid,x.dept].filter(Boolean).length?' \u00B7 '+[x.eid,x.dept].filter(Boolean).map(esc).join(' \u00B7 '):''}</small></div><div style="text-align:right">${(()=>{const ph=String(x.ph||'').replace(/[^\d+]/g,'');return ph&&TR.owner()?`<button class="b sm call" data-act="callTo" data-id="${ph}">\uD83D\uDCDE Call</button>`:''})()}<div class="${dn===L.length?'okt':'pdt'}">${dn===L.length?'\u2713 ':''}${dn}/${L.length} measured \u203A</div></div></div>`}).join('')||'<p class="mut">No people added yet</p>'}</div>`})()
  :`<h3 class="sec">${ls.length} garment${ls.length===1?'':'s'}</h3>${ls.map((l,i)=>msCard(d,i,ls.length>1?(i+1)+'/'+ls.length:'')).join('')||'<p class="mut">No garments</p>'}`;
 app.innerHTML=`<div class="vh"><button class="b sm" data-act="ordBack" data-id="${t}">\u2190 ${corp?'Bulk':'Retail'} orders</button><div class="vt"><b>${esc(d.no)}</b><span class="badge ${s}">${s}</span></div></div>
 ${ordHead(d)}
 ${v&&typeof TR!=='undefined'?TR.card(d):''}
 ${v?`<div class="card"><div class="row" style="margin:0"><b>Work stage</b><select data-chg="setStage" data-id="${id}" style="width:auto">${sel(d.stage,STAGES[t].map(x=>[x,x]))}</select></div>${d.trial?`<small>Trial date ${fd(d.trial)}</small>`:''}</div>`:''}
 ${body}
 ${actBar(id,id)}
 ${vp&&ls.length?`<div class="paper">${vp==='slip'?slipHtml(d):docHtml(d)}</div>`:''}`;
 const q=$('#pq');if(q)q.oninput=()=>{const x=q.value.toLowerCase();document.querySelectorAll('#pl .prs').forEach(r=>r.style.display=r.dataset.s.includes(x)?'':'none')};
 fit();
};
R.person=a=>{
 const [id,g]=String(a||'').split('~'),d=find(id),P=d&&pplOf(d)[+g];
 if(!P)return go(d?'#/view/'+id:'#/orders');
 const all=pplOf(d),x=d.mlines[P.ix[0]]||{},g0=+g;
 app.innerHTML=`<div class="vh"><button class="b sm" data-act="view" data-id="${id}">\u2190 ${esc(d.no)}</button><div class="vt"><b>${esc(P.name)}</b><small style="display:inline">${g0+1} of ${all.length}</small></div></div>
 <div class="card"><div class="row" style="margin:0"><b>${esc(d.cu.company||d.cu.name||'')}</b>${(()=>{const ph=String(x.ph||'').replace(/[^\d+]/g,'');return ph&&TR.owner()?`<button class="b sm call" data-act="callTo" data-id="${ph}">\uD83D\uDCDE Call ${esc(x.ph)}</button>`:''})()}</div><small>${[d.branch,x.eid,x.dept,x.des,d.due?'Due '+fd(d.due):''].filter(Boolean).map(esc).join(' \u00B7 ')}</small></div>
 ${P.ix.map((i,k)=>msCard(d,i,P.ix.length>1?(k+1)+'/'+P.ix.length:'')).join('')}
 ${actBar(id,id+'~'+g)}
 <div class="bar">${g0>0?`<button class="b" data-act="person" data-id="${id}~${g0-1}">\u2039 ${esc(all[g0-1].name)}</button>`:''}${g0<all.length-1?`<button class="b" data-act="person" data-id="${id}~${g0+1}">${esc(all[g0+1].name)} \u203A</button>`:''}</div>`;
};

/* ---------- Document view ---------- */
let viewId='',vs=0;
R.view=id=>{
 const d=find(id);if(!d)return go('#/dash');
 if(id!==viewId){vs=0;vp=''}
 viewId=id;
 if(isOrd(d.type))return ordView(d);
 const s=stOf(d),v=s!=='Void',t=d.type,od=isOrd(t),ng=d.tax==='N',f=dlvInfo(d);
 const links=[d.from&&'From '+d.from,d.ord&&'Order '+d.ord,(d.dn||[]).length&&'Delivery '+d.dn.join(', '),d.inv&&(t==='RC'?'':'Bill ')+d.inv].filter(Boolean).join(' \u00B7 ');
 const canDl=v&&['QT','PI','INV','NB','OD','UO'].includes(t)&&f.tot>0&&f.rem>0;
 app.innerHTML=`<div class="vh"><button class="b sm" data-act="list" data-id="${t}">\u2190 Back</button><div class="vt"><b>${esc(d.no)}</b><span class="badge ${s}">${s}</span></div></div>
 ${links?`<small style="margin-bottom:10px">${esc(links)}</small>`:''}
 <div class="big">
  <button class="b pri" data-act="sharePdf" data-id="${id}">\uD83D\uDCE4 Share PDF</button>
  ${od&&v&&labOn()?`<button class="b" data-act="asgOrd" data-id="${id}">\uD83D\uDC77 Assign work</button>`:''}
  ${od&&v?`<button class="b pri2" data-act="slipShare" data-id="${id}">\uD83D\uDCCF Send slip to tailor</button>`:''}
  ${canDl?`<button class="b" data-act="toDN" data-id="${id}">\uD83D\uDE9A Deliver items</button>`:''}
  ${v&&(isInv(t)?s!=='Paid':od&&bal(d)>0.005)?`<button class="b" data-act="pay" data-id="${id}">\uD83D\uDCB0 Receive money</button>`:''}
  ${v?`<button class="b" data-act="edit" data-id="${id}">\u270F\uFE0F Edit</button>`:''}
 </div>
 ${f.tot>0&&f.done>0&&t!=='DN'?`<div class="card"><div class="row" style="margin:0"><b>Delivered</b><span>${f.done} of ${f.tot}</span></div><div class="pbar"><i style="width:${Math.round(f.done/f.tot*100)}%"></i></div></div>`:''}
 ${payCard(d)}
 ${od&&v&&typeof TR!=='undefined'?TR.card(d):''}
 ${od&&v?`<div class="card"><div class="row" style="margin:0"><b>Work progress</b><select data-chg="setStage" data-id="${id}" style="width:auto">${sel(d.stage,STAGES[t].map(x=>[x,x]))}</select></div>${d.trial?`<small>Trial date ${fd(d.trial)}</small>`:''}</div>`:''}
 <details class="more"><summary>More options</summary>
  <div class="bar"><button class="b" data-act="savePdf" data-id="${id}">Download PDF</button><button class="b" data-act="print" data-id="${id}">Print</button><button class="b" data-act="share" data-id="${id}">Share as text</button></div>
  ${od?`<div class="bar"><button class="b" data-act="toggleSlip">${vs?'Show order':'Preview slip'}</button><button class="b" data-act="slipSave" data-id="${id}">Download slip</button></div>`:''}
  <div class="bar">${t==='QT'&&v&&!d.ord?`<button class="b" data-act="toOrder" data-id="${id}">Make an order</button>`:''}${(t==='QT'||t==='PI'||od)&&v&&!d.inv?`<button class="b" data-act="convert" data-id="${id}">${ng?'Make non-GST bill':'Make GST bill'}</button>`:''}${v?`<button class="b del" data-act="void" data-id="${id}">Delete this ${TYPES[t].lbl.toLowerCase()}</button>`:''}</div>
 </details>
 <div class="paper">${vs&&od?slipHtml(d):docHtml(d)}</div>`;
 fit();
};
A.toggleSlip=()=>{vs=!vs;vp=vp==='slip'?'':'slip';R.view(viewId)};
A.setTpl=v=>{const d=find(viewId);if(d){d.tpl=v;if(save()){closeM();R.view(viewId)}}};
A.share=id=>{
 const d=find(id),T=TYPES[d.type],c=d.type==='RC'?null:calc(d);
 const body=d.type==='RC'?`Received \u20B9${n2(d.amt)} from ${d.cu.company||d.cu.name} (${d.mode})`:`To: ${d.cu.company||d.cu.name}\n`+c.rows.map(r=>`${r.n} ${r.q}${T.money?' x '+r.r+' = '+n2(r.taxable):''}`).join('\n')+(T.money?`\nTotal: \u20B9${n2(c.g)}`:'');
 const t=`${(d.biz||{}).name||''}\n${T.n} ${d.no} (${fd(d.date)})\n${body}`;
 if(navigator.share)navigator.share({text:t}).catch(()=>{});
 else{if(navigator.clipboard)navigator.clipboard.writeText(t);toast('Copied')}
};
const mkRc=(i,a,mode)=>{const r=Object.assign(blank('RC'),{clientId:i.clientId,cu:clone(i.cu),tpl:i.tpl,amt:a,mode:mode||'Cash',inv:i.id,invNo:i.no});assignNo(r);apply(r);db.docs.push(r);return r};
A.pay=id=>{
 const i=find(id);if(isOrd(i.type))return payModal(i);
 const bal=Math.max(total(i)-(+i.paid||0),0);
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
 if(!confirm(`Delete ${d.no} completely? This cannot be undone.`))return;
 unapply(d);
 if(isOrd(d.type)){stockAdj(d.fu,1);d.fu={}}
 db.docs=db.docs.filter(x=>x.id!==id);
 if(db.asg)db.asg=db.asg.filter(x=>x.doc!==id);
 const sq=db.seq[d.type];   /* last number deleted (phone-only data): give it back so there is no gap */
 if(sq&&d.seq&&sq.next===d.seq+1&&!(typeof syOn==='function'&&syOn()))sq.next=d.seq;
 if(save()){toast(d.no+' deleted');go(isOrd(d.type)?'#/orders':'#/list/'+(d.type==='NB'?'INV':d.type))}
};
/* quotation / proforma / order -> invoice (GST) or non-GST bill (own series) */
A.convert=id=>{
 const q=find(id),t=q.tax==='N'?'NB':'INV';
 if(t==='INV'&&SY_off())return toast('GST bills need internet, so the bill number is correct',1);
 if(!confirm(`Create ${t==='NB'?'a non-GST bill':'an invoice'} from ${q.no}?`))return;
 const n=Object.assign(clone(q),{id:uid(),type:t,date:today(),due:'',status:'Active',paid:0,from:q.no,biz:snap()});
 ['inv','mlines','dn','ord','fu','pri','rel','stage','trial','adv','pays'].forEach(k=>delete n[k]);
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
const brChip=x=>`<span class="chip" data-br="${esc(x)}">${esc(x)} <b data-act="brDel" style="margin-left:6px;color:var(--er);cursor:pointer;padding:0 4px">\u2715</b></span>`;
const brList=()=>[...document.querySelectorAll('#c_bl [data-br]')].map(e=>e.dataset.br);
A.brAdd=()=>{
 const i=$('#c_bn'),n=i.value.trim();if(!n)return i.focus();
 if(brList().some(x=>x.toLowerCase()===n.toLowerCase())){toast('Branch already added',1);return}
 $('#c_bl').insertAdjacentHTML('beforeend',brChip(n));i.value='';i.focus();
};
A.brDel=(id,b)=>{const c=b&&b.closest('[data-br]');if(c)c.remove()};
const clientModal=(id,p)=>{
 pick=!!p;const c=db.clients.find(x=>x.id===id)||{};
 modal(`<h3>${id?'Edit':'New'} customer / client / vendor</h3>${CT.can()?'<button class="b" style="margin-top:10px" data-act="ctFill">\uD83D\uDCC7 Import from phone contacts</button>':''}<div class="g" style="margin-top:10px">
 <label>Name *<input id="c_name" value="${esc(c.name)}"></label><label>Company<input id="c_company" value="${esc(c.company)}"></label>
 <label>Phone<input id="c_phone" type="tel" value="${esc(c.phone)}"></label><label>GSTIN<input id="c_gstin" value="${esc(c.gstin)}"></label>
 <label>Email<input id="c_email" type="email" value="${esc(c.email)}"></label><label>State name &amp; code<input id="c_state" placeholder="KERALA - 32" value="${esc(c.state)}"></label>
 <label class="w2">Address<textarea id="c_addr" rows="2">${esc(c.addr)}</textarea></label>
 <div class="w2"><b style="font-size:14px">Branches (optional)</b><div class="row" style="margin:6px 0 0;gap:8px"><input id="c_bn" placeholder="Branch name" style="flex:1" autocomplete="off"><button class="b pri" type="button" data-act="brAdd">+ Add</button></div><div class="chips" id="c_bl" style="margin-top:8px">${(c.branches||[]).map(x=>brChip(x)).join('')}</div></div></div>
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="clientSave" data-id="${id||''}">Save</button><button class="b" data-act="close">Cancel</button>${id?`<button class="b del" data-act="clientDel" data-id="${id}">Delete</button>`:''}</div>`);
};
A.clientAdd=()=>clientModal('');
A.clientNew=()=>clientModal('',1);
A.clientEdit=id=>clientModal(id);
A.clientSave=id=>{
 const c={id:id||uid(),name:gv('c_name'),company:gv('c_company'),phone:gv('c_phone'),gstin:gv('c_gstin').toUpperCase(),email:gv('c_email'),state:gv('c_state'),addr:gv('c_addr'),branches:brList().concat(gv('c_bn')&&!brList().some(x=>x.toLowerCase()===gv('c_bn').toLowerCase())?[gv('c_bn')]:[])};
 if(!c.name&&!c.company)return toast('Name required',1);
 if(id)db.clients[db.clients.findIndex(x=>x.id===id)]=c;else db.clients.push(c);
 if(!save())return;
 closeM();
 if(pick&&ed){setClient(c);editor()}else render();
};
A.clientDel=id=>{if(confirm('Delete this customer? Existing documents keep their details.')){db.clients=db.clients.filter(c=>c.id!==id);if(save()){closeM();render()}}};

/* ---------- Products ---------- */
const prodModal=id=>{
 const p=db.products.find(x=>x.id===id)||{unit:'Nos',gst:gDef()};
 modal(`<h3>${id?'Edit':'New'} product</h3><div class="g" style="margin-top:10px">
 <label class="w2">Name *<input id="p_name" value="${esc(p.name)}"></label>
 <label>HSN/SAC<input id="p_hsn" value="${esc(p.hsn)}"></label><label>Unit<input id="p_unit" value="${esc(p.unit)}"></label>
 <label>Price (\u20B9)<input id="p_rate" type="number" inputmode="decimal" value="${p.rate||''}"></label>
 <label>GST %<select id="p_gst">${sel(p.gst,GR)}</select></label></div>
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="prodSave" data-id="${id||''}">Save</button><button class="b" data-act="close">Cancel</button>${id&&!p._cat?`<button class="b del" data-act="prodDel" data-id="${id}">Delete</button>`:''}</div>`);
};
A.prodAdd=()=>prodModal('');
A.prodEdit=id=>prodModal(id);
A.prodSave=id=>{
 const sh=id&&db.products.find(x=>x.id===id&&x._cat),oldP=db.products.find(x=>x.id===id)||{};
 const p={id:sh?'o'+uid():(id||uid()),name:gv('p_name'),hsn:gv('p_hsn'),unit:gv('p_unit')||'Nos',rate:+$('#p_rate').value||0,gst:+$('#p_gst').value};
 if(sh)p.ovr=id;else if(oldP.ovr)p.ovr=oldP.ovr;
 if(!p.name)return toast('Name required',1);
 if(visA(db.products).some(x=>x.id!==id&&x.id!==p.id&&String(x.name).trim().toLowerCase()===p.name.trim().toLowerCase()))return toast('This item already exists - pick it instead',1);
 if(sh){db.products.push(p);hideShared(id)}else if(id)db.products[db.products.findIndex(x=>x.id===id)]=p;else db.products.push(p);
 if(save()){closeM();render()}
};
A.prodDel=id=>{if(confirm('Delete this product?')){const x=db.products.find(p=>p.id===id);if(x&&x.ovr)unhideShared(x.ovr);db.products=db.products.filter(p=>p.id!==id);if(save()){closeM();render()}}};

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

A.logo=(v,el)=>{const f=el.files[0];if(f)resize(f,200,u=>{db.biz.logo=u;if(save())render()})};
A.sign=(v,el)=>{const f=el.files[0];if(f)resize(f,240,u=>{db.biz.sign=u;if(save())render()})};
A.rmLogo=()=>{delete db.biz.logo;if(save())render()};
A.rmSign=()=>{delete db.biz.sign;if(save())render()};
A.export=()=>{NT.bk();dl(new Blob([JSON.stringify(db)],{type:'application/json'}),'tailorbill-backup-'+today()+'.json')};
A.shareBackup=()=>{NT.bk();shareFile(new Blob([JSON.stringify(db)],{type:'application/json'}),'tailorbill-backup-'+today()+'.json','application/json',1)};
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
