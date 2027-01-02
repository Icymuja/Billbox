'use strict';
/* =====================================================================
   TailorBill hub screens (3.8): Home with live status + alerts, Notifications,
   Orders hub, Billing hub, Settings pages, and one combined item list
   (products + stitching from garment types + fabrics).
   Load order: core, docs, views, orders, reports, hub, sync, syncdb, app
   ===================================================================== */
const dstr=n=>new Date(Date.now()+n*864e5-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
const dueDef=t=>{const n=isOrd(t)?+db.biz.delDays:isInv(t)?+db.biz.dueDays:0;return n>0?dstr(n):''};
const rupee=v=>'\u20B9'+n2(v).replace(/\.00$/,'');
const routeOf=()=>location.hash.slice(2).split('/')[0]||'dash';
const bal=d=>Math.max(total(d)-(isInv(d.type)?(+d.paid||0):(+d.adv||0)),0);
const who=d=>(d.cu&&(d.cu.company||d.cu.name))||'';
const READY=['Completed','Ready','Trial Ready'];
const hasCl=()=>typeof CL!=='undefined'&&CL.native();
/* redraw the current screen unless someone is typing or a form is open */
const softRender=()=>{
 const ae=document.activeElement;
 if(/^#\/(new|edit)/.test(location.hash))return;
 if($('#modal')&&$('#modal').classList.contains('on'))return;
 if(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&$('#app').contains(ae))return;
 try{render()}catch(e){}
};
/* which bottom tab a screen belongs to */
const tabOf=(p,a)=>{
 if(p==='dash'||p==='notif')return 'dash';
 if(['orders','workshop','tailors','garments','fabrics','assign','person'].includes(p))return 'orders';
 if(['billing','clients','products','terms','expenses','money'].includes(p))return 'billing';
 if(p==='reports'||p==='admin')return p;
 if(p==='settings'||p==='set'||p==='update')return 'settings';
 if(p==='drafts')return a==='ord'?'orders':'billing';
 if(p==='draft')return 'orders';
 if(p==='list'||p==='new')return isOrd(a)?'orders':'billing';
 if(p==='view'||p==='edit'){const d=find(a);return d&&isOrd(d.type)?'orders':'billing'}
 return 'dash';
};

/* ---------- Notifications: worked out from your data, nothing to type ---------- */
const NT={K:'invapp_nt',B:'invapp_lastbk'};
NT.rd=()=>{try{return JSON.parse(localStorage.getItem(NT.K)||'{}')}catch(e){return{}}};
NT.wr=o=>{try{localStorage.setItem(NT.K,JSON.stringify(o))}catch(e){}};
NT.bk=()=>{try{localStorage.setItem(NT.B,String(Date.now()))}catch(e){}};
NT.items=()=>{
 const L=[],t0=today(),t1=dstr(1),t3=dstr(3);
 const add=(k,lvl,ic,t,s,h)=>L.push({k,lvl,ic,t,s,h});
 const u=UP.get();if(u&&UP.newer(u.v))add('up:'+u.tag,'in','\u2B06\uFE0F','New version '+u.v+' available','Tap to update TailorBill','#/update');
 const live=db.docs.filter(d=>d.status!=='Void'),oo=live.filter(d=>isOrd(d.type)&&d.status==='Open');
 oo.forEach(d=>{
  const h='#/view/'+d.id;
  if(d.due){
   if(d.due<t0)add('od:'+d.id+':'+d.due,'er','\u23F0','Overdue: '+d.no,who(d)+' \u00B7 was due '+fd(d.due),h);
   else if(d.due===t0)add('dt:'+d.id,'wa','\uD83D\uDCE6','Due today: '+d.no,who(d),h);
   else if(d.due<=t3)add('d3:'+d.id+':'+d.due,'wa','\uD83D\uDCC5','Due '+fd(d.due)+': '+d.no,who(d),h);
  }
  if(d.trial&&d.trial>=t0&&d.trial<=t1)add('tr:'+d.id+':'+d.trial,'in','\uD83D\uDC54','Trial '+(d.trial===t0?'today':'tomorrow')+': '+d.no,who(d),h);
  if(READY.includes(d.stage))add('rd:'+d.id+':'+d.stage,'in','\u2705','Ready to deliver: '+d.no,who(d),h);
 });
 if(typeof labOn==='function'&&labOn()){const n=db.asg.filter(a=>a.st==='D'&&(find(a.doc)||{}).status==='Open').length;if(n)add('ck:'+n,'in','\u2705',n+' completed assignment(s) to check','Verify the work','#/assign/chk')}
 if(typeof LB!=='undefined'&&typeof labOn==='function'&&labOn())db.tailors.forEach(t=>{const s=t.code&&LB.st[t.code];if(!s||t.lg==='off')return;if(s.locked)add('lk:'+t.code,'er','\uD83D\uDD12',t.name+' is locked out','Open Labour and tap Unlock','#/tailors');else if(s.reset)add('rs:'+t.code,'wa','\uD83D\uDD11',t.name+' asked to reset PIN','Open Labour and approve','#/tailors')});
 const un=oo.reduce((s,d)=>s+(d.mlines||[]).filter(l=>!l.tl&&(+l.dv||0)<(+l.q||1)).length,0);
 if(un)add('un:'+un,'wa','\uD83D\uDC77',un+' piece(s) not given to a tailor','Open the workshop to assign them','#/workshop');
 live.filter(d=>isInv(d.type)).forEach(d=>{
  const b=bal(d);if(b<0.005)return;
  const late=d.due?d.due<t0:d.date<dstr(-15);
  if(late)add('bl:'+d.id+':'+Math.round(b),'wa','\uD83D\uDCB0',rupee(b)+' unpaid: '+d.no,who(d)+(d.due?' \u00B7 due '+fd(d.due):' \u00B7 billed '+fd(d.date)),'#/view/'+d.id);
 });
 const lim=+db.biz.lowStock||5;
 visA(db.fabrics).forEach(f=>{
  if(f._cat&&!f.stock)return;
  const s=+f.stock||0;if(s<=lim)add('fs:'+f.id+':'+Math.floor(s),'wa','\uD83E\uDDF5','Low fabric: '+f.name,+s.toFixed(2)+' m left','#/fabrics');
 });
 const dr=db.docs.filter(d=>d.draft).length;
 if(dr)add('dr:'+dr,'wa','\uD83D\uDD22',dr+' bill(s) waiting for a number','Connect to the internet to get the final numbers','#/billing');
 if(typeof SY!=='undefined'&&SY.err)add('se:'+SY.err,'er','\u2601\uFE0F','Sync problem',SY.err,'#/set/account');
 if(hasCl()){
  const a=CL.auth();
  if(a&&!a.admin&&a.exp){const n=CL.left(a.exp);if(n<=3)add('ac:'+a.exp,'wa','\uD83D\uDD11',(a.status==='trial'?'Free trial ends in ':'Access ends in ')+n+' day(s)','Ask the admin to extend it','#/set/account')}
  if(CL.list)CL.list.forEach(x=>{if(x.id!==CL.devId()&&!x.revoked&&x.lastSeen&&Date.now()-x.lastSeen>CLOUD.staleDays*864e5)add('ph:'+x.id,'wa','\uD83D\uDCF1','Phone not seen for '+CLOUD.staleDays+'+ days',x.name||'','#/set/account')});
  if(a&&a.admin&&CL.acs)CL.acs.forEach(x=>{if(x.status!=='revoked'&&x.exp>Date.now()&&x.exp-Date.now()<=3*864e5)add('ax:'+x.id+':'+x.exp,'wa','\uD83D\uDD11',(x.email||x.id)+' ends in '+CL.left(x.exp)+' day(s)','Extend in the Admin tab','#/admin')});
 }
 let bk=0;try{bk=+localStorage.getItem(NT.B)||0}catch(e){}
 if(db.docs.length&&Date.now()-bk>14*864e5)add('bk:'+Math.floor(Date.now()/(14*864e5)),'in','\uD83D\uDCBE','Back up your data',bk?'Last backup '+CL.ago(bk):'No backup taken yet','#/set/data');
 const o={er:0,wa:1,in:2};return L.sort((x,y)=>o[x.lvl]-o[y.lvl]);
};
const ntRow=(i,rd)=>`<div class="nt ${i.lvl}${rd[i.k]?' rd':''}" data-act="ntOpen" data-id="${esc(i.k)}"><span>${i.ic}</span><div><b>${esc(i.t)}</b><small>${esc(i.s)}</small></div><em>\u203A</em></div>`;
A.ntOpen=k=>{const it=NT.items().find(x=>x.k===k);if(!it)return render();const r=NT.rd();r[k]=1;NT.wr(r);go(it.h)};
A.ntAll=()=>{const r={};NT.items().forEach(i=>r[i.k]=1);NT.wr(r);render()};
/* ---------- App update check (GitHub release of the same repo) ---------- */
const UP={K:'invapp_upd',REPO:'Icymuja/tailorbill-releases'};
UP.get=()=>{try{return JSON.parse(localStorage.getItem(UP.K)||'null')}catch(e){return null}};
UP.newer=v=>{const a=String(v).split('.').map(Number),b=String(APPV).split('.').map(Number);for(let i=0;i<3;i++){const x=a[i]||0,y=b[i]||0;if(x!==y)return x>y}return false};
UP.http=async url=>{
 const H=window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.CapacitorHttp;
 if(H&&H.request){
  try{const r=await H.request({url,method:'GET',headers:{Accept:'application/vnd.github+json, application/json'},connectTimeout:10000,readTimeout:10000});let d=r.data;if(typeof d==='string'){try{d=JSON.parse(d)}catch(e){}}return{st:r.status,d}}
  catch(e){UP.err='native http: '+String((e&&e.message)||e).slice(0,60)}
 }
 const r=await fetch(url,{headers:{Accept:'application/vnd.github+json, application/json'}});
 return{st:r.status,d:await r.json()};
};
UP.check=async force=>{
 const o=UP.get();if(!force&&o&&Date.now()-(o.at||0)<6*36e5)return;
 let rec=null;UP.err='';
 try{                      /* 1) the release itself (gives the APK link) */
  const {st,d}=await UP.http('https://api.github.com/repos/'+UP.REPO+'/releases/latest');
  const m=st===200&&d&&d.tag_name&&/^v?(\d+\.\d+(?:\.\d+)?)/.exec(d.tag_name);
  if(m){const apk=(d.assets||[]).find(a=>/\.apk$/i.test(a.name));rec={v:m[1],tag:d.tag_name,url:apk?apk.browser_download_url:d.html_url,page:d.html_url}}
  else UP.err='GitHub answered '+st;
 }catch(e){UP.err=String((e&&e.message)||e).slice(0,80)}
 if(!rec)try{              /* 2) fallback: version.json in the repo (no API limit) */
  const {st,d}=await UP.http('https://raw.githubusercontent.com/'+UP.REPO+'/main/version.json?t='+Date.now());
  if(st===200&&d&&d.v){const pg='https://github.com/'+UP.REPO+'/releases/latest';rec={v:String(d.v),tag:'v'+d.v,url:pg,page:pg}}
 }catch(e){UP.err+=' | '+String((e&&e.message)||e).slice(0,60)}
 if(rec){UP.err='';rec.at=Date.now();try{localStorage.setItem(UP.K,JSON.stringify(rec))}catch(e){}if(!document.hidden&&/^#\/(dash|notif)?$/.test(location.hash||'#/'))try{softRender()}catch(e){}}
};
R.update=()=>{
 const u=UP.get(),nw=u&&UP.newer(u.v);
 app.innerHTML=`<h2>App update</h2><div class="card"><p>Installed: <b>v${APPV}</b></p>${u?`<p>Latest: <b>v${esc(u.v)}</b></p>`:''}${UP.err?`<p class="wn">Could not check: ${esc(UP.err)}</p>`:''}
 ${nw?`<p class="mut">Download the new APK and open it to install. Your data stays on the phone.</p><a class="b pri" href="${esc(u.url)}" target="_blank" rel="noopener">Download v${esc(u.v)}</a>`:'<p class="mut">You have the latest version.</p>'}
 <button class="b" style="margin-top:10px" data-act="upCheck">Check now</button></div>`;
};
A.upCheck=async()=>{toast('Checking\u2026');await UP.check(1);const u=UP.get();toast(UP.err?'Could not check: '+UP.err:u&&UP.newer(u.v)?'New version v'+u.v+' found':'You are up to date');render()};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')UP.check()});
setTimeout(()=>UP.check(),4000);

R.notif=()=>{
 const L=NT.items(),rd=NT.rd(),keep={};L.forEach(i=>{if(rd[i.k])keep[i.k]=1});NT.wr(keep);
 const un=L.filter(i=>!rd[i.k]).length;
 app.innerHTML=`<div class="row"><h2>Notifications</h2>${un?'<button class="b sm" data-act="ntAll">Mark all read</button>':''}</div>
 ${L.length?L.map(i=>ntRow(i,rd)).join(''):'<div class="empty"><span>\uD83C\uDF89</span><b>All clear</b><small>Nothing needs your attention right now.</small></div>'}
 <p class="mut" style="margin-top:12px">Alerts are checked from your orders, bills, stock, sync and account.</p>`;
};

/* ---------- Home ---------- */
const liveBar=()=>{
 const net=navigator.onLine!==false,ch=[[net?'ok':'er',net?'Online':'Offline','set/account']];
 if(hasCl()){
  if(typeof SY!=='undefined'&&SY.on()){
   SY.scan();const p=SY.pending(),t=SY.st.last?' '+new Date(SY.st.last).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}):'';
   ch.push([SY.err?'er':p?'wa':'ok',SY.err?'Sync problem':p?p+' to sync':'Synced'+t,'set/account']);
  }else ch.push(['wa','Sync off','set/account']);
  const a=CL.auth();
  if(a)ch.push([a.admin||CL.left(a.exp)>3?'ok':'wa',a.admin?'Admin':(a.status==='trial'?'Trial \u00B7 ':'')+CL.left(a.exp)+' days left','set/account']);
 }else ch.push(['in','This phone only','set/data']);
 return `<div class="live">${ch.map(c=>`<div class="lv ${c[0]}" data-act="nav" data-id="${c[2]}"><i></i>${esc(c[1])}</div>`).join('')}</div>`;
};
R.dash=()=>{
 const live=db.docs.filter(d=>d.status!=='Void'),oo=live.filter(d=>isOrd(d.type)&&d.status==='Open');
 const out=live.filter(d=>isInv(d.type)).reduce((s,d)=>s+bal(d),0)+oo.reduce((s,d)=>s+bal(d),0);
 const od7=oo.filter(d=>d.due&&d.due<=dstr(7)).length,late=oo.filter(d=>d.due&&d.due<today()).length;
 const L=NT.items(),rd=NT.rd(),unread=L.filter(i=>!rd[i.k]),top=(unread.length?unread:L).slice(0,3);
 const rec=db.docs.slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.seq||0)-(a.seq||0)).slice(0,5);
 const h=new Date().getHours(),greet=h<12?'Good morning':h<17?'Good afternoon':'Good evening';
 const sc={};oo.forEach(d=>{const s=d.stage||'Received';sc[s]=(sc[s]||0)+1});
 const ORD=['Received','Measuring','Cutting','In Stitching','Trial Ready','Quality Check','Completed','Ready'];
 const stg=Object.keys(sc).sort((x,y)=>(ORD.indexOf(x)<0?9:ORD.indexOf(x))-(ORD.indexOf(y)<0?9:ORD.indexOf(y)));
 const ACT=[['new/OD','\u2702\uFE0F','Retail Order','Measure and stitch','c1'],['new/UO','\uD83C\uDFE2','Bulk Order','Uniforms for a client','c2'],['new/INV','\uD83E\uDDFE','Invoice','GST or non-GST','c3'],['new/QT','\uD83D\uDCDD','Quotation','Price estimate','c5'],['new/RC','\uD83D\uDCB0','Money Received','Receipt','c6']];
 app.innerHTML=`<div class="hero2"><div><small>${greet}</small><b>${esc(db.biz.name||'TailorBill')}</b></div><div class="bell" data-act="nav" data-id="notif" aria-label="Notifications">\uD83D\uDD14${unread.length?`<em>${unread.length}</em>`:''}</div></div>
 ${liveBar()}
 ${db.biz.name?'':'<div class="card note"><b>First step:</b> open <a href="#/set/profile">Settings \u203A Profile</a> and enter your shop name.</div>'}
 ${top.length?`<div class="card"><div class="row"><h3>Needs attention</h3>${L.length>top.length?`<button class="b sm" data-act="nav" data-id="notif">See all ${L.length}</button>`:''}</div>${top.map(i=>ntRow(i,rd)).join('')}</div>`:'<div class="card okc"><span>\u2705</span><div><b>All clear</b><small>Nothing needs your attention</small></div></div>'}
 <div class="acts">${ACT.map(x=>`<div class="act ${x[4]}" data-act="new" data-id="${x[0].split('/')[1]}"><span>${x[1]}</span><div><b>${x[2]}</b><small>${x[3]}</small></div></div>`).join('')}</div>
 <div class="sum"><div data-act="nav" data-id="orders"><b>${oo.length}</b><small>Orders in progress</small></div><div data-act="nav" data-id="orders"><b${late?' class="warn"':''}>${od7}</b><small>${late?late+' late \u00B7 ':''}Due in 7 days</small></div><div data-act="nav" data-id="billing"><b>${rupee(out)}</b><small>Money to collect</small></div></div>
 ${stg.length?`<h3 class="sec">Workshop now</h3><div class="stg">${stg.map(s=>`<div data-act="nav" data-id="workshop"><b>${sc[s]}</b><small>${esc(s)}</small></div>`).join('')}</div>`:''}
 <h3 class="sec">Recent</h3>${rec.length?rowsHtml(rec):'<p class="mut">No bills or orders yet. Tap a button above to start.</p>'}`;
};

/* ---------- Orders hub ---------- */
const OH={st:'open',ty:'OD',q:'',so:'new',tab:'OD',cl:null,br:null};
const ohOk=(d,st,ty,q)=>{
 if(!isOrd(d.type)||d.status==='Void')return false;
 if(ty&&d.type!==ty)return false;
 const open=d.status==='Open';
 if(st==='open'&&!open)return false;
 if(st==='soon'&&!(open&&d.due&&d.due<=dstr(7)))return false;
 if(st==='late'&&!(open&&d.due&&d.due<today()))return false;
 if(st==='pack'&&!(open&&d.stage==='Packing'))return false;
 if(st==='ready'&&!(open&&['Completed','Ready','Trial Ready'].includes(d.stage)))return false;
 if(st==='done'&&open)return false;
 if(q&&!(d.no+' '+(d.cu.company||'')+' '+(d.cu.name||'')+' '+(d.cu.phone||'')+' '+(d.branch||'')+' '+(d.stage||'')+' '+(d.mlines||[]).map(l=>(l.n||'')+' '+l.i).join(' ')).toLowerCase().includes(q))return false;
 return true;
};
const ohFill=()=>{
 const L=db.docs.filter(d=>ohOk(d,OH.st,OH.ty,OH.q.toLowerCase()));
 const so=OH.so;
 L.sort(so==='old'?(a,b)=>(a.seq||0)-(b.seq||0):so==='due'?(a,b)=>(a.due||'9').localeCompare(b.due||'9')||(b.seq||0)-(a.seq||0):(a,b)=>(b.seq||0)-(a.seq||0));
 $('#lst').innerHTML=L.length?(OH.ty==='UO'&&!OH.q?bulkHtml(L):rowsHtml(L)):'<div class="empty"><span>\uD83E\uDDF5</span><b>No orders here</b><small>Change the filter or start a new order.</small></div>';
};
/* bulk orders: Client banners > Branch banners > orders. Back steps up one level. */
const bulkHtml=L=>{
 const C=new Map();
 L.forEach(d=>{const k=String(d.cu.company||d.cu.name||'(no client)').trim(),c=C.get(k)||C.set(k,{n:k,none:[],br:new Map()}).get(k);
  const b=String(d.branch||'').trim();if(b){(c.br.get(b)||c.br.set(b,[]).get(b)).push(d)}else c.none.push(d)});
 if(OH.cl!==null&&!C.has(OH.cl)){OH.cl=null;OH.br=null}
 if(OH.cl===null)return [...C.values()].sort((a,b)=>a.n.localeCompare(b.n)).map(c=>{const n=c.none.length+[...c.br.values()].reduce((s,x)=>s+x.length,0);return `<div class="bn c" data-act="ohCl" data-id="${esc(c.n)}"><span>\uD83C\uDFE2 ${esc(c.n)}</span><em>${n} order${n===1?'':'s'}</em></div>`}).join('');
 const c=C.get(OH.cl),crumb=(up,t)=>`<div class="crumb"><button class="b sm" data-act="ohUp">\u2039 ${esc(up)}</button><b>${t}</b></div>`;
 if(!c.br.size)return crumb('All clients','\uD83C\uDFE2 '+esc(c.n))+rowsHtml(c.none);      /* client without branches: orders directly */
 if(OH.br===null)return crumb('All clients','\uD83C\uDFE2 '+esc(c.n))+(c.none.length?`<div class="bn b" data-act="ohBr" data-id="~none"><span>\uD83D\uDCCD No branch</span><em>${c.none.length}</em></div>`:'')+[...c.br.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([b,x])=>`<div class="bn b" data-act="ohBr" data-id="${esc(b)}"><span>\uD83D\uDCCD ${esc(b)}</span><em>${x.length} order${x.length===1?'':'s'}</em></div>`).join('');
 const x=OH.br==='~none'?c.none:(c.br.get(OH.br)||[]);
 if(!x.length){OH.br=null;return bulkHtml(L)}
 return crumb(c.n,'\uD83D\uDCCD '+esc(OH.br==='~none'?'No branch':OH.br))+rowsHtml(x);
};
A.ohCl=k=>{OH.cl=k;OH.br=null;render()};
A.ohBr=k=>{OH.br=k;render()};
A.ohUp=()=>{if(OH.br!==null)OH.br=null;else OH.cl=null;render()};
const flRow=(items,cur,act,cnt)=>`<div class="fl">${items.map(([k,t])=>`<button class="${k===cur?'on':''}" data-act="${act}" data-id="${k}">${t}${cnt?` <em>${cnt(k)}</em>`:''}</button>`).join('')}</div>`;
R.orders=()=>{
 const MG=[['workshop','\uD83D\uDC77','Workshop board','Assign, cutting sheet, slips'],...(typeof labOn==='function'&&labOn()?[['assign','\uD83D\uDCCB','Assignments','Assign work, check and verify'],['tailors','\uD83E\uDDF5','Labour','People, roles and rates']]:[['tailors','\uD83E\uDDF5','Tailors','Add and manage tailors']]),['drafts/ord','\uD83D\uDCDD','Drafts',(typeof DR!=='undefined'?DR.list('ord').length:0)+' unfinished'],['garments','\uD83D\uDC54','Garment types','Rates and size charts'],['fabrics','\uD83E\uDDF6','Fabrics','Stock in metres'],['products','\uD83D\uDCE6','Items & products','Everything you can bill'],['clients','\uD83D\uDC65','Customers','Retail and bulk clients'],['set/orders','\u2699\uFE0F','Order settings','Defaults and numbering']];
 const tab=OH.tab,ws=tab==='WS';
 const cnt=t=>db.docs.filter(d=>d.type===t&&d.status==='Open').length;
 const tabs=`<div class="tabs3">${[['OD','\u2702\uFE0F Retail'],['UO','\uD83C\uDFE2 Bulk'],['WS','\uD83D\uDC77 Workshop']].map(([k,t])=>`<button class="${k===tab?'on':''}" data-act="otTab" data-id="${k}">${t}${k!=='WS'?` <em>${cnt(k)}</em>`:''}</button>`).join('')}</div>`;
 if(ws){
  app.innerHTML=`<h2>Orders</h2>${tabs}${typeof TR!=='undefined'?TR.sum():''}
  <div class="mg">${MG.map(x=>`<div data-act="nav" data-id="${x[0]}"><span>${x[1]}</span><div><b>${x[2]}</b><small>${x[3]}</small></div></div>`).join('')}</div>`;
  return;
 }
 OH.ty=tab;
 app.innerHTML=`<div class="row"><h2>Orders</h2><button class="b pri" data-act="new" data-id="${tab}">+ New ${tab==='OD'?'retail':'bulk'} order</button></div>${tabs}${typeof TR!=='undefined'?TR.sum():''}
 ${flRow([['open','In progress'],['late','Overdue'],['soon','Due in 7 days'],['pack','Packing'],['ready','Ready'],['done','Delivered'],['all','All']],OH.st,'ohSt',k=>db.docs.filter(d=>ohOk(d,k,OH.ty,'')).length)}
 <div class="row" style="margin:0 0 8px"><input id="q" class="search" style="margin:0;flex:1" placeholder="Search order, name, phone or garment" value="${esc(OH.q)}"><select data-chg="ohSo" style="width:auto;margin-left:8px">${sel(OH.so,[['new','Newest first'],['old','Oldest first'],['due','Due date']])}</select></div>
 <div id="lst"></div>`;
 $('#q').oninput=e=>{OH.q=e.target.value;ohFill()};ohFill();
};
A.otTab=k=>{OH.tab=k;render()};
A.ohSo=v=>{OH.so=v;ohFill()};
A.ohSt=k=>{OH.st=k;render()};
A.ohTy=k=>{OH.ty=k;render()};

/* ---------- Billing hub ---------- */
const BH={ty:'',q:''},BT=['INV','QT','PI','DN','RC','PO'],bTy=d=>d.type==='NB'?'INV':d.type,bLbl=t=>t==='INV'?'Invoice':TYPES[t].n;
const bhFill=()=>{
 const q=BH.q.toLowerCase(),L=db.docs.filter(d=>(BH.ty?bTy(d)===BH.ty:BT.includes(bTy(d)))&&(!q||(d.no+' '+(d.cu.company||'')+' '+(d.cu.name||'')).toLowerCase().includes(q)));
 L.sort((a,b)=>b.date.localeCompare(a.date)||(b.seq||0)-(a.seq||0));
 $('#lst').innerHTML=L.length?rowsHtml(L.slice(0,200)):'<div class="empty"><span>\uD83E\uDDFE</span><b>Nothing here yet</b><small>Use a + New button above.</small></div>';
};
R.billing=()=>{
 const ym=today().slice(0,7),live=db.docs.filter(d=>d.status!=='Void');
 const billed=live.filter(d=>isInv(d.type)&&d.date.startsWith(ym)).reduce((s,d)=>s+total(d),0);
 const got=payIn(ym+'-01',ym+'-31').reduce((s,x)=>s+x.amt,0);
 const out=live.filter(d=>isInv(d.type)).reduce((s,d)=>s+bal(d),0);
 const MG=[['clients','\uD83D\uDC65','Customers','Parties and branches'],['products','\uD83D\uDCE6','Items & products','Products, stitching, fabrics'],['terms','\uD83D\uDCDC','Terms & conditions','Printed on bills'],['drafts/bill','\uD83D\uDCDD','Drafts',(typeof DR!=='undefined'?DR.list('bill').length:0)+' unfinished'],['expenses','\uD83E\uDDFE','Expenses','Rent, fabric, salary and more'],['money','\uD83D\uDCB9','Money summary','Received, spent and net'],['reports','\uD83D\uDCCA','Reports','Registers, PDF and CSV'],['set/invoice','\u2699\uFE0F','Invoice settings','Numbers, design, tax']];
 app.innerHTML=`<h2>Billing</h2>
 <div class="sum"><div><b>${rupee(billed)}</b><small>Billed this month</small></div><div><b>${rupee(got)}</b><small>Received this month</small></div><div><b${out?' class="warn"':''}>${rupee(out)}</b><small>To collect</small></div></div>
 <div class="bts">${BT.map(t=>`<div class="bt${BH.ty===t?' on':''}" data-act="list" data-id="${t}"><span>${TYPES[t].ic}</span><b>${bLbl(t)}</b><small>${db.docs.filter(d=>bTy(d)===t).length} saved</small><button class="b sm pri" data-act="new" data-id="${t}">+ New</button></div>`).join('')}</div>
 ${flRow([['','All bills']].concat(BH.ty?[[BH.ty,bLbl(BH.ty)]]:[]),BH.ty,'bhTy')}
 <input id="q" class="search" placeholder="Search number or name" value="${esc(BH.q)}"><div id="lst"></div>
 <h3 class="sec">Manage</h3><div class="mg">${MG.map(x=>`<div data-act="nav" data-id="${x[0]}"><span>${x[1]}</span><div><b>${x[2]}</b><small>${x[3]}</small></div></div>`).join('')}</div>`;
 $('#q').oninput=e=>{BH.q=e.target.value;bhFill()};bhFill();
};
A.bhTy=k=>{BH.ty=BH.ty===k?'':k;render()};

/* ---------- Items: products + stitching (garment types) + fabrics in one list ---------- */
const itemList=()=>{
 const gs=db.biz.gstStitch!=null&&db.biz.gstStitch!==''?+db.biz.gstStitch:5,gf=db.biz.gstFabric!=null&&db.biz.gstFabric!==''?+db.biz.gstFabric:5;
 return visA(db.products).map(p=>({key:'p:'+p.id,grp:'Products',name:p.name,hsn:p.hsn||'',unit:p.unit||'Nos',rate:+p.rate||0,gst:+p.gst}))
  .concat(gList().map(g=>({key:'g:'+g.id,grp:'Stitching (garment types)',name:'Stitching - '+g.name,hsn:'9988',unit:'Pcs',rate:+g.rate||0,gst:gs})))
  .concat(fList().map(f=>({key:'f:'+f.id,grp:'Fabrics',name:'Fabric - '+f.name+(f.color?' ('+f.color+')':''),hsn:'',unit:'Mtr',rate:+f.price||0,gst:gf})));
};
const itemOpts=()=>{
 const g={};itemList().forEach(x=>(g[x.grp]=g[x.grp]||[]).push(x));
 return Object.entries(g).map(([k,v])=>`<optgroup label="${esc(k)}">${v.sort((a,b)=>a.name.localeCompare(b.name)).map(x=>`<option value="${esc(x.key)}">${esc(x.name)}</option>`).join('')}</optgroup>`).join('');
};
R.products=()=>{
 app.innerHTML=`<div class="row"><h2>Items &amp; products</h2><button class="b pri" data-act="prodAdd">+ Add</button></div><p class="mut">Everything you can pick while billing. Stitching rates come from Garment types and fabric prices from Fabrics, so you never type them twice.</p><input id="q" class="search" placeholder="Search"><div id="lst"></div>`;
 const row=(act,id,x,tag)=>`<div class="li" data-act="${act}" data-id="${esc(id)}"><div><b>${esc(x.name)}</b>${tag||''}<small>${x.hsn?'HSN/SAC '+esc(x.hsn)+' \u00B7 ':''}${esc(x.unit)} \u00B7 GST ${x.gst}%</small></div><div class="r"><b>\u20B9${n2(x.rate)}</b></div></div>`;
 const fill=()=>{
  const q=$('#q').value.toLowerCase(),m=x=>x.name.toLowerCase().includes(q),L=itemList();
  const P=L.filter(x=>x.key[0]==='p'&&m(x)).sort((a,b)=>a.name.localeCompare(b.name)),G=L.filter(x=>x.key[0]==='g'&&m(x)),F=L.filter(x=>x.key[0]==='f'&&m(x)).sort((a,b)=>a.name.localeCompare(b.name));
  const sh=id=>{const p=db.products.find(x=>x.id===id);return p&&p._cat?' <span class="tg">Shared</span>':p&&p.ovr?' <span class="tg">Your copy</span>':''};
  $('#lst').innerHTML=`<h3 class="sec">My products</h3>${P.map(x=>row('prodEdit',x.key.slice(2),x,sh(x.key.slice(2)))).join('')||'<p class="mut">None yet</p>'}
  <h3 class="sec">Stitching <small class="mut">from Garment types</small></h3>${G.map(x=>row('garEdit',x.key.slice(2),x)).join('')||'<p class="mut">None</p>'}
  <h3 class="sec">Fabrics <small class="mut">from Fabric inventory</small></h3>${F.map(x=>row('fabEdit',x.key.slice(2),x)).join('')||'<p class="mut">None</p>'}`;
 };
 $('#q').oninput=fill;fill();
};
A.prodFill=id=>{const p=itemList().find(x=>x.key===id);if(!p)return;$('#i_n').value=p.name;$('#i_h').value=p.hsn;$('#i_u').value=p.unit;if($('#i_r'))$('#i_r').value=p.rate;if($('#i_g'))$('#i_g').value=p.gst};

/* ---------- Settings: hub + Profile / Invoice / Orders / Account / Data ---------- */
const fld=(id,l,v,w2,t)=>`<label${w2?' class="w2"':''}>${l}<input id="${id}"${t?` type="${t}"`:''} value="${esc(v)}"></label>`;
const back=()=>`<button class="b sm" data-act="nav" data-id="settings">\u2039 Settings</button>`;
R.settings=()=>{
 const a=hasCl()?CL.auth():null,b=db.biz;
 const ROWS=[['set/profile','\uD83C\uDFEA','Profile',b.name||'Shop name, address, tax number, logo'],['set/gst','\uD83D\uDCB9','GST & tax',gstOn()?'On \u00B7 '+(b.gstMode==='order'?'one rate for the whole bill':'rate per item'):'Off \u00B7 bills without GST'],['set/design','\uD83C\uDFA8','Bill design',(TPL.find(x=>x[0]===(b.defTpl||'1'))||TPL[0])[1]+' \u00B7 used on every bill, quotation and slip'],['set/invoice','\uD83E\uDDFE','Invoice settings','Numbers, payment details, terms'],['set/orders','\u2702\uFE0F','Order settings','Measurements, delivery days, stitching defaults'],['set/account','\uD83D\uDC64','Account & phones',a?a.email:(hasCl()?'Not signed in':'Works in the installed app')],['set/data','\uD83D\uDCBE','Backup & data','Export, import, share the app']];
 app.innerHTML=`<h2>Settings</h2><div class="mg one">${ROWS.map(x=>`<div data-act="nav" data-id="${x[0]}"><span>${x[1]}</span><div><b>${x[2]}</b><small>${esc(x[3])}</small></div><em>\u203A</em></div>`).join('')}</div><p class="mut" style="margin-top:14px">TailorBill v${APPV} \u00B7 data v${VER} \u00B7 <a href="#/update">Check for update</a></p>`;
};
const numRows=keys=>keys.map(t=>`<div class="g" style="grid-template-columns:1.3fr 1fr .8fr;margin-bottom:8px"><label>${TYPES[t].n} prefix<input id="n_p_${t}" value="${esc(db.seq[t].prefix)}"></label><label>Next no.<input id="n_n_${t}" type="number" value="${db.seq[t].next}"></label><label>Digits<input id="n_d_${t}" type="number" min="1" max="8" value="${db.seq[t].pad}"></label></div>`).join('');
const numSave=keys=>{
 const ns={};
 for(const t of keys){
  const n=+$('#n_n_'+t).value,p=+$('#n_d_'+t).value;
  if(!Number.isInteger(n)||n<=maxSeq(t)){toast(`${TYPES[t].n}: next no. must be above ${maxSeq(t)}`,1);return null}
  if(!Number.isInteger(p)||p<1||p>8){toast(`${TYPES[t].n}: digits must be 1-8`,1);return null}
  ns[t]={prefix:gv('n_p_'+t),next:n,pad:p};
 }
 return ns;
};
const INVK=['QT','INV','NB','PI','PO','DN','RC'],ORDK=['OD','UO'];
R.set=a=>{
 const b=db.biz,P={
 profile:()=>`<div class="row"><h2>Profile</h2>${back()}</div><div class="card"><div class="g">
  <div class="pv">Logo ${b.logo?`<img src="${b.logo}" height="40"> <button class="b sm del" data-act="rmLogo">Remove</button>`:''}<input type="file" accept="image/*" data-chg="logo"></div>
  <div class="pv">Signature ${b.sign?`<img src="${b.sign}" height="40"> <button class="b sm del" data-act="rmSign">Remove</button>`:''}<input type="file" accept="image/*" data-chg="sign"></div>
  ${fld('s_name','Business name',b.name,1)}${fld('s_email','Email',b.email)}${fld('s_phone','Phone',b.phone,0,'tel')}
  <label class="w2">Address (up to 3 lines)<textarea id="s_addr" rows="3">${esc(b.addr)}</textarea></label>
  ${fld('s_gl','Tax label (GSTIN / PAN / VAT)',b.gstLabel)}${fld('s_gstin','Tax number',b.gstin)}${fld('s_state','State name &amp; code (e.g. TAMIL NADU - 33)',b.state,1)}</div></div>
  <button class="b pri big" data-act="setProfile">Save profile</button>`,
 invoice:()=>`<div class="row"><h2>Invoice settings</h2>${back()}</div>
  <div class="card"><h3>Look and tax</h3><div class="g" style="margin-top:10px">
  <label>Payment due after (days)<input id="s_due" type="number" inputmode="numeric" value="${b.dueDays||''}" placeholder="e.g. 15"></label>
  <label class="w2">Payment instructions (bank / UPI)<textarea id="s_pay" rows="4">${esc(payOf(b))}</textarea></label></div></div>
  <div class="card"><h3>Bill numbers</h3><p class="mut">Each type has its own series: GST bills and non-GST bills never share numbers. Numbers are given in order with no gaps. Bills can be voided, never deleted.${syOn()?' While sync is on, a changed next number is also saved in the cloud (needs internet) so every phone continues from it.':''}</p>${numRows(INVK)}</div>
  <div class="mg one"><div data-act="nav" data-id="terms"><span>\uD83D\uDCDC</span><div><b>Terms &amp; conditions</b><small>${db.terms.length} saved</small></div><em>\u203A</em></div></div>
  <button class="b pri big" data-act="setInvoice" style="margin-top:12px">Save invoice settings</button>`,
 orders:()=>`<div class="row"><h2>Order settings</h2>${back()}</div>
  <div class="card"><h3>Defaults for new orders</h3><div class="g" style="margin-top:10px">
  <label>Delivery in (days)<input id="s_dd" type="number" inputmode="numeric" value="${b.delDays||''}" placeholder="e.g. 7"></label>
  <label>Priority<select id="s_pri">${sel(b.defPri||'N',Object.entries(PRI))}</select></label>
  <label>Low fabric alert (metres)<input id="s_ls" type="number" inputmode="decimal" value="${b.lowStock||5}"></label>
  <label class="w2">Fallback measurement fields for custom garments (comma separated)<textarea id="s_mf" rows="2">${esc(b.mfields)}</textarea></label></div></div>
  <div class="card"><h3>Order numbers</h3>${numRows(ORDK)}</div>
  <div class="mg one">${[['garments','\uD83D\uDC54','Garment types','Rates, fields, size charts'],['fabrics','\uD83E\uDDF6','Fabrics','Stock and prices'],['tailors','\uD83E\uDDF5','Tailors','People who stitch']].map(x=>`<div data-act="nav" data-id="${x[0]}"><span>${x[1]}</span><div><b>${x[2]}</b><small>${x[3]}</small></div><em>\u203A</em></div>`).join('')}</div>
  <button class="b pri big" data-act="setOrders" style="margin-top:12px">Save order settings</button>`,
 gst:()=>`<div class="row"><h2>GST &amp; tax</h2>${back()}</div>
  <div class="card"><p class="mut">One place for all GST. It applies to orders, bulk orders, quotations, invoices and every other bill.</p><div class="g" style="margin-top:10px">
  <label class="w2">Charge GST<select id="s_on">${sel(gstOn()?'1':'0',[['1','On - GST bills and GST on orders'],['0','Off - bills without GST']])}</select></label>
  <label class="w2">GST type<select id="s_tax">${sel(b.defTax==='I'?'I':'CS',[['CS','CGST + SGST (same state)'],['I','IGST (other state)']])}</select><small>Switches to IGST automatically when a customer is in another state.</small></label>
  <label class="w2">GST applies<select id="s_gm">${sel(b.gstMode==='order'?'order':'item',[['item','Per item / product (rate on each item)'],['order','Whole bill or order (one rate)']])}</select></label>
  <label>Whole bill GST %<select id="s_ga">${sel(b.gstAll!=null&&b.gstAll!==''?b.gstAll:5,GR)}</select></label>
  <label>Default item GST %<select id="s_gd">${sel(gDef(),GR)}</select></label>
  <label>GST on stitching %<select id="s_gs">${sel(b.gstStitch!=null&&b.gstStitch!==''?b.gstStitch:5,GR)}</select></label>
  <label>GST on fabric %<select id="s_gf">${sel(b.gstFabric!=null&&b.gstFabric!==''?b.gstFabric:5,GR)}</select></label></div></div>
  <button class="b pri big" data-act="setGst">Save GST settings</button>`,
 design:()=>{
  const smp=k=>{const s=Object.assign(blank('INV'),{no:'INV-0001',cu:{name:'Sample Customer',phone:'98765 43210'},tax:'CS',items:[{n:'Shirt stitching',h:'9988',u:'Pcs',q:2,r:350,d:0,g:5},{n:'Fabric - Cotton',h:'',u:'Mtr',q:3,r:220,d:0,g:5}],biz:snap()});const was=db.biz.defTpl;db.biz.defTpl=k;let h='';try{h=docHtml(s)}catch(e){h='<p class="mut">Preview not available</p>'}db.biz.defTpl=was;return h};
  return `<div class="row"><h2>Bill design</h2>${back()}</div><p class="mut">Pick one design. It is used on every bill, quotation, order and measurement slip.</p>
  <div class="card"><label>Accent colour<input id="s_ac" type="color" value="${esc(b.accent||'#4f46e5')}" data-chg="setAccent"></label></div>
  ${TPL.map(([k,n])=>`<div class="card tpc${(b.defTpl||'1')===k?' on':''}" data-act="pickTpl" data-id="${k}"><div class="row" style="margin:0 0 8px"><b>${esc(n)}</b><span class="${(b.defTpl||'1')===k?'okt':'mut'}">${(b.defTpl||'1')===k?'\u2713 Selected':'Tap to use'}</span></div><div class="tpv"><div class="tpi">${smp(k)}</div></div></div>`).join('')}`;
 },
 account:()=>`<div class="row"><h2>Account &amp; phones</h2>${back()}</div>${window.cloudCard?cloudCard():''}`,
 data:()=>`<div class="row"><h2>Backup &amp; data</h2>${back()}</div>
  <div class="card"><h3>Backup &amp; move data</h3><p class="mut">Your data is kept on this phone. Export regularly, or share the backup file to move your data to another phone.</p><div class="bar"><button class="b" data-act="export">Export backup</button><button class="b" data-act="shareBackup">Share backup</button><label class="b" style="flex-direction:row;color:inherit;font-size:inherit">Import backup<input type="file" accept=".json,application/json" data-chg="import" hidden></label></div></div>
  ${typeof DV!=='undefined'?DV.card():''}
  <div class="card"><h3>Share this app</h3><p class="mut">Paste the download link of the app here, then share the link or its QR code.</p>${fld('s_url','App link',b.appUrl||'',1)}
  <div class="bar" style="margin-top:8px"><button class="b pri" data-act="shareApp">Share link</button><button class="b" data-act="showQr">Show QR</button></div><div id="qr"></div></div>`
 };
 if(!P[a])return go('#/settings');
 app.innerHTML=P[a]();
};
A.appUrlSet=v=>{db.biz.appUrl=v.trim();save()};
A.setProfile=()=>{
 db.biz={...db.biz,name:gv('s_name'),email:gv('s_email'),phone:gv('s_phone'),addr:gv('s_addr'),gstLabel:gv('s_gl')||'GSTIN',gstin:gv('s_gstin').toUpperCase(),state:gv('s_state')};
 if(save())toast('Profile saved');
};
/* with sync on the cloud counter is the source of truth: write the new next number there first */
const numCloud=async ns=>{
 if(!syOn())return true;
 for(const t in ns){
  if(ns[t].next===db.seq[t].next)continue;
  try{if(!SY.net())throw new Error('No internet');await SY.setCounter(t,ns[t].next-1)}
  catch(e){toast('Next number not changed: '+(CL.msg?CL.msg(e):e.message)+'. Connect to the internet and try again',1);return false}
 }
 return true;
};
A.setInvoice=async()=>{
 const ns=numSave(INVK);if(!ns)return;
 if(!await numCloud(ns))return;
 db.biz={...db.biz,dueDays:+$('#s_due').value||0,pay:$('#s_pay').value.trim()};
 ['bank','acc','ifsc','upi'].forEach(k=>delete db.biz[k]);
 db.seq=Object.assign({},db.seq,ns);
 if(save())toast('Invoice settings saved');
};
A.setGst=()=>{
 db.biz={...db.biz,gstOn:$('#s_on').value==='1',defTax:$('#s_tax').value,gstMode:$('#s_gm').value,gstAll:+$('#s_ga').value,gstDef:+$('#s_gd').value,gstStitch:+$('#s_gs').value,gstFabric:+$('#s_gf').value};
 if(save())toast('GST settings saved');
};
A.pickTpl=k=>{db.biz.defTpl=k;if(save()){render();toast('Design selected')}};
A.setAccent=v=>{db.biz.accent=v;if(save())render()};
A.setOrders=async()=>{
 const ns=numSave(ORDK);if(!ns)return;
 if(!await numCloud(ns))return;
 db.biz={...db.biz,delDays:+$('#s_dd').value||0,defPri:$('#s_pri').value,lowStock:+$('#s_ls').value||5,mfields:$('#s_mf').value.trim()||MF};
 db.seq=Object.assign({},db.seq,ns);
 if(save())toast('Order settings saved');
};

/* ---------- Import a customer from the phone's contacts (includes Google contacts synced to the phone) ---------- */
const CT={can:()=>!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()&&Capacitor.Plugins&&Capacitor.Plugins.Contacts)};
CT.pick=async()=>{
 try{
  const r=await Capacitor.Plugins.Contacts.pickContact({projection:{name:true,organization:true,phones:true,emails:true,postalAddresses:true}});
  const c=r&&r.contact;if(!c)return null;
  const ph=(c.phones||[]).slice().sort((a,b)=>(b.isPrimary?1:0)-(a.isPrimary?1:0))[0],em=(c.emails||[])[0],ad=(c.postalAddresses||[])[0],n=c.name||{};
  return{
   name:n.display||[n.given,n.middle,n.family].filter(Boolean).join(' '),
   company:(c.organization&&c.organization.company)||'',
   phone:String((ph&&ph.number)||'').replace(/[^\d+]/g,''),
   email:(em&&em.address)||'',
   addr:ad?[ad.street,ad.neighborhood,ad.city,ad.region,ad.postcode].filter(Boolean).join(', '):''
  };
 }catch(e){
  const m=String((e&&e.message)||e||'');
  if(/denied|permission/i.test(m))toast('Allow Contacts permission to import a contact',1);
  else if(!/cancel|no contact|not found/i.test(m))toast('Could not read contact: '+m.slice(0,80),1);
  return null;
 }
};
A.ctFill=async()=>{
 const c=await CT.pick();if(!c)return;
 const set=(id,v)=>{if(v&&$('#'+id))$('#'+id).value=v};
 set('c_name',c.name);set('c_company',c.company);set('c_phone',c.phone);set('c_email',c.email);set('c_addr',c.addr);
 toast('Contact added - check and save');
};
/* bulk order: contact -> new client popup (name and everything stay editable before saving) */
A.ctClient=async()=>{
 const c=await CT.pick();if(!c)return;
 clientModal('',1);
 const set=(id,v)=>{if(v&&$('#'+id))$('#'+id).value=v};
 set('c_name',c.name);set('c_company',c.company);set('c_phone',c.phone);set('c_email',c.email);set('c_addr',c.addr);
 toast('Contact added - check the name, then Save');
};
A.ctOrder=async()=>{
 const c=await CT.pick();if(!c||!ed)return;
 ed.cu=Object.assign({},ed.cu,{name:c.name||(ed.cu||{}).name||'',phone:c.phone||(ed.cu||{}).phone||''});
 const nm=document.querySelector('[data-cf=name]'),ph=document.querySelector('[data-cf=phone]');
 if(nm)nm.value=ed.cu.name;if(ph)ph.value=ed.cu.phone;
 toast('Contact added - check the name');
};

/* keep the live status fresh */
window.addEventListener('online',()=>{if(routeOf()==='dash')softRender()});
window.addEventListener('offline',()=>{if(routeOf()==='dash')softRender()});
setInterval(()=>{if(routeOf()==='dash')softRender()},60000);
