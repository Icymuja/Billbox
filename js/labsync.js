'use strict';
/* =====================================================================
   Labour logins - owner side.
   Cloud records (all top level, rules in firebase/firestore.rules):
     lab/<CODE>   public status: {st:'pending'|'active', em, ver, fails, locked, reset}
     labx/<CODE>  private: {owner, lid, name, role, uid, active}
     lasg/<id>    one assignment as the labourer sees it (no prices, no customer details)
   The owner's phone mirrors db.asg -> lasg and takes completed ('D') work back.
   ===================================================================== */
const LB={K:'invapp_lb',st:{},base:{},busy:0,lid:0,err:''};
LB.fs=()=>CL.plug('FirebaseFirestore');
LB.ok=()=>typeof labOn==='function'&&labOn()&&CL.native()&&!!CL.auth()&&CL.online()&&!!LB.fs();
LB.rnd=n=>{try{const a=new Uint8Array(1);crypto.getRandomValues(a);return a[0]%n}catch(e){return Math.floor(Math.random()*n)}};
LB.mk=name=>{
 const AL='ABCDEFGHJKMNPQRSTUVWXYZ',CH=AL+'23456789';
 let p=String(name||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,4);
 while(p.length<4)p+=AL[LB.rnd(AL.length)];
 let s='';for(let i=0;i<3;i++)s+=CH[LB.rnd(CH.length)];
 return p+s;
};
LB.em=(code,ver)=>code.toLowerCase()+'v'+ver+'@lab.tailorbill.app';

/* ---------- create / manage a login ---------- */
A.labLogin=async id=>{
 const t=db.tailors.find(x=>x.id===id);if(!t||t.code)return;
 if(!LB.ok())return toast('Internet needed to create a login',1);
 const FS=LB.fs();let code='';
 try{
  for(let i=0;i<8&&!code;i++){const c=LB.mk(t.name),r=await CL.race(FS.getDocument({reference:'lab/'+c}),12000);if(!(r.snapshot&&r.snapshot.data))code=c}
  if(!code)throw new Error('Could not make a unique code, try again');
  await CL.race(FS.writeBatch({operations:[
   {type:'set',reference:'labx/'+code,data:{owner:CL.mail(),lid:t.id,name:t.name,role:t.role||'',uid:'',active:true,at:Date.now()}},
   {type:'set',reference:'lab/'+code,data:{st:'pending',em:LB.em(code,0),ver:0,fails:0,locked:false,reset:false}}]}),15000);
  t.code=code;t.lg='on';save();LB.st[code]={st:'pending',em:LB.em(code,0),ver:0,fails:0,locked:false,reset:false};
  toast('Login created: '+code);labModal(id);
 }catch(e){toast('Failed: '+CL.msg(e),1)}
};
const labCode=id=>{const t=db.tailors.find(x=>x.id===id);return t&&t.code?t:null};
LB.upd=async(ops,msg,id)=>{
 if(!LB.ok())return toast('Internet needed',1);
 try{await CL.race(LB.fs().writeBatch({operations:ops}),15000);if(msg)toast(msg);await LB.pull();if(id)labModal(id)}
 catch(e){toast('Failed: '+CL.msg(e),1)}
};
A.labUnlock=id=>{const t=labCode(id);if(t)LB.upd([{type:'update',reference:'lab/'+t.code,data:{locked:false,fails:0}}],'Unlocked - ask them to try again',id)};
A.labReset=id=>{
 const t=labCode(id);if(!t)return;
 if(!confirm('Reset PIN for '+t.name+'? They will set a new PIN on their next login.'))return;
 const v=((LB.st[t.code]||{}).ver||0)+1;
 LB.upd([{type:'update',reference:'lab/'+t.code,data:{st:'pending',ver:v,em:LB.em(t.code,v),fails:0,locked:false,reset:false}},{type:'update',reference:'labx/'+t.code,data:{uid:''}}],'PIN reset - they can set a new one',id);
};
A.labToggle=id=>{
 const t=labCode(id);if(!t)return;const on=t.lg==='off';
 LB.upd([{type:'update',reference:'labx/'+t.code,data:{active:on}}],on?'Login enabled':'Login disabled',id).then(()=>{t.lg=on?'on':'off';save();LB.touch();labModal(id)});
};
A.labDrop=id=>{
 const t=labCode(id);if(!t)return;
 if(!confirm('Remove the login of '+t.name+'? They can no longer open the app.'))return;
 const code=t.code;
 LB.upd([{type:'delete',reference:'lab/'+code},{type:'delete',reference:'labx/'+code}],'Login removed').then(()=>{delete t.code;delete t.lg;save();LB.touch();labModal(id)});
};
A.labShare=id=>{
 const t=labCode(id);if(!t)return;
 const u=(db.biz.appUrl||'').trim(),txt=`TailorBill - employee login\nName: ${t.name}\nCode: ${t.code}\n\nOpen the app, tap "Employee login", enter this code and choose your own PIN (4 or more digits).${u?'\nApp: '+u:''}`;
 if(navigator.share)navigator.share({text:txt}).catch(()=>{});else{if(navigator.clipboard)navigator.clipboard.writeText(txt);toast('Copied')}
};
LB.card=t=>{
 if(!t.id)return '';
 if(!t.code)return `<div class="card" style="margin-top:10px"><b>Phone login</b><p class="mut">Give this person a code so they see only their own work on their phone and can mark it complete.</p><button class="b" data-act="labLogin" data-id="${t.id}">Create login</button></div>`;
 const s=LB.st[t.code]||{},off=t.lg==='off';
 const stt=off?'Login disabled':s.locked?'\uD83D\uDD12 Locked (5 wrong tries)':s.reset?'\uD83D\uDD11 Asked to reset PIN':s.st==='active'?'Active':s.st==='pending'?'Waiting for first login':'Checking\u2026';
 return `<div class="card" style="margin-top:10px"><div class="row" style="margin:0"><b>Phone login</b><span class="${s.locked||s.reset?'wn':''}">${stt}</span></div>
 <p style="font-size:22px;letter-spacing:2px;margin:8px 0"><b>${esc(t.code)}</b></p>
 <div class="bar"><button class="b sm pri" data-act="labShare" data-id="${t.id}">Share login</button>
 ${s.locked?`<button class="b sm pri" data-act="labUnlock" data-id="${t.id}">Unlock</button>`:''}
 <button class="b sm${s.reset?' pri':''}" data-act="labReset" data-id="${t.id}">${s.reset?'Approve PIN reset':'Reset PIN'}</button>
 <button class="b sm" data-act="labToggle" data-id="${t.id}">${off?'Enable':'Disable'}</button><button class="b sm del" data-act="labDrop" data-id="${t.id}">Remove</button></div></div>`;
};
/* read the public status of each login (locked / reset asked) */
LB.pull=async()=>{
 if(!LB.ok())return;
 const L=db.tailors.filter(t=>t.code);let ch=0;
 for(const t of L){
  try{
   const r=await CL.race(LB.fs().getDocument({reference:'lab/'+t.code}),10000),d=r.snapshot&&r.snapshot.data;
   if(d&&JSON.stringify(d)!==JSON.stringify(LB.st[t.code])){LB.st[t.code]=d;ch++}
  }catch(e){}
 }
 if(ch&&['tailors','dash','orders','notif'].includes(routeOf())&&!$('#modal.on'))try{softRender()}catch(e){}
};

/* ---------- mirror assignments to the labourer's list ---------- */
LB.doc=a=>{
 const d=find(a.doc),l=d&&d.mlines[a.li],t=db.tailors.find(x=>x.id===a.lab);
 if(!d||!l||!t||!t.code||t.lg==='off'||t.off||d.status==='Void')return null;
 const g=gOf(l),f0=g?g.fields.map(f=>f.l):mf(),m=l.m||{};
 const ms=[...f0.filter(f=>m[f]),...Object.keys(m).filter(f=>!f0.includes(f)&&m[f])].map(f=>({l:f,v:String(m[f])+sfx(l,m[f])}));
 return{code:t.code,owner:CL.mail(),no:d.no,g:(d.type==='UO'&&l.n?l.n+' - ':'')+l.i,
  sub:[l.fm==='S'?'Shop fabric: '+(l.f||''):l.fm==='G'?'Customer fabric'+(l.fd?': '+l.fd:''):(l.f||''),l.sz?'Size '+l.sz:''].filter(Boolean).join(' \u00B7 '),
  msj:JSON.stringify(ms),gt:l.i||'',alt:a.alt?1:0,rt:rateOf(a,t),vAt:a.vAt||'',q:a.pcs,role:a.role,due:d.due||'',note:a.note||'',st:a.st,dAt:a.dAt||'',lnote:a.lnote||'',at:a.at||''};
};
LB.bk=()=>LB.K+':'+CL.mail();
LB.loadBase=()=>{try{LB.base=JSON.parse(localStorage.getItem(LB.bk())||'{}')}catch(e){LB.base={}}};
LB.saveBase=()=>{try{localStorage.setItem(LB.bk(),JSON.stringify(LB.base))}catch(e){}};
LB.touch=()=>{if(typeof labOn!=='function'||!labOn())return;clearTimeout(LB.tm);LB.tm=setTimeout(LB.sync,1500)};
LB.sync=async()=>{
 if(!LB.ok()||LB.busy)return;
 LB.busy=1;
 try{
  if(!LB.loaded){LB.loadBase();LB.loaded=1}
  const want={};db.asg.forEach(a=>{const x=LB.doc(a);if(x)want[a.id]=JSON.stringify(x)});
  db.tailors.forEach(t=>{if(t.code&&t.lg!=='off'&&!t.off)want['sum_'+t.code]=JSON.stringify({k:'sum',code:t.code,owner:CL.mail(),st:'S',feat:featOf(t).join(','),paid:labPaid(t),pays:JSON.stringify(labPays(t).slice(0,60).map(p=>({d:p.date,a:p.amt,k:p.kind||'',n:p.note||''})))})});
  const ops=[],nb={};
  for(const id in want){nb[id]=want[id];if(LB.base[id]!==want[id])ops.push({type:'set',reference:'lasg/'+id,data:JSON.parse(want[id])})}
  for(const id in LB.base)if(!(id in want))ops.push({type:'delete',reference:'lasg/'+id});
  for(const o of ops){
   try{if(o.type==='delete')await CL.race(LB.fs().deleteDocument({reference:o.reference}),15000);else await CL.race(LB.fs().setDocument({reference:o.reference,data:o.data}),15000)}
   catch(e){throw new Error((o.type==='delete'?'delete ':'send ')+o.reference+': '+CL.msg(e))}
   const id=o.reference.slice(5);if(o.type==='delete')delete LB.base[id];else LB.base[id]=want[id];LB.saveBase();
  }
  LB.base=nb;LB.saveBase();LB.err='';
 }catch(e){LB.err=CL.msg(e)}
 LB.busy=0;
};
/* work the labourer finished comes back here */
LB.merge=list=>{
 let ch=0;
 list.forEach(r=>{
  const a=db.asg.find(x=>x.id===r.id);
  if(a&&a.st==='A'&&r.st==='D'){a.st='D';a.dAt=r.dAt||today();a.lnote=r.lnote||'';const x=LB.doc(a);if(x)LB.base[a.id]=JSON.stringify(x);ch++}
 });
 if(ch){LB.saveBase();save();if(['assign','dash','orders','notif'].includes(routeOf())&&!$('#modal.on'))try{softRender()}catch(e){}}
};
LB.listen=async()=>{
 if(LB.lid||!LB.ok())return;
 if(!LB.loaded){LB.loadBase();LB.loaded=1}
 try{
  LB.lid=await LB.fs().addCollectionSnapshotListener({reference:'lasg',compositeFilter:{type:'and',queryConstraints:[{type:'where',fieldPath:'owner',opStr:'==',value:CL.mail()},{type:'where',fieldPath:'st',opStr:'==',value:'D'}]}},
   (ev,err)=>{if(err||!ev||!ev.snapshots)return;LB.merge(ev.snapshots.map(s=>s.data?Object.assign({id:s.id},s.data):null).filter(Boolean))});
 }catch(e){LB.err=CL.msg(e)}
};
LB.start=()=>{if(!LB.ok())return;LB.pull();LB.listen();LB.sync()};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')setTimeout(LB.start,800)});
setTimeout(LB.start,3500);

A.lbRetry=async()=>{LB.busy=0;LB.err='';await LB.sync();toast(LB.err?'Failed: '+LB.err:'Sent to labour phones',!!LB.err);if(routeOf()==='assign')R.assign()};
