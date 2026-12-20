/* ===== Cloud: accounts, trial, sign-in, phones =====
   Admin = the one email written in firebase/firestore.rules (the app keeps no admin email).
   Everyone else signs up with Google -> 7-day trial; the admin extends / revokes in the Admin tab.
   Each non-admin account has a private cloud space: accts/<email>. The admin's space is ws/main. */
const CLOUD={on:true,ws:'main',staleDays:14,trialDays:7,maxPhones:2};
const CL={AK:'invapp_auth',DK:'invapp_dev',busy:false,list:null,err:'',ctx:null,view:'in',prof:{name:'',biz:'',phone:''}};
CL.native=()=>!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
CL.plug=n=>window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins[n];
CL.auth=()=>{try{return JSON.parse(localStorage.getItem(CL.AK)||'null')}catch(e){return null}};
CL.setAuth=v=>{try{v?localStorage.setItem(CL.AK,JSON.stringify(v)):localStorage.removeItem(CL.AK)}catch(e){}};
CL.devId=()=>{let d='';try{d=localStorage.getItem(CL.DK)||''}catch(e){}if(!d){d='d'+uid();try{localStorage.setItem(CL.DK,d)}catch(e){}}return d};
CL.devName=()=>{const m=/Android [\d.]+; ([^)]+)\)/.exec(navigator.userAgent||'');return 'Android '+(m?m[1].replace(/ Build.*/,'').trim():'phone')};
CL.mail=()=>{const a=CL.ctx||CL.auth();return a?String(a.email).toLowerCase():''};
CL.isAdmin=()=>{const a=CL.auth();return !!(a&&a.admin)};
/* labour management: admin always; others only when the admin switched it on for their account */
CL.labOn=()=>{const a=CL.auth();return a?!!(a.admin||a.lab):!CLOUD.on};
CL.base=()=>{const a=CL.ctx||CL.auth();return a&&!a.admin?'accts/'+String(a.email).toLowerCase():'ws/'+CLOUD.ws};
CL.path=(c,id)=>CL.base()+'/'+c+(id?'/'+id:'');
CL.denied=e=>/permission|denied|insufficient/i.test(String((e&&(e.message||e.code))||e||''));
CL.msg=e=>String((e&&(e.message||e.errorMessage))||e||'').slice(0,140);
CL.race=(p,ms)=>Promise.race([p,new Promise((_,j)=>setTimeout(()=>j(new Error('No internet or slow network')),ms||15000))]);
CL.online=()=>navigator.onLine!==false;
CL.D=t=>new Date(t).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
CL.left=t=>Math.max(0,Math.ceil((t-Date.now())/864e5));

/* ---- account state ---- */
CL.okAcct=a=>!!(a&&(a.status==='active'||a.status==='trial')&&a.exp>Date.now());
CL.why=a=>!a?'No account found.':a.status==='revoked'?'Your access was stopped by the admin.':(a.exp<=Date.now()?(a.status==='trial'?'Your free trial ended on ':'Your access ended on ')+CL.D(a.exp)+'.':'');
CL.getAcct=async e=>{const FS=CL.plug('FirebaseFirestore');const r=await CL.race(FS.getDocument({reference:'accts/'+e}),15000);return r.snapshot&&r.snapshot.data};
CL.expired=()=>{const a=CL.auth();return !!(a&&!a.admin&&a.exp&&Date.now()>a.exp)};
CL.phoneLimit=async()=>{
 const FS=CL.plug('FirebaseFirestore');
 const r=await CL.race(FS.getCollection({reference:CL.path('devices')}),15000);
 const act=r.snapshots.filter(s=>!(s.data||{}).revoked&&s.id!==CL.devId());
 if(act.length>=CLOUD.maxPhones)throw new Error('Already signed in on '+CLOUD.maxPhones+' phones. Remove one phone first (Settings on that phone), or ask the admin to reset your phones.');
};
/* write this phone into the device list */
CL.register=async(user,first)=>{
 const FS=CL.plug('FirebaseFirestore');if(!FS)throw new Error('Firestore plugin missing');
 const data={name:CL.devName(),email:String(user.email).toLowerCase(),appV:APPV,lastSeen:Date.now()};
 if(first){data.revoked=false;data.added=Date.now()}
 await CL.race(FS.setDocument({reference:CL.path('devices',CL.devId()),data,merge:true}));
};
/* admin = the account Firestore lets write this marker (rules decide; no admin email in the app) */
CL.probeAdmin=async u=>{
 const FS=CL.plug('FirebaseFirestore');
 try{await CL.race(FS.setDocument({reference:'ws/'+CLOUD.ws+'/meta/who',data:{email:String(u.email).toLowerCase(),at:Date.now()},merge:true}),12000);return true}
 catch(x){return false}
};
/* mode 'in' = log in to an existing account, 'up' = create account (7-day trial) */
CL.signIn=async mode=>{
 if(CL.busy)return;CL.busy=true;CL.err='';CL.draw();
 const AU=CL.plug('FirebaseAuthentication'),FS=CL.plug('FirebaseFirestore');
 try{
  if(!AU||!FS)throw new Error('Sign-in plugin missing');
  const r=await AU.signInWithGoogle(),u=r&&r.user;
  if(!u||!u.email)throw new Error('No email returned');
  if(u.emailVerified===false)throw new Error('Email not verified');
  const email=String(u.email).toLowerCase(),admin=await CL.probeAdmin(u);
  CL.ctx={email,admin};
  let ac=null;
  try{
   if(!admin){
    ac=await CL.getAcct(email);
    if(!ac){
     if(mode!=='up')throw new Error('No account for this Google account yet. Tap "Create account" to start your free trial.');
     const now=Date.now(),pr=CL.prof||{};
     ac={email,name:pr.name||u.displayName||'',status:'trial',exp:now+CLOUD.trialDays*864e5,created:now};
     const full=Object.assign({},ac,pr.biz?{biz:pr.biz}:{},pr.phone?{phone:pr.phone}:{});
     try{await CL.race(FS.setDocument({reference:'accts/'+email,data:full}),15000);ac=full}
     catch(x){if(!CL.denied(x))throw x;await CL.race(FS.setDocument({reference:'accts/'+email,data:ac}),15000)} /* older rules: basic fields only */
    }
    if(!CL.okAcct(ac))throw new Error(CL.why(ac)+' Ask the admin to activate your account.');
    await CL.phoneLimit();
   }
   await CL.register(u,1);
  }catch(e){
   try{await AU.signOut()}catch(x){}
   throw CL.denied(e)?new Error('Access denied. Ask the admin.'):e;
  }
  if(typeof SY!=='undefined')SY.owner(email);
  CL.setAuth({email,name:u.displayName||'',uid:u.uid,at:Date.now(),admin,exp:ac?ac.exp:0,status:ac?ac.status:'admin',lab:ac?!!ac.lab:true});
  const pr=CL.prof||{};if(mode==='up'&&pr.biz&&!db.biz.name){db.biz.name=pr.biz;db.biz.phone=db.biz.phone||pr.phone||'';save()}
 }catch(e){
  if(!/cancel/i.test(CL.msg(e)))CL.err=CL.msg(e);
 }
 CL.ctx=null;CL.busy=false;CL.draw();
};
CL.lock=async msg=>{
 try{const AU=CL.plug('FirebaseAuthentication');if(AU)await AU.signOut()}catch(e){}
 CL.setAuth(null);CL.list=null;CL.err=msg;CL.draw();
};
CL.signOut=async()=>{
 if(!confirm('Sign out of this phone? Your bills stay on this phone.'))return;
 try{const AU=CL.plug('FirebaseAuthentication');if(AU)await AU.signOut()}catch(e){}
 CL.setAuth(null);CL.list=null;CL.draw();
};
/* on open / resume: re-check the account (expired or revoked) and this phone */
CL.check=async()=>{
 const a=CL.auth();if(!a||a.emp||!CL.native()||!CL.online())return;   /* employees are checked in emp.js */
 const FS=CL.plug('FirebaseFirestore');if(!FS)return;
 try{
  if(a.admin===undefined){a.admin=await CL.probeAdmin(a);CL.setAuth(a);drawNav()}
  if(!a.admin){
   const ac=await CL.getAcct(CL.mail());
   if(!CL.okAcct(ac))return CL.lock(CL.why(ac)+' Ask the admin to activate your account.');
   if(ac.exp!==a.exp||ac.status!==a.status||!!ac.lab!==!!a.lab){const lc=!!ac.lab!==!!a.lab;a.exp=ac.exp;a.status=ac.status;a.lab=!!ac.lab;CL.setAuth(a);if(typeof SY!=='undefined')SY.ui();if(lc)try{render()}catch(e){}}
  }
  const r=await CL.race(FS.getDocument({reference:CL.path('devices',CL.devId())}),12000);
  const d=r&&r.snapshot&&r.snapshot.data;
  if(d&&d.revoked)return CL.lock('This phone was removed from the account. Sign in again to continue.');
  if(!d&&!a.admin)await CL.phoneLimit();
  await CL.register(a,!d);
 }catch(e){
  if(CL.denied(e))CL.lock('Access denied. Ask the admin.');
  else if(/Already signed in/.test(CL.msg(e)))CL.lock(CL.msg(e));
 }
};
CL.load=async()=>{
 const FS=CL.plug('FirebaseFirestore');if(!FS||!CL.auth())return;
 try{const r=await CL.race(FS.getCollection({reference:CL.path('devices')}),12000);CL.list=r.snapshots.map(s=>({id:s.id,...s.data}))}
 catch(e){CL.list=[];CL.err=CL.msg(e)}
 if(['settings','set'].includes(location.hash.slice(2).split('/')[0]))render();
};
CL.remove=async id=>{
 const FS=CL.plug('FirebaseFirestore');if(!FS)return;
 try{await CL.race(FS.updateDocument({reference:CL.path('devices',id),data:{revoked:true,revokedAt:Date.now()}}));toast('Phone removed');CL.load()}
 catch(e){toast('Failed: '+CL.msg(e),1)}
};
CL.ago=t=>{if(!t)return 'never';const d=Math.floor((Date.now()-t)/864e5);return d<1?'today':d===1?'yesterday':d+' days ago'};

/* ---- login / sign-up screens ---- */
const GLOGO='<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
CL.draw=()=>{
 const g=$('#gate');
 if(CL.expired()){const a=CL.auth();CL.err=CL.why({status:a.status,exp:a.exp})+' Ask the admin to activate your account.';CL.setAuth(null)}
 const need=CLOUD.on&&CL.native()&&!CL.auth();
 g.className=need?'on':'';
 document.body.classList.toggle('locked',need);
 if(!need){g.innerHTML='';if(CL.wasLocked){CL.wasLocked=0;render();CL.check();if(typeof SY!=='undefined')SY.boot()}return}
 CL.wasLocked=1;
 if(CL.view==='emp'&&typeof EL!=='undefined'){g.innerHTML=EL.html();return}
 const up=CL.view==='up',d=CL.busy?' disabled':'',p=CL.prof||{};
 const err=CL.err?`<div class="gerr" role="alert"><span>\u26A0\uFE0F</span><div>${esc(CL.err)}</div></div>`:'';
 const gb=(act,t)=>`<button class="gbtn" data-act="${act}"${d}>${CL.busy?'<span class="spin"></span>Please wait\u2026':GLOGO+'<span>'+t+'</span>'}</button>`;
 g.innerHTML=`<div class="gw"><div class="gtop"><div class="glogo">\u2702\uFE0F</div><h1>TailorBill</h1><p>${up?'Create your account':'Welcome back'}</p></div>
  <div class="gsheet">${up?`
   <h2>Start your ${CLOUD.trialDays}-day free trial</h2>
   <ul class="gfeat"><li>No card needed</li><li>Bills, orders and tailoring in one app</li><li>Works offline after the first login</li></ul>
   ${err}
   <label>Your name<input id="su_n" autocomplete="name" value="${esc(p.name)}" placeholder="e.g. Mujahid"></label>
   <label>Business name<input id="su_b" value="${esc(p.biz)}" placeholder="e.g. ADDLI Uniforms"></label>
   <label>Phone number<input id="su_p" type="tel" inputmode="tel" autocomplete="tel" value="${esc(p.phone)}" placeholder="10 digit mobile"></label>
   ${gb('clUp','Sign up with Google')}
   <p class="gsw">Already have an account? <a data-act="clShow" data-id="in">Log in</a></p>`:`
   <h2>Log in</h2>
   <p class="mut">Use the Google account you registered with.</p>
   ${err}
   ${gb('clIn','Log in with Google')}
   <div class="gor"><span>New here?</span></div>
   <button class="gbtn alt" data-act="clShow" data-id="up"${d}>Create account \u00B7 ${CLOUD.trialDays} days free</button>
   <p class="gsw">Working for someone? <a data-act="clShow" data-id="emp">Employee login</a></p>`}
   <p class="mut gfoot">Internet is needed to log in. After that the app works offline.</p></div></div>`;
};
A.clShow=v=>{CL.view=v;CL.err='';if(v==='emp'&&typeof EL!=='undefined'){EL.step='code';EL.err='';EL.busy=0}CL.draw()};
A.clIn=()=>CL.signIn('in');
A.clUp=()=>{
 const v=id=>(($('#'+id)||{}).value||'').trim();
 CL.prof={name:v('su_n'),biz:v('su_b'),phone:v('su_p')};
 if(CL.prof.name.length<2)CL.err='Enter your name.';
 else if(CL.prof.biz.length<2)CL.err='Enter your business name.';
 else if(!/^[+\d][\d\s-]{8,}$/.test(CL.prof.phone))CL.err='Enter a valid phone number.';
 else return CL.signIn('up');
 CL.draw();
};
A.clOut=()=>CL.signOut();
A.clRef=()=>CL.load();
A.clRm=id=>{if(id===CL.devId())return;if(confirm('Remove this phone? It will be asked to sign in again.'))CL.remove(id)};

/* ---- Settings card ---- */
window.cloudCard=()=>{
 if(!CLOUD.on)return '';
 if(!CL.native())return `<div class="card"><h3>Google account</h3><p class="mut">Sign-in and phone sync work in the installed app only.</p></div>`;
 const a=CL.auth();if(!a)return '';
 if(CL.list===null)setTimeout(CL.load,50);
 const plan=a.admin?'Admin':a.status==='trial'?`Free trial \u00B7 ${CL.left(a.exp)} day(s) left (ends ${CL.D(a.exp)})`:`Active \u00B7 ${CL.left(a.exp)} day(s) left (ends ${CL.D(a.exp)})`;
 const me=CL.devId(),rows=(CL.list||[]).slice().sort((x,y)=>(y.lastSeen||0)-(x.lastSeen||0)).map(d=>{
  const old=d.lastSeen&&(Date.now()-d.lastSeen)>CLOUD.staleDays*864e5,gone=d.revoked;
  return `<div class="dev${gone?' gone':''}"><div><b>${esc(d.name||'Phone')}</b>${d.id===me?' <span class="tg">This phone</span>':''}<div class="mut">seen ${CL.ago(d.lastSeen)}</div>${gone?'<div class="mut">Removed</div>':old?`<div class="warn">Not seen for ${CLOUD.staleDays}+ days - remove it if lost</div>`:''}</div>${d.id!==me&&!gone?`<button class="b sm del" data-act="clRm" data-id="${esc(d.id)}">Remove</button>`:''}</div>`}).join('');
 return `<div class="card"><h3>Google account</h3><p class="mut">Signed in as <b>${esc(a.email)}</b><br>${plan}</p>
  <div id="devs">${CL.list===null?'<p class="mut">Loading phones\u2026</p>':rows||'<p class="mut">No phones listed.</p>'}</div>
  ${CL.err&&CL.list&&!CL.list.length?`<div class="gerr">${esc(CL.err)}</div>`:''}
  <div class="bar" style="margin-top:8px"><button class="b" data-act="clRef">Refresh</button><button class="b del" data-act="clOut">Sign out</button></div></div>${typeof SY!=='undefined'?SY.card():''}`;
};

/* ---- Admin tab: accounts, time limits, revoke ---- */
CL.acs=null;
CL.loadAcs=async()=>{
 const FS=CL.plug('FirebaseFirestore');if(!FS||!CL.isAdmin())return;
 try{const r=await CL.race(FS.getCollection({reference:'accts'}),12000);CL.acs=r.snapshots.map(s=>({id:s.id,...s.data}));CL.aerr=''}
 catch(e){CL.acs=[];CL.aerr=CL.msg(e)}
 if((location.hash.slice(2)||'dash')==='admin')render();
};
const DUR=[['w','1 week'],['m','1 month'],['q','3 months'],['h','6 months'],['y','1 year'],['c','Custom date']];
const durSel=id=>`<select id="${id}_d">${sel('m',DUR)}</select><input type="date" id="${id}_c" min="${today()}">`;
const durGet=id=>{
 const k=$('#'+id+'_d').value,d=new Date();
 if(k==='w')d.setDate(d.getDate()+7);
 else if(k==='m')d.setMonth(d.getMonth()+1);
 else if(k==='q')d.setMonth(d.getMonth()+3);
 else if(k==='h')d.setMonth(d.getMonth()+6);
 else if(k==='y')d.setFullYear(d.getFullYear()+1);
 else{const v=$('#'+id+'_c').value;if(!v)return 0;const x=new Date(v+'T23:59:59');if(isNaN(x)||x<=new Date())return 0;return x.getTime()}
 return d.getTime();
};
R.admin=()=>{
 if(!CL.isAdmin()){go('#/dash');return}
 if(CL.acs===null)setTimeout(CL.loadAcs,50);
 const now=Date.now();
 const rows=(CL.acs||[]).slice().sort((a,b)=>(b.created||0)-(a.created||0)).map((a,i)=>{
  const bd=a.status==='revoked'?['Revoked','er']:a.exp<=now?['Ended','er']:a.status==='trial'?['Trial','wa']:['Active','ok'];
  const line=a.status==='revoked'?'Stopped':a.exp>now?CL.left(a.exp)+' day(s) left \u00B7 ends '+CL.D(a.exp):'Ended '+CL.D(a.exp);
  return `<div class="acct"><div><b>${esc(a.email||a.id)}</b> <span class="bdg ${bd[1]}">${bd[0]}</span><div class="mut">${esc([a.name,a.biz,a.phone].filter(Boolean).join(' \u00B7 '))}${a.name||a.biz||a.phone?' \u00B7 ':''}${line}</div></div>
   <div class="dr2">${durSel('x'+i)}</div>
   <div class="bar"><button class="b sm pri" data-act="acSet" data-id="${esc(a.id)}" data-x="x${i}">Activate</button>${a.status!=='revoked'?`<button class="b sm del" data-act="acRev" data-id="${esc(a.id)}">Revoke</button>`:''}<button class="b sm${a.lab?' pri':''}" data-act="acLab" data-id="${esc(a.id)}">Labour: ${a.lab?'ON':'OFF'}</button><button class="b sm" data-act="acPh" data-id="${esc(a.id)}">Reset phones</button></div></div>`}).join('');
 app.innerHTML=`<h2>Admin</h2>
  <div class="card"><h3>Accounts</h3><p class="mut">New sign-ups get ${CLOUD.trialDays} days free. When time ends or you revoke, the account is locked. Activate again any time.</p>
  ${CL.acs===null?'<p class="mut">Loading\u2026</p>':rows||'<p class="mut">No accounts yet.</p>'}
  ${CL.aerr?`<div class="gerr">${esc(CL.aerr)}</div>`:''}
  <div class="bar" style="margin-top:8px"><button class="b" data-act="acRef">Refresh</button></div></div>
  <div class="card"><h3>Add a person</h3><p class="mut">Type their exact Gmail address and choose how long they can use the app.</p>
  <div class="g"><label class="w2">Gmail address<input id="u_e" type="email" autocapitalize="off" autocomplete="off"></label><label class="w2">Name (optional)<input id="u_n"></label></div>
  <div class="dr2" style="margin-top:8px">${durSel('nw')}</div>
  <button class="b pri" data-act="acAdd" style="margin-top:8px">Add person</button></div>`;
};
CL.acWrite=async(email,data,msg)=>{
 const FS=CL.plug('FirebaseFirestore');
 if(!CL.online())return toast('Internet needed',1);
 try{await CL.race(FS.setDocument({reference:'accts/'+email,data,merge:true}),12000);toast(msg);CL.loadAcs()}
 catch(x){toast('Failed: '+CL.msg(x),1)}
};
A.acRef=()=>CL.loadAcs();
A.acAdd=()=>{
 const e=gv('u_e').toLowerCase(),n=gv('u_n'),exp=durGet('nw');
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))return toast('Enter a valid Gmail address',1);
 if(!exp)return toast('Choose a custom date in the future',1);
 CL.acWrite(e,{email:e,name:n,status:'active',exp,created:Date.now(),by:'admin'},e+' added until '+CL.D(exp));
};
A.acSet=(id,b)=>{
 const exp=durGet(b.dataset.x);if(!exp)return toast('Choose a custom date in the future',1);
 CL.acWrite(id,{status:'active',exp,by:'admin'},id+' active until '+CL.D(exp));
};
A.acLab=id=>{const a=(CL.acs||[]).find(x=>x.id===id),on=!(a&&a.lab);CL.acWrite(id,{lab:on,by:'admin'},'Labour management '+(on?'ON':'OFF')+' for '+id)};
A.acRev=id=>{if(confirm('Revoke '+id+'? They are locked at once.'))CL.acWrite(id,{status:'revoked',by:'admin'},id+' revoked')};
A.acPh=async id=>{
 if(!confirm('Remove all phones of '+id+'? They must sign in again.'))return;
 const FS=CL.plug('FirebaseFirestore');
 try{
  const r=await CL.race(FS.getCollection({reference:'accts/'+id+'/devices'}),12000);
  for(const s of r.snapshots)await FS.updateDocument({reference:s.path,data:{revoked:true,revokedAt:Date.now()}});
  toast('Phones reset');
 }catch(x){toast('Failed: '+CL.msg(x),1)}
};

/* ---- start-up and resume ---- */
CL.draw();
CL.check();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&(!CL.last||Date.now()-CL.last>18e5)){CL.last=Date.now();CL.draw();CL.check()}});
window.addEventListener('online',()=>CL.check());
