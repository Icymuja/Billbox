'use strict';
/* =====================================================================
   Employee app: code + PIN login, then only "My work" and "Completed".
   Nothing of the owner's data is loaded here - only the assignments of this code.
   ===================================================================== */
const EL={step:'code',code:'',lab:null,err:'',busy:0,name:''};
const EM={K:'invapp_emp',Q:'invapp_empq',list:[],sum:null,lid:0,err:'',nav:[['mywork','My work','\uD83D\uDCCB'],['mydone','Completed','\u2705']]};
CL.isEmp=()=>{const a=CL.auth();return !!(a&&a.emp)};
EM.on=()=>CL.isEmp();
const rd=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')||d}catch(e){return d}};
const wr=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};

/* ---------- login screens (drawn inside the sign-in gate) ---------- */
EL.pw=async(code,pin)=>{
 const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code+':'+pin+':tailorbill.v1'));
 return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
};
EL.html=()=>{
 const d=EL.busy?' disabled':'',err=EL.err?`<div class="gerr" role="alert"><span>\u26A0\uFE0F</span><div>${esc(EL.err)}</div></div>`:'';
 const btn=(act,t)=>`<button class="gbtn pri" data-act="${act}"${d}>${EL.busy?'<span class="spin"></span>Please wait\u2026':t}</button>`;
 let body='';
 if(EL.step==='code')body=`<h2>Employee login</h2><p class="mut">Enter the code your owner gave you.</p>${err}<label>Your code<input id="el_c" value="${esc(EL.code)}" maxlength="7" autocapitalize="characters" autocomplete="off" placeholder="e.g. RAVI7K3" style="letter-spacing:2px;text-transform:uppercase"></label>${btn('elNext','Continue')}`;
 else if(EL.step==='login')body=`<h2>Enter your PIN</h2><p class="mut">Code <b>${esc(EL.code)}</b></p>${err}<label>PIN<input id="el_p" type="password" inputmode="numeric" autocomplete="off" maxlength="12"></label>${btn('elLogin','Log in')}<p class="gsw"><a data-act="elForgot">Forgot PIN?</a></p>`;
 else if(EL.step==='set')body=`<h2>Set your PIN</h2><p class="mut">First time for code <b>${esc(EL.code)}</b>. Choose 4 or more digits you will remember.</p>${err}<label>New PIN<input id="el_p" type="password" inputmode="numeric" autocomplete="off" maxlength="12"></label><label>Repeat PIN<input id="el_p2" type="password" inputmode="numeric" autocomplete="off" maxlength="12"></label>${btn('elSet','Save and log in')}`;
 else if(EL.step==='locked')body=`<h2>\uD83D\uDD12 Locked</h2><p class="mut">Too many wrong PINs. Ask your owner to unlock you, then try again.</p>${err}${btn('elNext','Try again')}`;
 else body=`<h2>Request sent</h2><p class="mut">Your owner will approve the reset. After that, enter your code again and set a new PIN.</p>${btn('elNext','Continue')}`;
 return `<div class="gw"><div class="gtop"><div class="glogo">\u2702\uFE0F</div><h1>TailorBill</h1><p>Employee</p></div><div class="gsheet">${body}<p class="gsw"><a data-act="clShow" data-id="in">\u2190 Owner login</a></p></div></div>`;
};
EL.go=(step,err)=>{EL.step=step;EL.err=err||'';EL.busy=0;CL.draw()};
EL.fs=()=>CL.plug('FirebaseFirestore');EL.au=()=>CL.plug('FirebaseAuthentication');
EL.ready=()=>{if(!EL.fs()||!EL.au()){EL.go(EL.step,'Login plugin missing');return false}if(!CL.online()){EL.go(EL.step,'Internet needed to log in');return false}return true};
EL.read=async c=>{const r=await CL.race(EL.fs().getDocument({reference:'lab/'+c}),12000);return r.snapshot&&r.snapshot.data};
A.elNext=async()=>{
 const el=$('#el_c');if(el)EL.code=el.value.trim().toUpperCase();
 if(!/^[A-Z0-9]{7}$/.test(EL.code))return EL.go('code','Code has 7 letters and numbers.');
 if(!EL.ready())return;
 EL.busy=1;CL.draw();
 try{
  const d=await EL.read(EL.code);
  if(!d)return EL.go('code','Code not found. Check with your owner.');
  EL.lab=d;
  if(d.locked)return EL.go('locked');
  return EL.go(d.st==='pending'?'set':'login');
 }catch(e){EL.go('code',CL.msg(e))}
};
EL.finish=async(user,code,lab)=>{
 const r=await CL.race(EL.fs().getDocument({reference:'labx/'+code}),12000),x=r.snapshot&&r.snapshot.data;
 if(!x||x.uid!==user.uid||x.active!==true){try{await EL.au().signOut()}catch(e){}throw new Error('This login is not active. Ask your owner.')}
 if(lab&&lab.fails>0){try{await EL.fs().updateDocument({reference:'lab/'+code,data:{fails:0}})}catch(e){}}
 CL.setAuth({emp:1,email:user.email||lab.em,code,uid:user.uid,name:x.name||'',role:x.role||'',owner:x.owner,at:Date.now()});
 EL.step='code';EL.code='';EL.err='';EL.busy=0;CL.err='';
 CL.draw();render();EM.start();
};
A.elLogin=async()=>{
 const pin=($('#el_p')||{}).value||'';
 if(!/^\d{4,12}$/.test(pin))return EL.go('login','PIN is digits only, 4 or more.');
 if(!EL.ready())return;
 EL.busy=1;CL.draw();
 try{
  const lab=await EL.read(EL.code);
  if(!lab)return EL.go('code','Code not found.');
  if(lab.locked)return EL.go('locked');
  if(lab.st==='pending')return EL.go('set');
  const pw=await EL.pw(EL.code,pin);
  let u;
  try{const r=await CL.race(EL.au().signInWithEmailAndPassword({email:lab.em,password:pw}),15000);u=r&&r.user}
  catch(e){
   if(/invalid-credential|wrong-password|invalid_login|credential is incorrect|password is invalid|incorrect|malformed|expired/i.test(CL.msg(e)+(e&&e.code||''))){
    const f=(+lab.fails||0)+1;
    try{await EL.fs().updateDocument({reference:'lab/'+EL.code,data:{fails:f,locked:f>=5}})}catch(x){}
    if(f>=5)return EL.go('locked');
    return EL.go('login','Wrong PIN. '+(5-f)+' '+(5-f===1?'try':'tries')+' left.');
   }
   throw e;
  }
  if(!u)throw new Error('Login failed');
  await EL.finish(u,EL.code,lab);
 }catch(e){EL.go('login',CL.msg(e))}
};
A.elSet=async()=>{
 const p1=($('#el_p')||{}).value||'',p2=($('#el_p2')||{}).value||'';
 if(!/^\d{4,12}$/.test(p1))return EL.go('set','PIN is digits only, 4 or more.');
 if(p1!==p2)return EL.go('set','The two PINs do not match.');
 if(!EL.ready())return;
 EL.busy=1;CL.draw();
 try{
  const lab=await EL.read(EL.code);
  if(!lab)return EL.go('code','Code not found.');
  if(lab.st!=='pending')return EL.go('login','This code is already set up. Enter your PIN.');
  const pw=await EL.pw(EL.code,p1);let u;
  try{const r=await CL.race(EL.au().createUserWithEmailAndPassword({email:lab.em,password:pw}),15000);u=r&&r.user}
  catch(e){
   if(/already|in-use|exists/i.test(CL.msg(e)+(e&&e.code||''))){
    try{const r=await CL.race(EL.au().signInWithEmailAndPassword({email:lab.em,password:pw}),15000);u=r&&r.user}
    catch(x){return EL.go('set','This code was started with another PIN. Ask your owner to reset it.')}
   }else throw e;
  }
  if(!u)throw new Error('Could not create login');
  await CL.race(EL.fs().updateDocument({reference:'labx/'+EL.code,data:{uid:u.uid,claimedAt:Date.now()}}),12000);
  await CL.race(EL.fs().updateDocument({reference:'lab/'+EL.code,data:{st:'active'}}),12000);
  await EL.finish(u,EL.code,lab);
 }catch(e){
  try{await EL.au().signOut()}catch(x){}
  EL.go('set',CL.denied(e)?'This code was already taken. Ask your owner to reset it.':CL.msg(e));
 }
};
A.elForgot=async()=>{
 if(!EL.ready())return;
 EL.busy=1;CL.draw();
 try{await CL.race(EL.fs().updateDocument({reference:'lab/'+EL.code,data:{reset:true}}),12000);EL.go('sent')}
 catch(e){EL.go('login',CL.msg(e))}
};

/* ---------- employee data: only my assignments ---------- */
EM.load=()=>{const c=rd(EM.K,{}),ok=c.code===(CL.auth()||{}).code;EM.list=(ok&&c.list)||[];EM.sum=(ok&&c.sum)||null};
EM.persist=()=>wr(EM.K,{code:(CL.auth()||{}).code,list:EM.list,sum:EM.sum});
/* screens the owner switched on for this person */
EM.feats=()=>String(EM.sum&&EM.sum.feat!=null?EM.sum.feat:'jobs,ms,done').split(',').filter(Boolean);
EM.has=k=>EM.feats().includes(k);
const EMS=[['jobs','mywork','New jobs','\uD83D\uDCCB'],['alt','myalt','Alterations','\uD83D\uDD27'],['done','mydone','Completed','\u2705'],['earn','myearn','Earnings','\uD83D\uDCB0'],['pay','mypay','Payments','\uD83C\uDFE6']];
EM.navL=()=>{const L=EMS.filter(x=>EM.has(x[0])).map(x=>[x[1],x[2],x[3]]);return L.length?L:[['mywork','My work','\uD83D\uDCCB']]};
EM.route=r=>{const L=EM.navL().map(x=>x[0]);return L.includes(r)?r:L[0]};
EM.q=()=>rd(EM.Q,[]);
EM.show=()=>{if(EM.on()&&['mywork','mydone','myalt','myearn','mypay'].includes(routeOf())&&!$('#modal.on'))try{render()}catch(e){}};
EM.merge=snaps=>{
 const q=EM.q(),pend={};q.forEach(x=>pend[x.id]=x);
 const sm=snaps.find(s=>s.id.indexOf('sum_')===0);EM.sum=sm?sm.data:EM.sum;
 snaps=snaps.filter(s=>s.id.indexOf('sum_')!==0);
 try{drawNav()}catch(e){}
 EM.list=snaps.map(s=>Object.assign({id:s.id},s.data)).map(x=>pend[x.id]&&x.st==='A'?Object.assign(x,{st:'D',dAt:pend[x.id].dAt,lnote:pend[x.id].lnote}):x);
 EM.persist();EM.show();
};
EM.listen=async()=>{
 if(EM.lid||!EM.on()||!CL.online())return;
 const a=CL.auth(),FS=CL.plug('FirebaseFirestore');if(!FS)return;
 try{
  EM.lid=await FS.addCollectionSnapshotListener({reference:'lasg',compositeFilter:{type:'and',queryConstraints:[{type:'where',fieldPath:'code',opStr:'==',value:a.code}]}},
   (ev,err)=>{if(err){EM.lid=0;EM.check();return}if(ev&&ev.snapshots)EM.merge(ev.snapshots.filter(s=>s.data))});
 }catch(e){EM.lid=0}
};
EM.stop=async msg=>{
 const FS=CL.plug('FirebaseFirestore');
 if(EM.lid&&FS){try{await FS.removeSnapshotListener({callbackId:EM.lid})}catch(e){}}EM.lid=0;
 try{const AU=CL.plug('FirebaseAuthentication');if(AU)await AU.signOut()}catch(e){}
 CL.setAuth(null);EM.list=[];wr(EM.K,{});wr(EM.Q,[]);
 EL.step='code';EL.code='';EL.err=msg||'';CL.view='emp';CL.draw();try{render()}catch(e){}
};
EM.flush=async()=>{
 const FS=CL.plug('FirebaseFirestore');if(!FS||!CL.online()||!EM.on()||EM.fl)return;
 let q=EM.q();if(!q.length)return;EM.fl=1;
 for(const x of q.slice()){
  try{await CL.race(FS.updateDocument({reference:'lasg/'+x.id,data:{st:'D',dAt:x.dAt,lnote:x.lnote||''}}),12000);q=q.filter(y=>y!==x&&y.id!==x.id)}
  catch(e){if(CL.denied(e))q=q.filter(y=>y.id!==x.id);else break}   /* denied = owner changed it meanwhile: drop it */
  wr(EM.Q,q);
 }
 EM.fl=0;
};
/* on open / resume: is this login still allowed? */
EM.check=async()=>{
 const a=CL.auth();if(!a||!a.emp||!CL.online())return;
 try{
  const d=await EL.read(a.code);
  if(!d)return EM.stop('This login was removed. Ask your owner.');
  if(d.locked)return EM.stop('Locked. Ask your owner to unlock you.');
  if(d.em!==a.email)return EM.stop('Your PIN was reset. Log in again with your code.');
  const r=await CL.race(CL.plug('FirebaseFirestore').getDocument({reference:'labx/'+a.code}),12000),x=r.snapshot&&r.snapshot.data;
  if(!x||x.active!==true||x.uid!==a.uid)return EM.stop('Your login is switched off. Ask your owner.');
  EM.listen();EM.flush();
 }catch(e){if(CL.denied(e))EM.stop('Access stopped. Ask your owner.')}
};
EM.start=()=>{EM.load();EM.listen();EM.flush();EM.check()};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&EM.on())EM.start()});
window.addEventListener('online',()=>{if(EM.on())EM.start()});
setTimeout(()=>{if(EM.on())EM.start()},500);

/* ---------- screens ---------- */
const emDue=d=>d?`<span${d<today()?' class="wn"':''}>due ${fd(d)}</span>`:'';
const emMsL=x=>{try{return x.msj?JSON.parse(x.msj):(x.ms||[])}catch(e){return[]}};
const emMs=x=>EM.has('ms')&&emMsL(x).length?`<div class="mc2">${emMsL(x).map(m=>`<div><small>${esc(Array.isArray(m)?m[0]:m.l)}</small><b>${esc(Array.isArray(m)?m[1]:m.v)}</b></div>`).join('')}</div>`:'';
const EF={gt:'',from:'',q:''};
const emFilt=L=>L.filter(x=>(!EF.gt||(x.gt||x.g)===EF.gt)&&(!EF.from||(x.at||x.dAt||'')>=EF.from)&&(!EF.q||(x.no+' '+x.g).toLowerCase().includes(EF.q.toLowerCase())));
const emBar=L=>{
 const gn=[...new Set(L.map(x=>x.gt||x.g).filter(Boolean))].sort((p,q)=>p.localeCompare(q));
 return `<input id="ef_q" class="search" placeholder="Search order or garment" value="${esc(EF.q)}">
 <div class="chips"><button class="chip${EF.gt?'':' on'}" data-act="efGt" data-id="-">All</button>${gn.map(n=>`<button class="chip${EF.gt===n?' on':''}" data-act="efGt" data-id="${esc(n)}">${esc(n)}</button>`).join('')}</div>
 <label class="mut" style="display:block;margin:6px 0">From date <input id="ef_d" type="date" value="${esc(EF.from)}" style="max-width:170px"></label>`;
};
const emBind=()=>{
 if($('#ef_q'))$('#ef_q').oninput=e=>{EF.q=e.target.value;emLst()};
 if($('#ef_d'))$('#ef_d').onchange=e=>{EF.from=e.target.value;emLst()};
};
let emLst=()=>{};
A.efGt=id=>{EF.gt=id==='-'?'':id;try{render()}catch(e){}};
/* one card per order (job order), pieces inside it */
const emGroups=L=>{const by={};L.forEach(x=>(by[x.no]=by[x.no]||[]).push(x));return Object.keys(by).sort((p,q)=>(by[p][0].due||'9').localeCompare(by[q][0].due||'9')||p.localeCompare(q)).map(k=>({no:k,rows:by[k]}))};
R.mywork=()=>{
 const a=CL.auth()||{},all=EM.list.filter(x=>x.st==='A'&&!x.alt),L=emFilt(all),pc=L.reduce((s,x)=>s+(+x.q||0),0);
 const draw=()=>{const L2=emFilt(EM.list.filter(x=>x.st==='A'&&!x.alt));$('#emlst').innerHTML=emGroups(L2).map(g=>`<div class="card"><div class="row" style="margin:0"><b>${esc(g.no)}</b><small>${emDue(g.rows[0].due)}</small></div>
  ${g.rows.map(x=>`<div class="asr"><div class="row" style="margin:0"><b>${esc(x.g)}</b><b>\u00D7${x.q}</b></div><small>${esc(x.role||'')}${x.sub?' \u00B7 '+esc(x.sub):''}${x.at?' \u00B7 assigned '+fd(x.at):''}</small>${x.note?`<small>Note: ${esc(x.note)}</small>`:''}${emMs(x)}
  <button class="b pri" style="margin-top:8px" data-act="empDone" data-id="${x.id}">Mark complete</button></div>`).join('')}</div>`).join('')||'<div class="empty"><span>\uD83C\uDF89</span><b>No work assigned</b><small>New work appears here when your owner assigns it.</small></div>'};
 app.innerHTML=`<div class="row"><h2>My work</h2></div><p class="mut">${esc(a.name||'')}${a.role?' \u00B7 '+esc(a.role):''}</p>
 <div class="sum two"><div><b>${pc}</b><small>Pieces to do</small></div><div><b>${L.length}</b><small>Tasks</small></div></div>
 ${emBar(all)}<div id="emlst"></div>
 <div class="bar" style="margin-top:14px"><button class="b" data-act="empRef">Refresh</button><button class="b del" data-act="empOut">Log out</button></div>`;
 emLst=draw;draw();emBind();
};
R.myalt=()=>{
 const all=EM.list.filter(x=>x.st==='A'&&x.alt);
 const draw=()=>{const L=emFilt(all);$('#emlst').innerHTML=emGroups(L).map(g=>`<div class="card"><div class="row" style="margin:0"><b>${esc(g.no)}</b><small>${emDue(g.rows[0].due)}</small></div>
  ${g.rows.map(x=>`<div class="asr"><div class="row" style="margin:0"><b>${esc(x.g)}</b><b>\u00D7${x.q}</b></div><small>\uD83D\uDD27 Alteration \u00B7 ${esc(x.role||'')}${x.sub?' \u00B7 '+esc(x.sub):''}</small>${x.note?`<small>Note: ${esc(x.note)}</small>`:''}${emMs(x)}
  <button class="b pri" style="margin-top:8px" data-act="empDone" data-id="${x.id}">Mark complete</button></div>`).join('')}</div>`).join('')||'<div class="empty"><span>\uD83D\uDD27</span><b>No alterations</b><small>Rework your owner sends appears here.</small></div>'};
 app.innerHTML=`<h2>Alterations</h2>${emBar(all)}<div id="emlst"></div>`;emLst=draw;draw();emBind();
};
R.mydone=()=>{
 const all=EM.list.filter(x=>x.st!=='A');
 const draw=()=>{const L=emFilt(all).sort((p,q)=>(q.dAt||'').localeCompare(p.dAt||'')).slice(0,120);$('#emlst').innerHTML=L.map(x=>`<div class="card"><div class="row" style="margin:0"><b>${esc(x.no)} \u00B7 ${esc(x.g)}</b><b>\u00D7${x.q}</b></div><small>${x.alt?'\uD83D\uDD27 Alteration \u00B7 ':''}${esc(x.role||'')}${x.sub?' \u00B7 '+esc(x.sub):''} \u00B7 ${x.dAt?'done '+fd(x.dAt):''}</small>${emMs(x)}<span class="badge ${x.st==='V'?'Paid':'Partial'}">${x.st==='V'?'Verified':'Waiting for check'}</span>${x.lnote?`<small>Your note: ${esc(x.lnote)}</small>`:''}</div>`).join('')||'<div class="empty"><span>\uD83D\uDCCB</span><b>Nothing completed yet</b></div>'};
 app.innerHTML=`<h2>Completed</h2>${emBar(all)}<div id="emlst"></div>`;
 emLst=draw;draw();emBind();
};
/* money: pieces x rate, counted once the owner has verified the work */
const emAmt=x=>(+x.q||0)*(+x.rt||0);
const emEarn=()=>{const V=EM.list.filter(x=>x.st==='V'),D=EM.list.filter(x=>x.st==='D'),mo=today().slice(0,7);return{V,D,tot:V.reduce((s,x)=>s+emAmt(x),0),wait:D.reduce((s,x)=>s+emAmt(x),0),mon:V.filter(x=>(x.vAt||x.dAt||'').slice(0,7)===mo).reduce((s,x)=>s+emAmt(x),0),pcs:V.reduce((s,x)=>s+(+x.q||0),0)}};
const emPays=()=>{try{return JSON.parse((EM.sum&&EM.sum.pays)||'[]')}catch(e){return[]}};
R.myearn=()=>{
 const e=emEarn(),L=e.V.slice().sort((p,q)=>(q.vAt||q.dAt||'').localeCompare(p.vAt||p.dAt||'')).slice(0,80);
 app.innerHTML=`<h2>Earnings</h2><div class="sum"><div><b>\u20B9${n2(e.tot)}</b><small>Total earned</small></div><div><b>\u20B9${n2(e.mon)}</b><small>This month</small></div><div><b>\u20B9${n2(e.wait)}</b><small>Waiting for check</small></div></div>
 <p class="mut">${e.pcs} pieces verified. Money is counted after your owner verifies the work.</p>
 ${L.map(x=>`<div class="card"><div class="row" style="margin:0"><b>${esc(x.no)} \u00B7 ${esc(x.g)}</b><b>\u20B9${n2(emAmt(x))}</b></div><small>${x.q} \u00D7 \u20B9${n2(x.rt||0)} \u00B7 ${fd(x.vAt||x.dAt)}${x.alt?' \u00B7 alteration':''}</small></div>`).join('')||'<div class="empty"><span>\uD83D\uDCB0</span><b>No verified work yet</b></div>'}`;
};
R.mypay=()=>{
 const e=emEarn(),paid=+(EM.sum&&EM.sum.paid)||0,pend=e.tot-paid,P=emPays();
 app.innerHTML=`<h2>Payments</h2><div class="sum"><div><b>\u20B9${n2(e.tot)}</b><small>Earned</small></div><div><b>\u20B9${n2(paid)}</b><small>Received</small></div><div><b class="${pend>0.005?'warn':''}">\u20B9${n2(pend)}</b><small>Pending</small></div></div>
 <h3 class="sec">Received</h3>${P.map(p=>`<div class="card"><div class="row" style="margin:0"><b>\u20B9${n2(p.a)}</b><small>${fd(p.d)}</small></div><small>${esc(p.k||'Payment')}${p.n?' \u00B7 '+esc(p.n):''}</small></div>`).join('')||'<div class="empty"><span>\uD83C\uDFE6</span><b>No payments yet</b></div>'}`;
};
A.empDone=id=>{
 const x=EM.list.find(y=>y.id===id);if(!x)return;
 modal(`<h3>Mark complete</h3><p class="mut">${esc(x.no)} \u00B7 ${esc(x.g)} \u00D7${x.q}</p><div class="g"><label class="w2">Note for owner (optional)<input id="em_n" placeholder="e.g. 1 piece needs button"></label></div><div class="bar"><button class="b pri" data-act="empGo" data-id="${id}">Complete</button><button class="b" data-act="close">Cancel</button></div>`);
};
A.empGo=id=>{
 const x=EM.list.find(y=>y.id===id);if(!x)return;
 const rec={id,dAt:today(),lnote:gv('em_n')};
 x.st='D';x.dAt=rec.dAt;x.lnote=rec.lnote;
 wr(EM.Q,EM.q().filter(y=>y.id!==id).concat(rec));EM.persist();
 closeM();toast(CL.online()?'Sent to your owner':'Saved - will send when online');render();EM.flush();
};
A.empRef=()=>{EM.start();toast('Refreshing\u2026')};
A.empOut=async()=>{
 if(EM.q().length&&!confirm('Some completed work is not sent yet. Log out anyway?'))return;
 if(!EM.q().length&&!confirm('Log out?'))return;
 await EM.stop('');
};
