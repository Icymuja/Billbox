'use strict';
/* =====================================================================
   Labour (owner side): roles, people, assignments, check & verify, work sheets.
   Switched on per account by the admin (CL.labOn). Loaded after money.js.
   Labour people are db.tailors (extra fields role / rate / off); assignments are db.asg.
   Assignment: {id, doc, li, pcs, lab, role, st:'A'|'D'|'V', at, dAt, vAt, note}
   ===================================================================== */
const labOn=()=>typeof CL!=='undefined'&&!!CL.labOn&&CL.labOn();
const ROLES0=['Cutter','Tailor','Embroidery','Ironing','Packing','Helper'];
const roles=()=>{const r=db.biz.roles;return Array.isArray(r)&&r.length?r:ROLES0};
const labName=id=>{const t=db.tailors.find(x=>x.id===id);return t?t.name:'(removed)'};
const lnTitle=(d,l)=>(d.type==='UO'&&l.n?l.n+' - ':'')+l.i+(l.f?' ('+l.f+')':'');
const labOpen=id=>db.asg.filter(a=>a.lab===id&&a.st!=='V').reduce((s,a)=>s+(+a.pcs||0),0);
const roleLeft=(d,li,role)=>Math.max((+d.mlines[li].q||0)-db.asg.filter(a=>a.doc===d.id&&a.li===li&&a.role===role).reduce((s,a)=>s+(+a.pcs||0),0),0);
const STI={A:'\u23F3',D:'\u2714\uFE0F',V:'\u2705'};

/* ---------- Roles and people ---------- */
A.roleAdd=()=>{
 const v=gv('rl_n');if(!v)return toast('Type a role name',1);
 const r=roles();if(r.some(x=>x.toLowerCase()===v.toLowerCase()))return toast('Role already exists',1);
 db.biz.roles=r.concat(v);if(save())render();
};
A.roleDel=id=>{
 if(db.tailors.some(t=>t.role===id))return toast('Some labour has this role - change them first',1);
 if(roles().length<2)return toast('Keep at least one role',1);
 db.biz.roles=roles().filter(x=>x!==id);if(save())render();
};
const labPage=()=>{
 app.innerHTML=`<div class="row"><h2>Labour</h2><button class="b pri" data-act="tlAdd">+ Add</button></div>
 <p class="mut">Add people with a role. Assign order pieces to them from Assignments.</p>
 <div class="card"><h3>Roles</h3><div class="chips">${roles().map(r=>`<span class="chip">${esc(r)}<b data-act="roleDel" data-id="${esc(r)}">\u00D7</b></span>`).join('')}</div>
 <div class="g"><label class="w2">New role<input id="rl_n" placeholder="e.g. Button fixer"></label></div><button class="b sm" data-act="roleAdd" style="margin-top:8px">Add role</button></div>
 ${db.tailors.map(t=>`<div class="li" data-act="tlEdit" data-id="${t.id}"><div><b>${esc(t.name)}</b> ${t.role?`<span class="badge Open">${esc(t.role)}</span>`:''}${t.off?' <span class="tg">Inactive</span>':''}<small>${[t.phone?esc(t.phone):'',t.rate?'\u20B9'+n2(t.rate)+' / pc':''].filter(Boolean).join(' \u00B7 ')}</small></div><div class="r"><b>${labOpen(t.id)+pending(t.id)}</b><small>pcs open</small></div></div>`).join('')||'<p class="mut">No labour yet</p>'}`;
};
const labModal=id=>{
 const t=db.tailors.find(x=>x.id===id)||{};
 modal(`<h3>${id?'Edit':'New'} labour</h3><div class="g" style="margin-top:10px"><label class="w2">Name *<input id="t_n" value="${esc(t.name)}"></label><label>Phone<input id="t_p" type="tel" value="${esc(t.phone)}"></label>
 <label>Role<select id="t_r">${sel(t.role||roles()[0],roles().map(x=>[x,x]))}</select></label><label>Rate per piece (\u20B9)<input id="t_rt" type="number" inputmode="decimal" value="${t.rate||''}"></label>
 <label class="chk w2"><input type="checkbox" id="t_off"${t.off?' checked':''}><span>Inactive (hide from new assignments)</span></label></div>
 <div class="card"><b>Screens this person can use</b><p class="mut">Switch on what they see after logging in.</p><div class="g">${FEATS.map(f=>`<label class="chk"><input type="checkbox" id="ft_${f[0]}"${featOf(t).includes(f[0])?' checked':''}><span>${f[1]}</span></label>`).join('')}</div></div>
 ${id?labMoney(t):''}
 ${typeof LB!=='undefined'?LB.card(Object.assign({id:id},t)):''}
 <div class="bar" style="margin-top:12px"><button class="b pri" data-act="tlSave" data-id="${id||''}">Save</button><button class="b" data-act="close">Cancel</button>${id?`<button class="b del" data-act="tlDel" data-id="${id}">Delete</button>`:''}</div>`);
};
{
 const oR=R.tailors,oAdd=A.tlAdd,oEd=A.tlEdit,oSave=A.tlSave,oDel=A.tlDel;
 R.tailors=()=>labOn()?labPage():oR();
 A.tlAdd=()=>labOn()?labModal(''):oAdd();
 A.tlEdit=id=>labOn()?labModal(id):oEd(id);
 A.tlSave=id=>{
  if(!labOn())return oSave(id);
  const old=db.tailors.find(x=>x.id===id)||{},t=Object.assign({},old,{id:id||uid(),name:gv('t_n'),phone:gv('t_p'),role:$('#t_r').value,rate:+$('#t_rt').value||0,off:$('#t_off').checked?1:0,feat:FEATS.filter(f=>$('#ft_'+f[0])&&$('#ft_'+f[0]).checked).map(f=>f[0]).join(',')});
  if(!t.name)return toast('Name required',1);
  if(id)db.tailors[db.tailors.findIndex(x=>x.id===id)]=t;else db.tailors.push(t);
  if(save()){closeM();render()}
 };
 A.tlDel=id=>{
  if(labOn()&&db.asg.some(a=>a.lab===id&&a.st!=='V'))return toast('Has open assignments - finish or remove them first',1);
  oDel(id);
 };
}

/* ---------- Assign ---------- */
const ASM={id:'',li:'all'};
const labOpts=role=>{
 const L=db.tailors.filter(t=>!t.off).sort((a,b)=>(b.role===role)-(a.role===role)||a.name.localeCompare(b.name));
 return L.length?L.map(t=>`<option value="${t.id}">${esc(t.name)} \u00B7 ${esc(t.role||'')}</option>`).join(''):'<option value="">Add labour first</option>';
};
A.asgNew=(id,b)=>{
 const d=find(id);if(!d&&b.dataset.l!=='g')return;
 if(!db.tailors.length)return toast('Add labour first (Orders \u203A Labour)',1);
 ASM.id=id;ASM.li=b.dataset.l;const r=roles()[0],grp=ASM.li==='g',one=!grp&&ASM.li!=='all',l=one?d.mlines[+ASM.li]:null;
 modal(`<h3>Assign work</h3><p class="mut">${grp?'All '+esc(AS.gt||'garment')+' lines (filtered orders)':esc(d.no)+' \u00B7 '+(one?esc(lnTitle(d,l))+' \u00D7'+l.q:'all lines')}</p>
 <div class="g"><label>Role<select id="as_r" data-chg="asRole">${sel(r,roles().map(x=>[x,x]))}</select></label><label>Labour<select id="as_l">${labOpts(r)}</select></label>
 ${one?`<label>Pieces<input id="as_p" type="number" inputmode="numeric" value="${roleLeft(d,+ASM.li,r)}"></label>`:''}<label class="w2">Note (optional)<input id="as_n"></label><label class="chk w2"><input type="checkbox" id="as_alt"><span>Alteration / rework</span></label></div>
 <p class="mut">${one?'Part of the pieces can go to one person and the rest to another.':'Every line gets its remaining pieces for this role.'}</p>
 <div class="bar"><button class="b pri" data-act="asgGo">Assign</button><button class="b" data-act="close">Cancel</button></div>`);
};
A.asRole=v=>{
 const d=find(ASM.id);$('#as_l').innerHTML=labOpts(v);
 if($('#as_p')&&d)$('#as_p').value=roleLeft(d,+ASM.li,v);
};
A.asgGo=()=>{
 const role=$('#as_r').value,lab=$('#as_l').value,note=gv('as_n');
 if(ASM.li==='g'){
  if(!lab)return toast('Choose labour',1);
  let n=0;
  for(const x of asTargets()){const left=roleLeft(x.d,x.i,role);if(left<=0)continue;db.asg.push({id:uid(),doc:x.d.id,li:x.i,pcs:left,lab,role,st:'A',at:today(),note,rt:+((db.tailors.find(z=>z.id===lab)||{}).rate)||0,alt:$('#as_alt').checked?1:0});n++}
  if(!n)return toast('Nothing left to assign for this role',1);
  if(save()){closeM();toast(n+' assignment'+(n>1?'s':'')+' created');render()}
  return;
 }
 const d=find(ASM.id);
 if(!d||!lab)return toast('Choose labour',1);
 const idx=ASM.li==='all'?d.mlines.map((l,i)=>i):[+ASM.li];let n=0;
 for(const i of idx){
  const left=roleLeft(d,i,role),want=ASM.li==='all'?left:+$('#as_p').value||0;
  if(want<=0)continue;
  if(want>left)return toast(`Only ${left} piece(s) left for ${role}`,1);
  db.asg.push({id:uid(),doc:d.id,li:i,pcs:want,lab,role,st:'A',at:today(),note,rt:+((db.tailors.find(z=>z.id===lab)||{}).rate)||0,alt:$('#as_alt').checked?1:0});n++;
 }
 if(!n)return toast('Nothing left to assign for this role',1);
 if(save()){closeM();toast(n+' assignment'+(n>1?'s':'')+' created');render()}
};
A.asgOrd=id=>{const d=find(id);AS.q=d?d.no:'';AS.tab='ord';go('#/assign/ord')};

/* ---------- Status changes ---------- */
const ordCheck=d=>{
 if(!d||d.status!=='Open'||!(d.mlines||[]).length)return false;
 const mine=db.asg.filter(a=>a.doc===d.id);
 if(!mine.length||mine.some(a=>a.st!=='V'))return false;
 const rs=[...new Set(mine.map(a=>a.role))];
 if(!d.mlines.every((l,i)=>rs.some(r=>mine.filter(a=>a.li===i&&a.role===r).reduce((s,a)=>s+a.pcs,0)>=l.q)))return false;
 const before=d.stage;d.mlines.forEach(l=>{l.cut=1;l.sti=1});autoStage(d);return d.stage!==before;
};
const asgVerify=ids=>{
 const docs=new Set();
 ids.forEach(id=>{const a=db.asg.find(x=>x.id===id);if(a&&a.st==='D'){a.st='V';a.vAt=today();docs.add(a.doc)}});
 let rdy=0;docs.forEach(i=>{if(ordCheck(find(i)))rdy++});
 return rdy;
};
A.asgDone=id=>{const a=db.asg.find(x=>x.id===id);if(!a)return;a.st='D';a.dAt=today();if(save())render()};
A.asgVer=id=>{const r=asgVerify([id]);if(save()){toast(r?'Verified - order is complete':'Verified');render()}};
A.asgVerAll=()=>{
 const ids=db.asg.filter(a=>a.st==='D'&&activeOrd(a)).map(a=>a.id);if(!ids.length)return;
 if(!confirm('Verify all '+ids.length+' completed assignment(s)?'))return;
 const r=asgVerify(ids);if(save()){toast('Verified'+(r?' - '+r+' order(s) complete':''));render()}
};
A.asgUndo=id=>{const a=db.asg.find(x=>x.id===id);if(!a)return;a.st='D';delete a.vAt;if(save())render()};
A.asgDel=id=>{if(!confirm('Remove this assignment?'))return;db.asg=db.asg.filter(a=>a.id!==id);if(save())render()};
A.asgBack=id=>modal(`<h3>Send back</h3><p class="mut">The work returns to the labourer's open list.</p><div class="g"><label class="w2">Reason<input id="sb_n" placeholder="e.g. loose stitching on collar"></label></div><div class="bar"><button class="b pri" data-act="asgBackGo" data-id="${id}">Send back</button><button class="b" data-act="close">Cancel</button></div>`);
A.asgBackGo=id=>{const a=db.asg.find(x=>x.id===id);if(!a)return;a.st='A';a.note=gv('sb_n')||a.note||'';delete a.dAt;if(save()){closeM();render()}};

/* ---------- Assignments board ---------- */
/* ---------- per-labour screens (what the labourer sees on their phone) ---------- */
const FEATS=[['jobs','New job orders'],['ms','See measurements'],['alt','Alterations'],['done','Completed work'],['earn','Total earnings'],['pay','Payments & pending']];
const FDEF='jobs,ms,done';
const featOf=t=>String(t&&t.feat!=null?t.feat:FDEF).split(',').filter(Boolean);
const rateOf=(a,t)=>a.rt!=null?+a.rt||0:+((t||{}).rate)||0;
const labEarn=t=>db.asg.filter(a=>a.lab===t.id&&a.st==='V').reduce((s,a)=>s+(+a.pcs||0)*rateOf(a,t),0);
const labPaid=t=>(db.lpay||[]).filter(p=>p.lab===t.id).reduce((s,p)=>s+(+p.amt||0),0);
const labPays=t=>(db.lpay||[]).filter(p=>p.lab===t.id).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.id||'').localeCompare(a.id||''));
const labMoney=t=>{
 const e=labEarn(t),p=labPaid(t),pays=labPays(t).slice(0,5);
 return `<div class="card"><b>Earnings &amp; payments</b><div class="sum"><div><b>\u20B9${n2(e)}</b><small>Earned (verified)</small></div><div><b>\u20B9${n2(p)}</b><small>Paid</small></div><div><b class="${e-p>0.005?'warn':''}">\u20B9${n2(e-p)}</b><small>Pending</small></div></div>
 ${pays.map(x=>`<div class="row" style="margin:6px 0 0"><small>${fd(x.date)} \u00B7 ${esc(x.kind||'Payment')}${x.note?' \u00B7 '+esc(x.note):''}</small><span>\u20B9${n2(x.amt)} <button class="b sm del" data-act="lpDel" data-id="${x.id}" data-t="${t.id}">\u2715</button></span></div>`).join('')}
 <div class="bar" style="margin-top:8px"><button class="b sm pri" data-act="lpAdd" data-id="${t.id}">+ Payment / advance</button></div></div>`;
};
A.lpAdd=id=>{
 const t=db.tailors.find(x=>x.id===id);if(!t)return;
 modal(`<h3>Pay ${esc(t.name)}</h3><p class="mut">Pending now: \u20B9${n2(labEarn(t)-labPaid(t))}</p><div class="g"><label>Amount (\u20B9)<input id="lp_a" type="number" inputmode="decimal"></label><label>Date<input id="lp_d" type="date" value="${today()}"></label>
 <label>Type<select id="lp_k">${sel('Payment',['Payment','Advance'].map(x=>[x,x]))}</select></label><label>Note<input id="lp_n"></label></div>
 <div class="bar"><button class="b pri" data-act="lpSave" data-id="${id}">Save</button><button class="b" data-act="labBack" data-id="${id}">Cancel</button></div>`);
};
A.labBack=id=>labModal(id);
A.lpSave=id=>{
 const a=+$('#lp_a').value;if(!(a>0))return toast('Enter the amount',1);
 db.lpay=db.lpay||[];db.lpay.push({id:uid(),lab:id,date:$('#lp_d').value||today(),amt:a,kind:$('#lp_k').value,note:gv('lp_n')});
 if(save()){toast('Saved');labModal(id)}
};
A.lpDel=(id,b)=>{if(!confirm('Remove this payment?'))return;db.lpay=(db.lpay||[]).filter(p=>p.id!==id);if(save())labModal(b.dataset.t)};
const AS={tab:'ord',q:'',gt:''};
const asOpen=()=>{const q=AS.q.trim().toLowerCase();return db.docs.filter(d=>isOrd(d.type)&&d.status==='Open'&&(d.mlines||[]).length&&(!q||(d.no+' '+(d.cu.company||'')+' '+(d.cu.name||'')).toLowerCase().includes(q))).sort((a,b)=>(a.due||'9').localeCompare(b.due||'9')||a.no.localeCompare(b.no))};
const asGarNames=()=>[...new Set(asOpen().flatMap(d=>d.mlines.map(l=>l.i)).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
const asTargets=()=>asOpen().flatMap(d=>d.mlines.map((l,i)=>({d,l,i})).filter(x=>!AS.gt||x.l.i===AS.gt));
A.asGt=id=>{AS.gt=id==='-'?'':id;R.assign()};
const activeOrd=a=>{const d=find(a.doc);return !!d&&d.status!=='Void'};
const asgLine=a=>{const d=find(a.doc),l=d&&d.mlines[a.li];return d&&l?{d,l}:null};
const asgRow=(a,btns,who)=>{
 const x=asgLine(a);if(!x)return '';
 return `<div class="asr"><div class="row" style="margin:0"><b>${esc(x.d.no)} \u00B7 ${esc(lnTitle(x.d,x.l))}</b><b>\u00D7${a.pcs}</b></div>
 <small>${who?esc(labName(a.lab))+' \u00B7 ':''}${esc(a.role)}${x.d.due?' \u00B7 due '+fd(x.d.due):''}${a.st==='A'&&x.d.due&&x.d.due<today()?' <b style="color:#b91c1c">\u00B7 OVERDUE</b>':''}${a.st==='A'?(LB.base&&LB.base[a.id]?' \u00B7 \uD83D\uDCE4 sent':' \u00B7 \u23F3 not sent yet'):''}${a.dAt&&a.st!=='A'?' \u00B7 done '+fd(a.dAt):''}${a.vAt?' \u00B7 verified '+fd(a.vAt):''}</small>${a.note?`<small>Note: ${esc(a.note)}</small>`:''}<div class="bar" style="margin-top:6px">${btns}</div></div>`;
};
const asTabs=()=>{
 const n=s=>db.asg.filter(a=>a.st===s&&activeOrd(a)).length;
 return flRow([['ord','Orders'],['work','In progress'],['chk','To check'],['ver','Verified']],AS.tab,'asTab',k=>k==='ord'?db.docs.filter(d=>isOrd(d.type)&&d.status==='Open').length:n({work:'A',chk:'D',ver:'V'}[k]));
};
A.asTab=k=>{AS.tab=k;go('#/assign/'+k)};
R.assign=a=>{
 if(!labOn()){go('#/orders');return}
 if(a&&['ord','work','chk','ver'].includes(a))AS.tab=a;
 let body='';
 if(AS.tab==='ord'){
  const gn=asGarNames();if(AS.gt&&!gn.includes(AS.gt))AS.gt='';
  const L=asOpen().filter(d=>!AS.gt||d.mlines.some(l=>l.i===AS.gt));
  const tg=asTargets(),tp=tg.reduce((s,x)=>s+x.l.q,0);
  body=`<input id="q" class="search" placeholder="Search order or customer" value="${esc(AS.q)}">
  <div class="chips"><button class="chip${AS.gt?'':' on'}" data-act="asGt" data-id="-">All garments</button>${gn.map(n=>`<button class="chip${AS.gt===n?' on':''}" data-act="asGt" data-id="${esc(n)}">${esc(n)}</button>`).join('')}</div>
  ${AS.gt&&tg.length?`<div class="bar"><button class="b pri" data-act="asgNew" data-id="" data-l="g">Assign all ${esc(AS.gt)} (${tg.length} line${tg.length>1?'s':''}, ${tp} pcs)</button></div>`:''}
  <div id="aslst">${L.length?L.map(d=>`<div class="card"><div class="row" style="margin:0"><b>${esc(d.no)}</b><button class="b sm" data-act="asgNew" data-id="${d.id}" data-l="all">Assign all lines</button></div>
   <small>${esc(d.cu.company||d.cu.name)}${d.due?' \u00B7 due '+fd(d.due):''}</small>
   ${d.mlines.map((l,i)=>{if(AS.gt&&l.i!==AS.gt)return '';const m=db.asg.filter(x=>x.doc===d.id&&x.li===i);return `<div class="asr"><div class="row" style="margin:0"><span><b>${esc(lnTitle(d,l))}</b> \u00D7${l.q}</span><button class="b sm" data-act="asgNew" data-id="${d.id}" data-l="${i}">+ Assign</button></div>${m.length?`<div class="ac">${m.map(x=>`<span class="${x.st}">${STI[x.st]} ${esc(x.role)}: ${esc(labName(x.lab))} ${x.pcs}</span>`).join('')}</div>`:'<small>Not assigned</small>'}</div>`}).join('')}</div>`).join(''):'<div class="empty"><span>\u2702\uFE0F</span><b>No open orders</b><small>Orders appear here until delivered.</small></div>'}</div>`;
 }else if(AS.tab==='work'){
  const L=db.asg.filter(x=>x.st==='A'&&activeOrd(x)),by={};L.forEach(x=>(by[x.lab]=by[x.lab]||[]).push(x));
  body=`${L.length?'<div class="bar"><button class="b pri" data-act="sheetOpen">\uD83D\uDCC4 Work sheet (PDF)</button></div>':''}`+(Object.keys(by).map(k=>`<div class="card"><div class="row" style="margin:0"><b>${esc(labName(k))}</b><span>${by[k].reduce((s,x)=>s+x.pcs,0)} pcs</span></div>${by[k].map(x=>asgRow(x,`<button class="b sm pri" data-act="asgDone" data-id="${x.id}">Mark done</button><button class="b sm del" data-act="asgDel" data-id="${x.id}">Remove</button>`,0)).join('')}</div>`).join('')||'<div class="empty"><span>\uD83D\uDC77</span><b>No work in progress</b><small>Assign pieces from the Orders tab.</small></div>');
 }else if(AS.tab==='chk'){
  const L=db.asg.filter(x=>x.st==='D'&&activeOrd(x));
  body=(L.length?`<div class="bar"><button class="b pri" data-act="asgVerAll">Verify all (${L.length})</button></div>`:'')+(L.map(x=>`<div class="card">${asgRow(x,`<button class="b sm pri" data-act="asgVer" data-id="${x.id}">Verify</button><button class="b sm" data-act="asgBack" data-id="${x.id}">Send back</button>`,1)}</div>`).join('')||'<div class="empty"><span>\u2705</span><b>Nothing to check</b><small>Completed work waits here for your check.</small></div>');
 }else{
  const L=db.asg.filter(x=>x.st==='V'&&activeOrd(x)).sort((a,b)=>(b.vAt||'').localeCompare(a.vAt||'')).slice(0,60);
  body=L.map(x=>`<div class="card">${asgRow(x,`<button class="b sm" data-act="asgUndo" data-id="${x.id}">Undo verify</button>`,1)}</div>`).join('')||'<div class="empty"><span>\uD83D\uDCCB</span><b>No verified work yet</b></div>';
 }
 const unsent=db.asg.filter(x=>x.st==='A'&&activeOrd(x)&&!(LB.base&&LB.base[x.id])&&LB.doc(x)).length;
 const ban=LB.err?`<div class="gerr" role="alert"><span>\u26A0\uFE0F</span><div>Not delivered to labour phones: ${esc(LB.err)}<br><button class="b sm" data-act="lbRetry">Retry now</button></div></div>`:unsent?`<div class="card"><small>\u23F3 ${unsent} not sent yet.</small> <button class="b sm" data-act="lbRetry">Send now</button></div>`:'';
 if(unsent&&!LB.err)LB.touch();
 app.innerHTML=`<div class="row"><h2>Assignments</h2></div>${ban}${asTabs()}${body}`;
 if($('#q'))$('#q').oninput=e=>{AS.q=e.target.value;R.assign()};
 if($('#q')&&AS.q){const q=$('#q');q.focus();q.setSelectionRange(q.value.length,q.value.length)}
};

/* ---------- Work sheet: many orders on one page per labourer ---------- */
const msrLine=l=>{
 const g=gOf(l),f0=g?g.fields.map(f=>f.l):mf(),m=l.m||{};
 return [...f0.filter(f=>m[f]),...Object.keys(m).filter(f=>!f0.includes(f)&&m[f])].map(f=>f+' '+m[f]+sfx(l,m[f])).join(' \u00B7 ');
};
const sheetGroups=(lab,role,withM)=>{
 const by={};
 db.asg.filter(a=>a.st==='A'&&activeOrd(a)&&(!lab||a.lab===lab)&&(!role||a.role===role)).forEach(a=>{
  const x=asgLine(a);if(!x)return;
  (by[a.lab]=by[a.lab]||[]).push({no:x.d.no,due:x.d.due||'',g:(x.d.type==='UO'&&x.l.n?x.l.n+' - ':'')+x.l.i,sub:[fabInfo(x.l).replace(/<[^>]*>/g,''),x.l.sz?'Size '+x.l.sz:'',a.role].filter(Boolean).join(' \u00B7 '),m:withM?msrLine(x.l):'',q:a.pcs,note:a.note||''});
 });
 return Object.keys(by).map(k=>{
  const rows=by[k].sort((p,q)=>(p.due||'9').localeCompare(q.due||'9')||p.no.localeCompare(q.no));
  return{name:labName(k),role:(db.tailors.find(t=>t.id===k)||{}).role||'',rows,pcs:rows.reduce((s,r)=>s+r.q,0),orders:new Set(rows.map(r=>r.no)).size};
 }).sort((a,b)=>a.name.localeCompare(b.name));
};
const sheetHtml=g=>{
 const B=db.biz;
 return `<div class="doc slip t1" style="--ac:${esc(B.accent||'#4f46e5')}"><div class="hd pb">${logoHd(B)}<div class="bz"><div class="bn">${esc(B.name)}</div></div><div class="ttl">WORK SHEET</div></div>
 <div class="mt pb"><div class="bt"><b>${esc(g.name)}</b>${ln(esc(g.role))}</div><div class="mi">${row('Date',fd(today()))}${row('Orders',g.orders)}${row('Pieces',g.pcs)}</div></div>
 <table class="dtb"><thead><tr><th>#</th><th>ORDER</th><th>WORK</th><th class="r">QTY</th><th>DUE</th></tr></thead><tbody>${g.rows.map((r,i)=>`<tr class="pb"><td>${i+1}</td><td><b>${esc(r.no)}</b></td><td><b>${esc(r.g)}</b>${r.sub?'<br><small>'+esc(r.sub)+'</small>':''}${r.m?'<br><small>'+esc(r.m)+'</small>':''}${r.note?'<br><small>Note: '+esc(r.note)+'</small>':''}</td><td class="r">${r.q}</td><td>${r.due?fd(r.due):''}</td></tr>`).join('')}</tbody></table></div>`;
};
A.sheetOpen=()=>modal(`<h3>Work sheet</h3><p class="mut">All open work on one sheet. Each person gets their own page; many orders fit on it.</p>
 <div class="g"><label>Labour<select id="sh_l">${sel('',[['','Everyone'],...db.tailors.map(t=>[t.id,t.name])])}</select></label><label>Role<select id="sh_r">${sel('',[['','All roles'],...roles().map(r=>[r,r])])}</select></label>
 <label class="chk w2"><input type="checkbox" id="sh_m" checked><span>Include measurements</span></label></div>
 <div class="bar"><button class="b pri" data-act="sheetGo" data-id="1">Share</button><button class="b" data-act="sheetGo" data-id="0">Download</button><button class="b" data-act="close">Cancel</button></div>`);
A.sheetGo=v=>{
 const G=sheetGroups($('#sh_l').value,$('#sh_r').value,$('#sh_m').checked);
 if(!G.length)return toast('No open work for this choice',1);
 closeM();return bundlePdf(G,sheetHtml,'Work-Sheet-'+today()+'.pdf',v==='1');
};
