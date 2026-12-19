'use strict';
/* =====================================================================
   Money - part payments on orders and bills, expenses, monthly summary.
   Loaded after hub.js. Order payments live in d.pays[]; d.adv is their sum
   (kept so older code and reports keep working). Bill payments are receipts.
   ===================================================================== */
const D2=n=>'\u20B9'+n2(n);
const inMonth=(s,ym)=>String(s||'').startsWith(ym);

/* ---------- Payments on one order / bill ---------- */
const payCard=d=>{
 if(!(isInv(d.type)||isOrd(d.type))||d.status==='Void')return '';
 const od=isOrd(d.type),g=total(d),got=od?paySum(d):(+d.paid||0),b=Math.max(g-got,0),rows=payRows(d);
 return `<div class="card"><div class="row" style="margin:0"><b>Payments</b><span${b>0.005?' class="wn"':''}>${b>0.005?'Balance '+D2(b):'Fully paid'}</span></div>
 <small>Total ${D2(g)} \u00B7 Received ${D2(got)}</small>
 ${rows.length?rows.map(r=>`<div class="pr"><div><b>${D2(r.amt)}</b><small>${fd(r.date)} \u00B7 ${esc(r.mode||'')}${r.note?' \u00B7 '+esc(r.note):''}</small></div>${od?`<button class="b sm" data-act="payEdit" data-id="${d.id}" data-p="${r.id}">Edit</button>`:r.rc?`<button class="b sm del" data-act="void" data-id="${r.id}">Void</button>`:''}</div>`).join(''):'<small>No payment received yet.</small>'}</div>`;
};
const payModal=(d,cur)=>{
 const b=Math.max(total(d)-paySum(d)+(cur?+cur.amt:0),0);
 modal(`<h3>${cur?'Edit payment':'Receive money'}</h3><p class="mut">${esc(d.no)} \u00B7 Balance ${D2(b)}</p>
 <div class="g"><label>Amount (\u20B9)<input id="py_a" type="number" inputmode="decimal" value="${(cur?+cur.amt:b).toFixed(2)}"></label><label>Paid by<select id="py_m">${sel(cur?cur.mode:'Cash',MODES)}</select></label>
 <label>Date<input id="py_d" type="date" value="${cur?cur.date:today()}"></label><label>Note (optional)<input id="py_n" value="${esc(cur?cur.note||'':'')}" placeholder="e.g. 2nd instalment"></label></div>
 <div class="bar"><button class="b pri" data-act="opayGo" data-id="${d.id}" data-p="${cur?cur.id:''}">Save</button>${cur?`<button class="b del" data-act="payDel" data-id="${d.id}" data-p="${cur.id}">Delete</button>`:''}<button class="b" data-act="close">Cancel</button></div>`);
};
A.opayGo=(id,bt)=>{
 const d=find(id),pid=bt.dataset.p,a=Math.round((+$('#py_a').value||0)*100)/100;
 payInit(d);d.pays=d.pays||[];
 const cur=pid?d.pays.find(x=>x.id===pid):null,b=Math.max(total(d)-paySum(d)+(cur?+cur.amt:0),0);
 if(!(a>0))return toast('Enter the amount',1);
 if(a>b+0.005)return toast('Only '+D2(b)+' is due',1);
 const rec={id:cur?cur.id:uid(),date:$('#py_d').value||today(),amt:a,mode:$('#py_m').value,note:$('#py_n').value.trim()};
 if(cur)Object.assign(cur,rec);else d.pays.push(rec);
 paySet(d);
 if(save()){closeM();toast('Payment saved');render()}
};
A.payEdit=(id,bt)=>{const d=find(id);payModal(d,(d.pays||[]).find(x=>x.id===bt.dataset.p))};
A.payDel=(id,bt)=>{
 if(!confirm('Delete this payment?'))return;
 const d=find(id);d.pays=(d.pays||[]).filter(x=>x.id!==bt.dataset.p);paySet(d);
 if(save()){closeM();toast('Payment deleted');render()}
};
/* applied when an order is saved: the form's Advance only creates the first payment */
const payFix=(d,old)=>{
 if(!isOrd(d.type))return;
 d.pays=clone((old&&old.pays)||[]);
 if(!d.pays.length&&+d.adv>0)d.pays.push({id:uid(),date:today(),amt:+d.adv,mode:d.advM||'Cash',note:'Advance'});
 delete d.advM;paySet(d);
};

/* ---------- Expenses ---------- */
const EXC=['Fabric purchase','Rent','Labour / salary','Transport','Electricity','Supplies','Other'];
const expCats=()=>{const s=new Set(EXC);(db.exps||[]).forEach(x=>x.cat&&s.add(x.cat));return[...s]};
const EX={m:today().slice(0,7)};
const sumBy=(L,f)=>{const m={};L.forEach(x=>{const k=f(x)||'Other';m[k]=(m[k]||0)+(+x.amt||0)});return Object.entries(m).sort((a,b)=>b[1]-a[1])};
const monthBar=()=>`<label>Month<input type="month" value="${EX.m}" data-chg="exMonth"></label>`;
A.exMonth=v=>{EX.m=v||today().slice(0,7);render()};
R.expenses=()=>{
 const L=(db.exps||[]).filter(x=>inMonth(x.date,EX.m)).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0),tot=L.reduce((s,x)=>s+(+x.amt||0),0);
 app.innerHTML=`<div class="row"><h2>Expenses</h2><button class="b pri" data-act="expAdd">+ Add</button></div>${monthBar()}
 <div class="sum two"><div><b>${rupee(tot)}</b><small>Spent</small></div><div><b>${L.length}</b><small>Entries</small></div></div>
 ${L.length?`<h3 class="sec">By category</h3><div class="card">${sumBy(L,x=>x.cat).map(([k,v])=>`<div class="row" style="margin:4px 0"><span>${esc(k)}</span><b>${D2(v)}</b></div>`).join('')}</div>
 <h3 class="sec">Entries</h3>${L.map(x=>`<div class="li" data-act="expEdit" data-id="${x.id}"><div><b>${esc(x.cat)}</b><small>${fd(x.date)} \u00B7 ${esc(x.mode||'')}${x.vendor?' \u00B7 '+esc(x.vendor):''}${x.note?' \u00B7 '+esc(x.note):''}</small></div><b>${D2(x.amt)}</b></div>`).join('')}`
 :'<div class="empty"><span>\uD83E\uDDFE</span><b>No expenses this month</b><small>Tap + Add to record fabric, rent, salary and other spending.</small></div>'}`;
};
const expModal=x=>{
 modal(`<h3>${x?'Edit expense':'Add expense'}</h3><div class="g">
 <label>Date<input id="ex_d" type="date" value="${x?x.date:today()}"></label><label>Amount (\u20B9)<input id="ex_a" type="number" inputmode="decimal" value="${x?x.amt:''}"></label>
 <label>Category<input id="ex_c" list="ex_cl" value="${esc(x?x.cat:'')}" placeholder="Pick or type new"><datalist id="ex_cl">${expCats().map(c=>`<option value="${esc(c)}">`).join('')}</datalist></label>
 <label>Paid by<select id="ex_m">${sel(x?x.mode:'Cash',MODES)}</select></label>
 <label class="w2">Paid to (optional)<input id="ex_v" value="${esc(x?x.vendor||'':'')}"></label><label class="w2">Note (optional)<input id="ex_n" value="${esc(x?x.note||'':'')}"></label></div>
 <div class="bar"><button class="b pri" data-act="expSave" data-id="${x?x.id:''}">Save</button>${x?`<button class="b del" data-act="expDel" data-id="${x.id}">Delete</button>`:''}<button class="b" data-act="close">Cancel</button></div>`);
};
A.expAdd=()=>expModal(null);
A.expEdit=id=>expModal((db.exps||[]).find(x=>x.id===id));
A.expSave=id=>{
 const a=Math.round((+$('#ex_a').value||0)*100)/100,cat=$('#ex_c').value.trim();
 if(!(a>0))return toast('Enter the amount',1);
 if(!cat)return toast('Choose a category',1);
 db.exps=db.exps||[];
 const rec={id:id||uid(),date:$('#ex_d').value||today(),amt:a,cat,mode:$('#ex_m').value,vendor:$('#ex_v').value.trim(),note:$('#ex_n').value.trim()};
 const i=db.exps.findIndex(x=>x.id===rec.id);if(i<0)db.exps.push(rec);else db.exps[i]=rec;
 if(save()){closeM();toast('Expense saved');render()}
};
A.expDel=id=>{
 if(!confirm('Delete this expense?'))return;
 db.exps=(db.exps||[]).filter(x=>x.id!==id);
 if(save()){closeM();toast('Expense deleted');render()}
};

/* ---------- Money summary: received - spent for a month ---------- */
R.money=()=>{
 const ym=EX.m,inc=payIn(ym+'-01',ym+'-31').sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0),got=inc.reduce((s,x)=>s+x.amt,0);
 const ex=(db.exps||[]).filter(x=>inMonth(x.date,ym)),spent=ex.reduce((s,x)=>s+(+x.amt||0),0),net=got-spent;
 const live=db.docs.filter(d=>d.status!=='Void'),billed=live.filter(d=>isInv(d.type)&&inMonth(d.date,ym)).reduce((s,d)=>s+total(d),0);
 const out=live.filter(d=>isInv(d.type)).reduce((s,d)=>s+bal(d),0)+live.filter(d=>isOrd(d.type)&&d.status==='Open').reduce((s,d)=>s+bal(d),0);
 app.innerHTML=`<h2>Money</h2>${monthBar()}
 <div class="sum"><div><b>${rupee(got)}</b><small>Received</small></div><div><b>${rupee(spent)}</b><small>Spent</small></div><div><b${net<0?' class="warn"':''}>${rupee(net)}</b><small>Net</small></div></div>
 <div class="sum two" style="margin-top:10px"><div><b>${rupee(billed)}</b><small>Billed</small></div><div><b${out?' class="warn"':''}>${rupee(out)}</b><small>Still to collect</small></div></div>
 <h3 class="sec">Received by mode</h3><div class="card">${inc.length?sumBy(inc,x=>x.mode).map(([k,v])=>`<div class="row" style="margin:4px 0"><span>${esc(k)}</span><b>${D2(v)}</b></div>`).join(''):'<small>Nothing received this month.</small>'}</div>
 <h3 class="sec">Spent by category</h3><div class="card">${ex.length?sumBy(ex,x=>x.cat).map(([k,v])=>`<div class="row" style="margin:4px 0"><span>${esc(k)}</span><b>${D2(v)}</b></div>`).join(''):'<small>No expenses this month.</small>'}</div>
 ${inc.length?`<h3 class="sec">Payments received</h3>${inc.map(x=>`<div class="li" data-act="view" data-id="${x.id}"><div><b>${esc(x.who||x.no)}</b><small>${fd(x.date)} \u00B7 ${esc(x.mode||'')} \u00B7 ${esc(x.no)}</small></div><b>${D2(x.amt)}</b></div>`).join('')}`:''}`;
};
