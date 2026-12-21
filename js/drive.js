/* Google Drive backup. Files go to the app's hidden Drive folder (scope drive.appdata):
   only TailorBill can see them, they never show in the user's own Drive files. */
const DV={SC:'https://www.googleapis.com/auth/drive.appdata',API:'https://www.googleapis.com/drive/v3/files',KEEP:10,busy:0};
DV.lk=()=>'tb_drive_last:'+(CL.mail?CL.mail():'');
DV.last=()=>{try{return +localStorage.getItem(DV.lk())||0}catch(e){return 0}};
DV.tok=async()=>{
 const AU=CL.plug&&CL.plug('FirebaseAuthentication');
 if(!AU)throw new Error('Available in the installed app only');
 const r=await AU.signInWithGoogle({scopes:[DV.SC],skipNativeAuth:true});
 const t=r&&r.credential&&r.credential.accessToken;
 if(!t)throw new Error('Google did not give Drive access. Allow it and try again');
 return t;
};
DV.req=async(m,url,tok,body,ct)=>{
 const h={Authorization:'Bearer '+tok};if(ct)h['Content-Type']=ct;
 const C=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.CapacitorHttp;let st,data;
 if(C){const r=await C.request({url,method:m,headers:h,data:body});st=r.status;data=r.data}
 else{const r=await fetch(url,{method:m,headers:h,body});st=r.status;const tx=await r.text();try{data=JSON.parse(tx)}catch(e){data=tx}}
 if(typeof data==='string'&&/^\s*[{[]/.test(data)){try{data=JSON.parse(data)}catch(e){}}
 if(st>=300){const msg=data&&data.error&&data.error.message||'';throw new Error('Drive '+st+(msg?': '+msg:'')+(st===403&&/not been used|disabled/i.test(msg)?' - enable the Google Drive API for this project':''))}
 return data;
};
DV.list=async tok=>{
 const r=await DV.req('GET',DV.API+'?spaces=appDataFolder&orderBy='+encodeURIComponent('createdTime desc')+'&pageSize=30&fields='+encodeURIComponent('files(id,name,createdTime,size)'),tok);
 return (r&&r.files)||[];
};
DV.up=async(tok,name,text)=>{
 const b='tbb'+Date.now(),meta=JSON.stringify({name,parents:['appDataFolder'],mimeType:'application/json'});
 const body='--'+b+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+meta+'\r\n--'+b+'\r\nContent-Type: application/json\r\n\r\n'+text+'\r\n--'+b+'--';
 return DV.req('POST','https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',tok,body,'multipart/related; boundary='+b);
};
A.dvBackup=async()=>{
 if(DV.busy)return;DV.busy=1;toast('Backing up to Google Drive\u2026');
 try{
  const tok=await DV.tok(),d=new Date(),p=n=>String(n).padStart(2,'0');
  const name='tailorbill-'+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes())+'.json';
  await DV.up(tok,name,JSON.stringify(db));
  try{const L=await DV.list(tok);for(const f of L.slice(DV.KEEP))await DV.req('DELETE',DV.API+'/'+f.id,tok)}catch(e){}
  try{localStorage.setItem(DV.lk(),String(Date.now()))}catch(e){}
  if(typeof NT!=='undefined')NT.bk();
  toast('Backed up to Google Drive');
 }catch(e){toast('Backup failed: '+(CL.msg?CL.msg(e):e.message),1)}
 DV.busy=0;if(routeOf()==='set')try{render()}catch(e){}
};
A.dvList=async()=>{
 if(DV.busy)return;DV.busy=1;
 try{
  const tok=await DV.tok(),L=await DV.list(tok);DV.tk=tok;
  modal(`<h3>Restore from Google Drive</h3>${L.length?L.map(f=>`<div class="card"><div class="row" style="margin:0"><div><b>${esc(fd((f.createdTime||'').slice(0,10)))}</b><small> ${esc(new Date(f.createdTime).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}))} \u00B7 ${Math.max(1,Math.round((+f.size||0)/1024))} KB</small></div><button class="b sm" data-act="dvRestore" data-id="${f.id}">Restore</button></div></div>`).join(''):'<p class="mut">No backups found for this Google account.</p>'}<div class="bar"><button class="b" data-act="close">Close</button></div>`);
 }catch(e){toast('Could not open Drive: '+(CL.msg?CL.msg(e):e.message),1)}
 DV.busy=0;
};
A.dvRestore=async id=>{
 if(syOn())return toast('Turn sync off before restoring a backup',1);
 if(!confirm('Replace ALL current data on this phone with this backup?'))return;
 try{
  let d=await DV.req('GET',DV.API+'/'+id+'?alt=media',DV.tk);
  if(typeof d==='string')d=JSON.parse(d);
  if(!d||!Array.isArray(d.docs)||!Array.isArray(d.clients))throw new Error('Not a TailorBill backup');
  try{localStorage.setItem('invapp_db_prerestore',JSON.stringify(db))}catch(e){}
  db=norm(d);
  if(save()){closeM();toast('Backup restored');render()}
 }catch(e){toast('Restore failed: '+(CL.msg?CL.msg(e):e.message),1)}
};
DV.card=()=>{
 const l=DV.last();
 return `<div class="card"><h3>Google Drive backup</h3><p class="mut">Saved in a private app folder of your Google account. Nobody else, and no other app, can open it. The latest ${DV.KEEP} backups are kept.${l?' Last backup: '+esc(new Date(l).toLocaleString()):' No backup yet.'}</p><div class="bar"><button class="b pri" data-act="dvBackup">Back up now</button><button class="b" data-act="dvList">Restore</button></div></div>`;
};
