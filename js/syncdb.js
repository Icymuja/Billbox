/* ===== Cloud sync (stage 2): records <-> Firestore, central bill numbers =====
   Each customer / product / bill / order ... is one cloud record (JSON text) with a timestamp.
   Newest edit wins. Deleted items travel as tombstones. Final bill numbers come from one counter
   in the cloud, so two phones can never issue the same number. Offline bills are DRAFT-xxxx until
   the phone is online. GST bills (INV) are never created offline. */
const SY={K:'invapp_sync',st:{on:0,base:{},pull:0,last:0},err:'',quiet:0,lid:null,q:Promise.resolve(),queued:0,tm:0};
const SK={d:'docs',c:'clients',p:'products',t:'terms',g:'garments',f:'fabrics',w:'tailors',x:'exps',a:'asg',y:'lpay'};
const CATK={p:1,g:1,f:1}; /* products, garments, fabrics: the admin's list is shared to every account (one way) */
CLOUD.project='tailorbill-e959a';
SY.load=()=>{try{const s=JSON.parse(localStorage.getItem(SY.K)||'null');if(s&&s.base)SY.st=s}catch(e){}};
SY.keep=()=>{try{localStorage.setItem(SY.K,JSON.stringify(SY.st))}catch(e){}};
SY.on=()=>!!(CLOUD.on&&CL.native()&&CL.auth()&&SY.st.on);
SY.net=()=>navigator.onLine!==false;
SY.needOnline=()=>SY.on()&&!SY.net();
SY.hash=r=>{const s=JSON.stringify(r);let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return h+'.'+s.length};
SY.setRec=()=>({id:'biz',biz:db.biz,seq:Object.fromEntries(TKEYS.map(t=>[t,{prefix:db.seq[t].prefix,pad:db.seq[t].pad}]))});
SY.get=key=>{const i=key.indexOf(':'),k=key.slice(0,i),id=key.slice(i+1);return k==='s'?SY.setRec():(db[SK[k]]||[]).find(r=>r.id===id)};
SY.recs=()=>{const m={'s:biz':SY.setRec()};for(const k in SK)(db[SK[k]]||[]).forEach(r=>{if(r&&r.id&&!r._cat)m[k+':'+r.id]=r});return m};
SY.qsave=()=>{SY.quiet=1;try{save()}finally{SY.quiet=0}};
SY.serial=f=>{const p=SY.q.then(f);SY.q=p.catch(()=>{});return p};

/* --- central counter: atomic +1 in the cloud (REST, so it fails cleanly when offline) --- */
SY.counter=async t=>{
 const AU=CL.plug('FirebaseAuthentication');
 const tk=(await AU.getIdToken()).token;
 const name=`projects/${CLOUD.project}/databases/(default)/documents/${CL.path('counters',t)}`;
 const url=`https://firestore.googleapis.com/v1/projects/${CLOUD.project}/databases/(default)/documents:commit`;
 const body={writes:[{update:{name,fields:{}},updateMask:{fieldPaths:[]},updateTransforms:[{fieldPath:'n',increment:{integerValue:'1'}}]}]};
 const H=CL.plug('CapacitorHttp');let status,data;
 const viaFetch=async()=>{const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+tk,'Content-Type':'application/json'},body:JSON.stringify(body)});status=r.status;data=await r.json()};
 if(H&&H.request){
  try{const r=await H.request({url,method:'POST',headers:{Authorization:'Bearer '+tk,'Content-Type':'application/json'},data:body,connectTimeout:9000,readTimeout:9000});status=r.status;data=r.data}
  catch(e){if(/unimplemented|not implemented/i.test(CL.msg(e)))await viaFetch();else throw e}
 }else await CL.race(viaFetch(),10000);
 if(typeof data==='string'){try{data=JSON.parse(data)}catch(e){}}
 if(status<200||status>=300)throw new Error('Number service '+status+': '+((data&&data.error&&data.error.message)||'').slice(0,80));
 const v=data&&data.writeResults&&data.writeResults[0]&&data.writeResults[0].transformResults&&data.writeResults[0].transformResults[0];
 const n=v&&+v.integerValue;if(!n)throw new Error('Bad number reply');return n;
};
/* owner changes the next number: the cloud counter holds the last number used */
SY.setCounter=async(t,n)=>{const FS=CL.plug('FirebaseFirestore');await CL.race(FS.setDocument({reference:CL.path('counters',t),data:{n}}),15000)};
SY.fmt=(t,n)=>{const s=db.seq[t];return s.prefix+String(n).padStart(s.pad,'0')};
/* other documents refer to a bill by its number text; follow the change from DRAFT-x to the real number */
SY.renum=(a,b)=>{db.docs.forEach(x=>{['ref','from','ord','inv','invNo'].forEach(f=>{if(x[f]===a)x[f]=b});if(Array.isArray(x.dn))x.dn=x.dn.map(v=>v===a?b:v)})};
SY.numberOne=async d=>{
 const n=await SY.counter(d.type),old=d.no;
 d.seq=n;d.no=SY.fmt(d.type,n);d.draft=0;delete d.cr;
 const s=db.seq[d.type];if(n>=s.next)s.next=n+1;
 SY.renum(old,d.no);
};
/* number every draft, oldest first (creation order) */
SY.number=async()=>{
 const L=db.docs.filter(d=>d.draft).sort((x,y)=>(x.cr||0)-(y.cr||0));
 for(const d of L){await SY.numberOne(d);SY.qsave()}
};
/* used when saving a new bill: returns false if a GST bill could not get its number */
SY.numberNow=d=>SY.serial(async()=>{
 if(!d.draft)return true;
 if(!SY.net())return d.type!=='INV';
 try{await SY.number();await SY.numberOne(d);return true}
 catch(e){SY.err=CL.msg(e);return d.type!=='INV'}
});

/* --- find what changed on this phone (timestamps are taken when a change is first seen) --- */
SY.scan=()=>{
 const B=SY.st.base,R=SY.recs(),now=Date.now();
 for(const key in R){
  const h=SY.hash(R[key]),b=B[key];
  if(!b)B[key]={h:null,u:0,lu:now,cur:h};
  else if(h!==b.h){if(!b.lu||b.cur!==h||b.del){b.lu=now;b.cur=h;delete b.del}}
  else{delete b.lu;delete b.cur;delete b.del}
 }
 for(const key in B){
  if(R[key])continue;
  const b=B[key],j=key.indexOf(':'),a=db[SK[key.slice(0,j)]];
  /* the item still exists here but is now the admin's shared copy (same id): it is not deleted, just no longer mine */
  if(a&&a.some(x=>x.id===key.slice(j+1)&&x._cat)){delete B[key];continue}
  if(b.h==null)delete B[key];else if(!b.del){b.del=1;b.lu=now}
 }
};
SY.pending=()=>Object.values(SY.st.base).filter(b=>b.lu).length;
SY.push=async()=>{
 const FS=CL.plug('FirebaseFirestore'),B=SY.st.base,me=CL.devId();
 const pend=Object.keys(B).filter(k=>B[k].lu);if(!pend.length)return;
 const dels=pend.filter(k=>B[k].del).length,tot=Object.keys(B).length;
 if(dels>10&&dels>tot*0.2)throw new Error('Many items missing on this phone - sync paused. Check your data.');
 const R=SY.recs();
 for(let i=0;i<pend.length;i+=100){
  const part=pend.slice(i,i+100);
  const ops=part.map(key=>{
   const b=B[key],j=key.indexOf(':'),k=key.slice(0,j),id=key.slice(j+1),ref=(CATK[k]&&CL.isAdmin())?'catalog/'+k+'_'+id:CL.path('records',k+'_'+id);
   if(b.del)return{type:'set',reference:ref,data:{k,id,del:true,u:b.lu,by:me,sv:VER}};
   b.cur=SY.hash(R[key]);
   const rec=(CATK[k]&&CL.isAdmin()&&k==='f')?{...R[key],stock:0}:R[key]; /* the admin's own stock is never shared */
   return{type:'set',reference:ref,data:{k,id,d:JSON.stringify(rec),u:b.lu,by:me,sv:VER}};
  });
  await CL.race(FS.writeBatch({operations:ops}),25000);
  part.forEach(key=>{const b=B[key];if(b.del)delete B[key];else{b.h=b.cur;b.u=b.lu;delete b.lu;delete b.cur}});
  SY.keep();
 }
};

/* --- bring cloud changes onto this phone --- */
SY.put=(k,o)=>{
 if(k==='s'){
  db.biz=Object.assign({gstLabel:'GSTIN',defTpl:'1',accent:'#4f46e5',mfields:MF},o.biz);
  TKEYS.forEach(t=>{const p=o.seq&&o.seq[t];if(p){db.seq[t].prefix=p.prefix;db.seq[t].pad=p.pad}});return;
 }
 if(k==='d')payInit(o);
 const a=db[SK[k]],i=a.findIndex(x=>x.id===o.id);
 if(i<0)a.push(o);else a[i]=o;
 if(k==='d'&&!o.draft){const s=db.seq[o.type];if(s&&o.seq>=s.next)s.next=o.seq+1}
};
SY.apply=(list,src)=>{
 const B=SY.st.base,pk=src==='c'?'cpull':'pull';let ch=0,mx=SY.st[pk]||0;
 for(const r of list){
  if(!r||!r.k||!r.id)continue;
  if(r.u>mx)mx=r.u;
  if(r.sv>VER){SY.err='Update the app to receive all data';continue}
  const key=r.k+':'+r.id,b=B[key];
  if(b&&!b.lu&&(b.u||0)>=r.u)continue;      /* already have this version */
  if(b&&b.lu&&b.lu>=r.u)continue;           /* this phone's own edit is newer: it will be pushed */
  if(r.del){
   if(r.k!=='s'){const a=db[SK[r.k]],i=a.findIndex(x=>x.id===r.id);if(i>=0){a.splice(i,1);ch++}}
   delete B[key];continue;
  }
  let o;try{o=JSON.parse(r.d)}catch(e){continue}
  SY.put(r.k,o);B[key]={h:SY.hash(SY.get(key)),u:r.u};ch++;
 }
 SY.st[pk]=mx;
 if(ch){SY.qsave();SY.refresh()}
 SY.keep();return ch;
};
/* a normal account receives the admin's products / garments / fabrics (read only, never pushed back) */
SY.applyCat=list=>{
 const C=SY.st.cat2||(SY.st.cat2={});let ch=0,mx=SY.st.cpull||0;
 for(const r of list){
  if(!r||!CATK[r.k]||!r.id)continue;
  if(r.u>mx)mx=r.u;
  if(r.sv>VER)continue;
  const key=r.k+':'+r.id;
  if((C[key]||0)>=r.u)continue;
  C[key]=r.u;
  const a=db[SK[r.k]],i=a.findIndex(x=>x.id===r.id);
  if(r.del){if(i>=0&&a[i]._cat){a.splice(i,1);ch++}continue}
  let o;try{o=JSON.parse(r.d)}catch(e){continue}
  o._cat=1;if(r.k==='f')o.stock=i>=0?(+a[i].stock||0):0;if(i<0)a.push(o);else a[i]=o;ch++;
 }
 SY.st.cpull=mx;
 if(ch){SY.qsave();SY.refresh()}
 SY.keep();return ch;
};
/* redraw the screen after a remote change, but never while someone is typing or a form is open */
SY.refresh=()=>{
 const h=location.hash,ae=document.activeElement;
 if(/^#\/(new|edit)/.test(h))return;
 if($('#modal')&&$('#modal').innerHTML.trim())return;
 if(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&$('#app').contains(ae))return;
 try{render()}catch(e){}
};
SY.watch=async(ref,cursor,cb)=>{
 const FS=CL.plug('FirebaseFirestore');if(!FS)return;
 try{
  const id=await FS.addCollectionSnapshotListener({reference:ref,
   compositeFilter:{type:'and',queryConstraints:[{type:'where',fieldPath:'u',opStr:'>',value:Math.max(0,cursor-6e5)}]}},
   (ev,err)=>{if(err){SY.err=CL.msg(err);return}if(ev&&ev.snapshots)cb(ev.snapshots.map(s=>s.data).filter(Boolean))});
  SY.lids.push(id);
 }catch(e){SY.err=CL.msg(e)}
};
SY.lids=[];
SY.listen=async()=>{
 if(SY.lids.length||!SY.on())return;
 await SY.watch(CL.path('records'),SY.st.pull||0,l=>SY.apply(l));
 if(CL.isAdmin())await SY.watch('catalog',SY.st.cpull||0,l=>SY.apply(l,'c'));
};
SY.catListen=async()=>{if(SY.catOn||!CL.auth()||CL.isAdmin()||CL.isEmp&&CL.isEmp())return;SY.catOn=1;await SY.watch('catalog',SY.st.cpull||0,l=>SY.applyCat(l))};
SY.unlisten=async()=>{const FS=CL.plug('FirebaseFirestore');if(FS)for(const id of SY.lids){try{await FS.removeSnapshotListener({callbackId:id})}catch(e){}}SY.lids=[];SY.catOn=0};

/* --- one sync pass: number drafts, push changes --- */
SY.run=()=>{
 if(!SY.on()||SY.queued)return Promise.resolve();
 SY.queued=1;
 return SY.serial(async()=>{
  SY.queued=0;
  if(!SY.on()||!SY.net())return;
  SY.err='';
  if(CL.isAdmin()&&!SY.st.catm){for(const k in SY.st.base)if(CATK[k[0]]&&k[1]===':')SY.st.base[k].h='_';SY.st.catm=1}
  try{SY.scan();await SY.number();SY.scan();await SY.push();SY.st.last=Date.now()}
  catch(e){SY.err=CL.msg(e)}
  SY.keep();SY.ui();
 });
};
SY.touch=()=>{if(SY.quiet||!SY.on())return;clearTimeout(SY.tm);SY.tm=setTimeout(SY.run,1200)};
SY.ui=()=>{
 if(!['settings','set','dash',''].includes(location.hash.slice(2).split('/')[0]))return;
 const ae=document.activeElement;if(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName))return;
 try{render()}catch(e){}
};
SY.boot=()=>{SY.catListen();if(SY.on()){SY.run();SY.listen()}};
/* a different account on the same phone must never push the previous account's data */
SY.owner=e=>{
 const o=SY.st.owner;
 if(o&&o!==e){
  SY.unlisten();
  /* put the previous account's data and sync state away, bring this account's own back (or start empty) */
  try{localStorage.setItem('invapp_db_u_'+o,JSON.stringify({db,st:SY.st}))}catch(x){}
  let s=null;try{s=JSON.parse(localStorage.getItem('invapp_db_u_'+e)||'null')}catch(x){}
  db=norm(s&&s.db?s.db:{});SY.st=s&&s.st?s.st:{on:0,base:{},pull:0,last:0};
  try{localStorage.setItem(KEY,JSON.stringify(db))}catch(x){}
  try{render()}catch(x){}
 }
 SY.st.owner=e;SY.keep();
};

/* --- turn sync on for this phone --- */
SY.enable=async()=>{
 if(!CL.auth())return toast('Sign in first',1);
 if(!SY.net())return toast('Internet needed to turn on sync',1);
 const FS=CL.plug('FirebaseFirestore');if(!FS)return toast('Cloud plugin missing',1);
 SY.err='';
 try{
  const ini=await CL.race(FS.getDocument({reference:CL.path('meta','init')}),15000);
  if(!(ini.snapshot&&ini.snapshot.data)){
   /* first phone: its data becomes the cloud copy */
   if(!confirm('Upload this phone\'s data to the cloud and start sync?'))return;
   await CL.race(FS.writeBatch({operations:TKEYS.map(t=>({type:'set',reference:CL.path('counters',t),data:{n:Math.max(maxSeq(t),db.seq[t].next-1)}}))}),20000);
   SY.st={on:1,base:{},pull:0,last:0,owner:CL.mail()};
   await SY.run();
   if(SY.err)throw new Error(SY.err);
   await CL.race(FS.setDocument({reference:CL.path('meta','init'),data:{by:CL.devId(),at:Date.now(),v:VER}}),15000);
  }else{
   /* cloud already has data: this phone takes it */
   const has=db.docs.length||db.clients.length||db.products.length;
   if(has&&!confirm('The cloud already has data from another phone.\n\nThis phone\'s current data will be REPLACED by the cloud data. A backup copy is kept on this phone first. Continue?'))return;
   if(has){try{localStorage.setItem('invapp_db_prelink',JSON.stringify(db))}catch(e){}}
   db=norm({});SY.st={on:1,base:{},pull:0,last:0,owner:CL.mail()};
   const r=await CL.race(FS.getCollection({reference:CL.path('records')}),30000);
   SY.apply(r.snapshots.map(s=>s.data).filter(Boolean));
   await SY.run();
  }
  SY.st.on=1;SY.keep();await SY.unlisten();SY.st.cpull=0;SY.boot();toast('Sync is on');render();
 }catch(e){SY.st.on=0;SY.keep();SY.err=CL.msg(e);toast('Sync failed: '+SY.err,1);render()}
};
SY.disable=async()=>{
 if(!confirm('Turn sync off on this phone? Your data stays here.'))return;
 await SY.unlisten();SY.st={on:0,base:{},pull:0,last:0,owner:CL.mail()};SY.keep();render();
};

SY.card=()=>{
 const on=SY.on(),err=SY.err?`<div class="gerr">${esc(SY.err)}</div>`:'';
 if(!on)return `<div class="card"><h3>Phone sync</h3><p class="mut">Sync is off. Turn it on to share customers, bills and orders between your phones.</p>${err}<button class="b pri" data-act="syOn">Turn on sync</button></div>`;
 SY.scan();const p=SY.pending(),t=SY.st.last?new Date(SY.st.last).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}):'';
 return `<div class="card"><h3>Phone sync</h3><p class="mut">Sync is <b>on</b>. ${t?'Last sync '+t:'Not synced yet'}${p?' \u00B7 '+p+' waiting':''}</p>${err}
  <div class="bar"><button class="b pri" data-act="syNow">Sync now</button><button class="b" data-act="syOff">Turn off</button></div>
  <p class="mut">GST bills need internet. Other bills and orders can be made offline; they get their final number when the phone is online.</p></div>`;
};
A.syOn=()=>SY.enable();
A.syOff=()=>SY.disable();
A.syNow=()=>{if(!SY.net())return toast('No internet',1);SY.run()};

SY.load();
window.addEventListener('online',()=>SY.run());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')SY.run()});
SY.boot();
