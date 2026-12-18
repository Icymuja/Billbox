/* ===== Cloud (stage 1): Google sign-in + device registry =====
   The allowed Gmail list lives ONLY in firebase/firestore.rules (the server decides).
   Local data stays on the phone; nothing here uploads bills yet. */
const CLOUD={on:true,ws:'main',staleDays:14};
const CL={AK:'invapp_auth',DK:'invapp_dev',busy:false,list:null,err:''};
CL.native=()=>!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
CL.plug=n=>window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins[n];
CL.auth=()=>{try{return JSON.parse(localStorage.getItem(CL.AK)||'null')}catch(e){return null}};
CL.setAuth=v=>{try{v?localStorage.setItem(CL.AK,JSON.stringify(v)):localStorage.removeItem(CL.AK)}catch(e){}};
CL.devId=()=>{let d='';try{d=localStorage.getItem(CL.DK)||''}catch(e){}if(!d){d='d'+uid();try{localStorage.setItem(CL.DK,d)}catch(e){}}return d};
CL.devName=()=>{const m=/Android [\d.]+; ([^)]+)\)/.exec(navigator.userAgent||'');return 'Android '+(m?m[1].replace(/ Build.*/,'').trim():'phone')};
CL.path=(c,id)=>'ws/'+CLOUD.ws+'/'+c+(id?'/'+id:'');
CL.denied=e=>/permission|denied|insufficient/i.test(String((e&&(e.message||e.code))||e||''));
CL.msg=e=>String((e&&(e.message||e.errorMessage))||e||'').slice(0,120);
CL.race=(p,ms)=>Promise.race([p,new Promise((_,j)=>setTimeout(()=>j(new Error('No internet or slow network')),ms||15000))]);
CL.online=()=>navigator.onLine!==false;

/* write this phone into the device list (rules reject anyone not on the allowlist) */
CL.register=async(user,first)=>{
 const FS=CL.plug('FirebaseFirestore');if(!FS)throw new Error('Firestore plugin missing');
 const data={name:CL.devName(),email:user.email,appV:APPV,lastSeen:Date.now()};
 if(first){data.revoked=false;data.added=Date.now()}
 await CL.race(FS.setDocument({reference:CL.path('devices',CL.devId()),data,merge:true}));
};
/* The admin is whoever Firestore rules allow to write the users list; no admin email is kept in the app */
CL.isAdmin=()=>{const a=CL.auth();return !!(a&&a.admin)};
CL.probeAdmin=async u=>{
 const FS=CL.plug('FirebaseFirestore'),e=String(u.email).toLowerCase();
 try{await CL.race(FS.setDocument({reference:CL.path('users',e),data:{email:e,name:u.displayName||u.name||'',role:'admin',at:Date.now()},merge:true}),12000);return true}
 catch(x){return false}
};
CL.signIn=async()=>{
 if(CL.busy)return;CL.busy=true;CL.err='';CL.draw();
 const AU=CL.plug('FirebaseAuthentication');
 try{
  if(!AU)throw new Error('Sign-in plugin missing');
  const r=await AU.signInWithGoogle();
  const u=r&&r.user;
  if(!u||!u.email)throw new Error('No email returned');
  if(u.emailVerified===false)throw new Error('Email not verified');
  try{await CL.register(u,1)}
  catch(e){
   try{await AU.signOut()}catch(x){}
   throw CL.denied(e)?new Error('This Google account is not allowed. Ask the owner to add it.'):e;
  }
  CL.setAuth({email:u.email,name:u.displayName||'',uid:u.uid,at:Date.now(),admin:await CL.probeAdmin(u)});
 }catch(e){
  if(!/cancel/i.test(CL.msg(e)))CL.err=CL.msg(e);
 }
 CL.busy=false;CL.draw();
};
CL.signOut=async()=>{
 if(!confirm('Sign out of this phone? Your bills stay on this phone.'))return;
 try{const AU=CL.plug('FirebaseAuthentication');if(AU)await AU.signOut()}catch(e){}
 CL.setAuth(null);CL.list=null;CL.draw();
};
/* on open / resume: if this phone was removed from the list, lock it again */
CL.check=async()=>{
 const a=CL.auth();if(!a||!CL.native()||!CL.online())return;
 const FS=CL.plug('FirebaseFirestore');if(!FS)return;
 try{
  const r=await CL.race(FS.getDocument({reference:CL.path('devices',CL.devId())}),12000);
  const d=r&&r.snapshot&&r.snapshot.data;
  if(d&&d.revoked){
   try{const AU=CL.plug('FirebaseAuthentication');if(AU)await AU.signOut()}catch(e){}
   CL.setAuth(null);CL.err='This phone was removed from the account. Sign in again to continue.';CL.draw();return;
  }
  await CL.register(a,!d);
  if(a.admin===undefined){a.admin=await CL.probeAdmin(a);CL.setAuth(a);drawNav()}
 }catch(e){
  if(CL.denied(e)){CL.setAuth(null);CL.err='This account is no longer allowed.';CL.draw()}
 }
};
CL.load=async()=>{
 const FS=CL.plug('FirebaseFirestore');if(!FS||!CL.auth())return;
 try{const r=await CL.race(FS.getCollection({reference:CL.path('devices')}),12000);CL.list=r.snapshots.map(s=>({id:s.id,...s.data}))}
 catch(e){CL.list=[];CL.err=CL.msg(e)}
 if((location.hash.slice(2)||'dash')==='settings')render();
};
CL.remove=async id=>{
 const FS=CL.plug('FirebaseFirestore');if(!FS)return;
 try{await CL.race(FS.updateDocument({reference:CL.path('devices',id),data:{revoked:true,revokedAt:Date.now()}}));toast('Phone removed');CL.load()}
 catch(e){toast('Failed: '+CL.msg(e),1)}
};
CL.ago=t=>{if(!t)return 'never';const d=Math.floor((Date.now()-t)/864e5);return d<1?'today':d===1?'yesterday':d+' days ago'};

/* sign-in screen: shown on the phone until a Google account has been accepted */
CL.draw=()=>{
 const g=$('#gate'),need=CLOUD.on&&CL.native()&&!CL.auth();
 g.className=need?'on':'';
 document.body.classList.toggle('locked',need);
 if(!need){g.innerHTML='';if(CL.wasLocked){CL.wasLocked=0;render();CL.check();if(typeof SY!=='undefined')SY.boot()}return}
 CL.wasLocked=1;
 g.innerHTML=`<div class="gbox"><div class="glogo">\u2702\uFE0F</div><h1>TailorBill</h1>
  <p>Sign in with your Google account to use this app.</p>
  ${CL.err?`<div class="gerr">${esc(CL.err)}</div>`:''}
  <button class="b pri big" data-act="clIn"${CL.busy?' disabled':''}>${CL.busy?'Please wait\u2026':'Sign in with Google'}</button>
  <p class="mut">Needs internet once. After that the app works offline.</p></div>`;
};
A.clIn=()=>CL.signIn();
A.clOut=()=>CL.signOut();
A.clRef=()=>CL.load();
A.clRm=id=>{if(id===CL.devId())return;if(confirm('Remove this phone? It will be asked to sign in again.'))CL.remove(id)};

/* Settings card (called from R.settings) */
window.cloudCard=()=>{
 if(!CLOUD.on)return '';
 if(!CL.native())return `<div class="card"><h3>Google account</h3><p class="mut">Sign-in and phone sync work in the installed app only.</p></div>`;
 const a=CL.auth();if(!a)return '';
 if(CL.list===null)setTimeout(CL.load,50);
 const me=CL.devId(),rows=(CL.list||[]).slice().sort((x,y)=>(y.lastSeen||0)-(x.lastSeen||0)).map(d=>{
  const old=d.lastSeen&&(Date.now()-d.lastSeen)>CLOUD.staleDays*864e5,gone=d.revoked;
  return `<div class="dev${gone?' gone':''}"><div><b>${esc(d.name||'Phone')}</b>${d.id===me?' <span class="tg">This phone</span>':''}<div class="mut">${esc(d.email||'')} \u00B7 seen ${CL.ago(d.lastSeen)}</div>${gone?'<div class="mut">Removed</div>':old?`<div class="warn">Not seen for ${CLOUD.staleDays}+ days - remove it if lost</div>`:''}</div>${d.id!==me&&!gone?`<button class="b sm del" data-act="clRm" data-id="${esc(d.id)}">Remove</button>`:''}</div>`}).join('');
 return `<div class="card"><h3>Google account</h3><p class="mut">Signed in as <b>${esc(a.email)}</b></p>
  <div id="devs">${CL.list===null?'<p class="mut">Loading phones\u2026</p>':rows||'<p class="mut">No phones listed.</p>'}</div>
  ${CL.err&&CL.list&&!CL.list.length?`<div class="gerr">${esc(CL.err)}</div>`:''}
  <div class="bar" style="margin-top:8px"><button class="b" data-act="clRef">Refresh</button><button class="b del" data-act="clOut">Sign out</button></div></div>${typeof SY!=='undefined'?SY.card():''}`;
};

/* ---- Admin tab: the admin adds / removes the Gmail accounts that may use the app ---- */
CL.users=null;
CL.loadUsers=async()=>{
 const FS=CL.plug('FirebaseFirestore');if(!FS||!CL.isAdmin())return;
 try{const r=await CL.race(FS.getCollection({reference:CL.path('users')}),12000);CL.users=r.snapshots.map(s=>({id:s.id,...s.data}))}
 catch(e){CL.users=[];CL.uerr=CL.msg(e)}
 if((location.hash.slice(2)||'dash')==='admin')render();
};
R.admin=()=>{
 if(!CL.isAdmin()){go('#/dash');return}
 if(CL.users===null)setTimeout(CL.loadUsers,50);
 const me=String((CL.auth()||{}).email||'').toLowerCase();
 const rows=(CL.users||[]).slice().sort((a,b)=>(a.at||0)-(b.at||0)).map(u=>`<div class="dev"><div><b>${esc(u.email||u.id)}</b>${u.id===me?' <span class="tg">Admin (you)</span>':''}<div class="mut">${esc(u.name||'')}</div></div>${u.id!==me?`<button class="b sm del" data-act="usDel" data-id="${esc(u.id)}">Remove</button>`:''}</div>`).join('');
 app.innerHTML=`<h2>Admin</h2><div class="card"><h3>People who can use this app</h3>
  ${CL.users===null?'<p class="mut">Loading\u2026</p>':rows||'<p class="mut">No one added yet.</p>'}
  ${CL.uerr?`<div class="gerr">${esc(CL.uerr)}</div>`:''}</div>
  <div class="card"><h3>Add a person</h3><p class="mut">Type their exact Gmail address. They can then sign in on their phone.</p>
  <div class="g"><label class="w2">Gmail address<input id="u_e" type="email" autocapitalize="off" autocomplete="off"></label><label class="w2">Name (optional)<input id="u_n"></label></div>
  <button class="b pri" data-act="usAdd" style="margin-top:8px">Add person</button></div>`;
};
A.usAdd=async()=>{
 const e=gv('u_e').toLowerCase(),n=gv('u_n'),FS=CL.plug('FirebaseFirestore');
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))return toast('Enter a valid Gmail address',1);
 if(!CL.online())return toast('Internet needed',1);
 try{await CL.race(FS.setDocument({reference:CL.path('users',e),data:{email:e,name:n,role:'user',at:Date.now()}}),12000);toast(e+' added');CL.uerr='';CL.loadUsers()}
 catch(x){toast('Failed: '+CL.msg(x),1)}
};
A.usDel=async id=>{
 if(!confirm('Remove '+id+'? Their phones will be locked.'))return;
 const FS=CL.plug('FirebaseFirestore');
 try{
  await CL.race(FS.deleteDocument({reference:CL.path('users',id)}),12000);
  const r=await CL.race(FS.getCollection({reference:CL.path('devices')}),12000);
  for(const s of r.snapshots)if(String((s.data||{}).email||'').toLowerCase()===id)await FS.updateDocument({reference:s.path,data:{revoked:true,revokedAt:Date.now()}});
  toast('Removed');CL.loadUsers();
 }catch(x){toast('Failed: '+CL.msg(x),1)}
};

/* start-up and resume */
CL.draw();
CL.check();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&(!CL.last||Date.now()-CL.last>18e5)){CL.last=Date.now();CL.check()}});
window.addEventListener('online',()=>CL.check());
