'use strict';
/* =====================================================================
   Billbook documents - printable HTML for every type, tailor slip, PDF engine.
   ===================================================================== */
const payOf=k=>k.pay||[k.bank,k.acc&&'A/c: '+k.acc,k.ifsc&&'IFSC: '+k.ifsc,k.upi&&'UPI: '+k.upi].filter(Boolean).join('\n');
const ln=s=>s?`<div>${s}</div>`:'';
const row=(l,v)=>`<div><b>${l}</b><span>${v}</span></div>`;
const logoHd=B=>`<div class="lgw">${B.logo?`<img src="${B.logo}">`:''}</div>`;

/* shop details as saved on the bill; anything missing then (e.g. GSTIN added later) is taken from the profile now */
const bizOf=d=>{const k=Object.assign({},d.biz||{});['name','addr','phone','email','gstin','gstLabel','state','logo','sign'].forEach(f=>{if(!k[f]&&db.biz[f])k[f]=db.biz[f]});return k};
const docHtml=d=>{
 const T=TYPES[d.type],k=bizOf(d),cu=d.cu||{},B=db.biz,gst=T.tax&&d.tax!=='N';
 const title=d.type==='INV'&&gst?'TAX INVOICE':T.ttl;
 const hd=`<div class="hd pb">${logoHd(B)}
  <div class="bz"><div class="bn">${esc(k.name)}</div>${ln(br(k.addr))}${ln((k.phone?'\u260E '+esc(k.phone):'')+(k.phone&&k.email?' &nbsp; ':'')+(k.email?'\u2709 '+esc(k.email):''))}${k.state?ln(`<b>State Name</b> ${esc(k.state)}`):''}${k.gstin&&d.tax!=='N'?ln(`<b>${esc(k.gstLabel||'GSTIN')}:</b> ${esc(k.gstin)}`):''}</div>
  <div class="ttl">${title}</div></div>`;
 const bt=`<div class="bt"><b>${T.party}</b>${ln(esc(cu.company||cu.name))}${cu.company&&cu.name?ln(esc(cu.name)):''}${ln(br(cu.addr))}${d.branch?ln('<b>Branch:</b> '+esc(d.branch)):''}${cu.phone?ln('\u260E '+esc(cu.phone)):''}${ln(esc(cu.email))}${cu.gstin&&d.tax!=='N'?ln(`<b>GSTIN:</b> ${esc(cu.gstin)}`):''}${cu.state?ln(`<b>State Name:</b> ${esc(cu.state)}`):''}</div>`;
 const mi=`<div class="mi">${row(T.lbl+'#',esc(d.no))}${row(T.lbl+' Date:',fd(d.date))}${d.due?row(T.due+':',fd(d.due)):''}${d.ref?row('Ref:',esc(d.ref)):''}${isOrd(d.type)?(d.pri&&d.pri!=='N'?row('Priority:','<b class="vd">'+PRI[d.pri]+'</b>'):'')+row('Pieces:',pcs(d))+(d.trial?row('Trial date:',fd(d.trial)):''):''}${d.from?row('From:',esc(d.from)):''}${d.status==='Void'?'<div class="vd">VOID</div>':''}</div>`;
 let body='';
 if(d.type==='RC'){
  body=`<div class="rc"><p>Received with thanks from <b>${esc(cu.company||cu.name)}</b> the sum of <b>\u20B9${n2(d.amt)}</b></p><p><b>In words:</b> ${words(d.amt)}</p>
  <table class="kv"><tr><td>Payment mode</td><td>${esc(d.mode)}</td></tr>${d.invNo?`<tr><td>Against bill</td><td>${esc(d.invNo)}</td></tr>`:''}${d.note?`<tr><td>Note</td><td>${esc(d.note)}</td></tr>`:''}</table></div>`;
 }else{
  const c=calc(d),hasD=c.rows.some(r=>r.d);
  const cols=T.money?`<th class="r">QTY</th><th class="r">PRICE</th>${hasD?'<th class="r">DISC</th>':''}<th class="r">TOTAL</th>`:'<th class="r">QTY</th>';
  const rows=c.rows.map((r,i)=>`<tr class="pb"><td>${i+1}</td><td><b>${esc(r.n)}</b>${r.h?` <small>HSN ${esc(r.h)}</small>`:''}</td><td class="r">${r.q}${r.u&&r.u!=='Nos'?' '+esc(r.u):''}</td>${T.money?`<td class="r">\u20B9${n2(r.r)}</td>${hasD?`<td class="r">${r.d?r.d+'%':'-'}</td>`:''}<td class="r">\u20B9${n2(r.taxable)}</td>`:''}</tr>`).join('');
  body=`<table class="dtb"><thead><tr><th>#</th><th>DESCRIPTION</th>${cols}</tr></thead><tbody>${rows}</tbody></table>`;
  if(T.money){
   const tr=[['TAXABLE AMOUNT',c.sub]];
   Object.keys(c.br).sort((a,b)=>a-b).forEach(r=>{const x=c.br[r];if(d.tax==='CS'){const h=(r/2).toFixed(2);tr.push([`CGST <small>(${h}%)</small>`,x/2],[`SGST <small>(${h}%)</small>`,x/2])}else tr.push([`IGST <small>(${(+r).toFixed(2)}%)</small>`,x])});
   if(c.ship)tr.push(['SHIPPING / OTHER',c.ship]);
   if(c.rof)tr.push(['ROUND OFF',c.rof]);
   const paid=isOrd(d.type)?(+d.adv||0):(+d.paid||0);
   body+=`<div class="sm pb"><div class="w"><b>AMOUNT IN WORDS:</b><br>${words(c.g)}</div><table class="tt">${tr.map(x=>`<tr><td>${x[0]}</td><td>\u20B9${n2(x[1])}</td></tr>`).join('')}<tr class="gt"><td>${gst||d.type==='NB'?'GRAND TOTAL':'TOTAL'}</td><td>\u20B9${n2(c.g)}</td></tr>${(isInv(d.type)||isOrd(d.type))&&paid?`<tr><td>${isOrd(d.type)?'ADVANCE':'RECEIVED'}</td><td>\u20B9${n2(paid)}</td></tr><tr><td><b>BALANCE DUE</b></td><td><b>\u20B9${n2(Math.max(c.g-paid,0))}</b></td></tr>`:''}</table></div>`;
  }
 }
 const left=T.pay&&payOf(k)?`<div><b>PAYMENT INSTRUCTIONS</b><br>${br(payOf(k))}</div>`:d.type==='DN'?'<div><b>RECEIVED BY</b><div class="rb"></div></div>':'<div></div>';
 const foot=`<div class="ft pb">${left}<div class="sg"><b>For, ${esc(k.name)}</b>${B.sign?`<img src="${B.sign}">`:'<div class="gap"></div>'}<div>AUTHORIZED SIGNATURE</div></div></div>`;
 const nt=(d.notes?`<div class="nt pb"><b>NOTES</b><br>${br(d.notes)}</div>`:'')+(d.terms?`<div class="nt pb"><b>TERMS &amp; CONDITIONS</b><br>${br(d.terms)}</div>`:'');
 return `<div class="doc t${esc(db.biz.defTpl||'1')}" style="--ac:${esc(B.accent||'#4f46e5')}">${hd}<div class="mt pb">${bt}${mi}</div>${body}${foot}${nt}</div>`;
};

/* ---------- Tailor / workshop slip (no prices) ---------- */
const fabInfo=l=>l.fm==='S'?`Shop fabric: ${esc(l.f)}${l.fl?' ('+(+l.fl)+' m'+(l.q>1?' \u00D7 '+l.q:'')+')':''}`:l.fm==='G'?'Customer fabric'+(l.fd?': '+esc(l.fd):''):esc(l.f||'');
const lz=(l,k)=>l.lo&&l.lo[k]?' (loose)':'';
const sfx=(l,v)=>/^[\d.\/\s]+$/.test(v)?(l.u==='cm'?' cm':'\u2033'):'';
const slipHtml=d=>{
 const k=bizOf(d),cu=d.cu||{},B=db.biz,ls=d.mlines||[],corp=d.type==='UO';
 const fs=l=>{const g=gOf(l);return g?g.fields.map(f=>f.l):mf()};
 const hd=`<div class="hd pb">${logoHd(B)}<div class="bz"><div class="bn">${esc(k.name)}</div>${ln(k.phone?'\u260E '+esc(k.phone):'')}</div><div class="ttl">MEASUREMENT SLIP</div></div>`;
 const info=`<div class="mt pb"><div class="bt"><b>${corp?'CLIENT':'CUSTOMER'}</b>${ln(esc(cu.company||cu.name))}${cu.company&&cu.name?ln(esc(cu.name)):''}${d.branch?ln('<b>Branch:</b> '+esc(d.branch)):''}${cu.phone?ln('\u260E '+esc(cu.phone)):''}</div><div class="mi">${row('Order#',esc(d.no))}${row('Order date:',fd(d.date))}${d.due?row('Delivery date:',fd(d.due)):''}${d.pri&&d.pri!=='N'?row('Priority:','<b class="vd">'+PRI[d.pri].toUpperCase()+'</b>'):''}${d.trial?row('Trial date:',fd(d.trial)):''}${d._tag?row('For:','<b>'+esc(d._tag)+'</b>'):''}${row('Pieces:',pcs(d))}${d.ref?row('Ref:',esc(d.ref)):''}</div></div>`;
 const sum=`<table class="dtb"><thead><tr><th>#</th><th>ITEM / FABRIC</th><th class="r">QTY</th></tr></thead><tbody>${(d.items||[]).map((r,i)=>`<tr class="pb"><td>${i+1}</td><td><b>${esc(r.n)}</b></td><td class="r">${r.q}</td></tr>`).join('')}</tbody></table>`;
 const ft={};ls.filter(l=>l.fm==='S'&&l.fid).forEach(l=>{ft[l.f]=(ft[l.f]||0)+(+l.fl||0)*l.q});
 const fab=Object.keys(ft).length?`<div class="nt pb"><b>FABRIC FROM SHOP</b><br>${Object.entries(ft).map(([n,m])=>esc(n)+' \u2013 <b>'+(+m.toFixed(2))+' m</b>').join('<br>')}</div>`:'';
 const blk=(l,i)=>{
  const m=l.m||{},f0=fs(l),keys=[...f0.filter(f=>m[f]),...Object.keys(m).filter(f=>!f0.includes(f)&&m[f])];
  const title=corp||l.n?(l.n||'\u2014'):l.i;
  const n=l._n||i+1,code=corp?esc(d.no)+'-M'+String(n).padStart(2,'0')+' \u00B7 ':'',staff=[l.eid,l.dept,l.des].filter(Boolean).map(esc).join(' \u00B7 ');
  const sub=code+(corp||l.n?esc(l.i)+' \u00B7 ':'')+fabInfo(l)+(l.tl?' \u00B7 Tailor: '+esc(tlName(l.tl)):'');
  return `<div class="ms"><div class="mh"><b>${n}. ${esc(title)}</b><span>\u00D7${l.q}</span></div><div class="mg">${sub}</div>${staff?`<div class="mg">${staff}</div>`:''}<div class="mc">${keys.map(f=>`<div><small>${esc(f)}</small><b>${esc(m[f])}${sfx(l,m[f])}${l.lo&&l.lo[f]?' <i class="lz">loose</i>':''}</b></div>`).join('')||'<em>No measurements yet</em>'}</div>${l.t?`<div class="mn">\u270E ${esc(l.t)}</div>`:''}</div>`;
 };
 let rows='';for(let i=0;i<ls.length;i+=2)rows+=`<div class="msr pb">${blk(ls[i],i)}${ls[i+1]?blk(ls[i+1],i+1):'<div></div>'}</div>`;
 const nt=d.notes?`<div class="nt pb"><b>NOTES</b><br>${br(d.notes)}</div>`:'';
 return `<div class="doc slip t${esc(db.biz.defTpl||'1')}" style="--ac:${esc(B.accent||'#4f46e5')}">${hd}${info}${sum}${fab}<h4 class="sh">Measurements</h4>${rows}${nt}</div>`;
};

/* ---------- PDF engine: offline, A4, pages break between blocks (.pb), many documents per file ---------- */
const loadJs=src=>new Promise((ok,no)=>{const e=document.createElement('script');e.src=src;e.onload=ok;e.onerror=()=>no(new Error('load '+src));document.head.appendChild(e)});
const newPdf=async land=>{
 if(!window.html2canvas)await loadJs('vendor/html2canvas.min.js');
 if(!window.jspdf)await loadJs('vendor/jspdf.umd.min.js');
 return{pdf:new window.jspdf.jsPDF({unit:'pt',format:'a4',orientation:land?'l':'p',compress:true}),land:!!land,used:false};
};
const addHtml=async(P,html)=>{
 const W=P.land?1123:794,PH=P.land?794:1123,M=28;
 const h=document.createElement('div');
 h.style.cssText=`position:fixed;left:-10000px;top:0;width:${W}px;background:#fff`;
 h.innerHTML=html;document.body.appendChild(h);
 try{
  const el=h.firstChild;el.style.minHeight='0';           /* content height only - avoids a blank trailing page */
  const H=el.offsetHeight,t0=el.getBoundingClientRect().top,S=Math.max(1,Math.min(2,12000/H));
  const bs=[...el.querySelectorAll('.pb')].map(n=>n.getBoundingClientRect().bottom-t0).sort((a,b)=>a-b);
  const cv=await html2canvas(el,{scale:S,backgroundColor:'#fff',useCORS:true,windowWidth:W});
  const pw=P.pdf.internal.pageSize.getWidth(),k=pw/W,r=cv.height/H;
  let y=0,p=0;
  while(y<H-1){
   const top=p?M:0;let e;
   if(H-y<=PH-top+0.5)e=H;                                 /* rest fits on this page */
   else{const cap=y+PH-top-M;e=0;for(const b of bs)if(b<=cap&&b>y+60)e=b;if(!e)e=cap}
   const sy=Math.round(y*r),sh=Math.max(1,Math.min(cv.height-sy,Math.round((e-y)*r))),c=document.createElement('canvas');
   c.width=cv.width;c.height=sh;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,sh);x.drawImage(cv,0,sy,cv.width,sh,0,0,cv.width,sh);
   if(P.used)P.pdf.addPage();
   P.used=true;
   P.pdf.addImage(c.toDataURL('image/jpeg',0.92),'JPEG',0,top*k,pw,sh/r*k);
   y=e;p++;
  }
 }finally{h.remove()}
};
/* Android app (Capacitor): WebView cannot download blobs, so files go through the native share sheet */
const native=()=>!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());
const b64=blob=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(String(f.result).split(',')[1]);f.readAsDataURL(blob)});
const errMsg=e=>String((e&&(e.message||e.errorMessage))||e||'').slice(0,100);
const isCancel=e=>/cancel|abort|dismiss/i.test(errMsg(e));
/* save to app cache, then open the Android share sheet; falls back step by step and reports the real error */
const nativeShare=async(blob,name)=>{
 const C=window.Capacitor,FS=(C.Plugins&&C.Plugins.Filesystem)||C.registerPlugin('Filesystem'),SH=(C.Plugins&&C.Plugins.Share)||C.registerPlugin('Share');
 let r;
 try{r=await FS.writeFile({path:name,data:await b64(blob),directory:'CACHE'})}catch(e){throw new Error('Save: '+errMsg(e))}
 const errs=[];
 try{await SH.share({title:name,files:[r.uri],dialogTitle:name});return}catch(e){if(isCancel(e))throw e;errs.push(errMsg(e))}
 try{await SH.share({title:name,url:r.uri,dialogTitle:name});return}catch(e){if(isCancel(e))throw e;errs.push(errMsg(e))}
 try{const f=new File([blob],name,{type:blob.type||'application/pdf'});if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:name});return}}catch(e){if(isCancel(e))throw e;errs.push(errMsg(e))}
 throw new Error('Share: '+errs.join(' | '));
};
const nativeFail=e=>{if(!isCancel(e))toast('Sharing failed: '+errMsg(e),1)};
const dl=(blob,name)=>{
 if(native()){nativeShare(blob,name).catch(nativeFail);return}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4e3)};
const shareFile=async(blob,name,type,share)=>{
 if(native()){try{await nativeShare(blob,name);toast('Done')}catch(e){nativeFail(e)}return}
 if(!share){dl(blob,name);toast('Downloaded');return}
 const file=new File([blob],name,{type});
 if(navigator.canShare&&navigator.canShare({files:[file]})){
  try{await navigator.share({files:[file],title:name});toast('Shared')}
  catch(e){if(e&&e.name!=='AbortError'){dl(blob,name);toast('Sharing blocked - file downloaded instead')}else $('#toast').className=''}
 }else{dl(blob,name);toast('Sharing not supported here - file downloaded')}
};
const busy=on=>{document.querySelectorAll('[data-act$="Pdf"],[data-act^="slip"],[data-act^="rep"],[data-act^="ws"]').forEach(b=>b.disabled=on)};
const pdfName=(d,slip)=>((slip?'Measurement-Slip-':TYPES[d.type].n+'-')+d.no).replace(/[^A-Za-z0-9._-]+/g,'-')+'.pdf';
/* one or many documents -> one PDF. mk(item) returns the HTML for an item */
const bundlePdf=async(list,mk,name,share,land)=>{
 busy(true);toast('Preparing PDF\u2026');
 try{
  const P=await newPdf(land);
  for(let i=0;i<list.length;i++){if(list.length>1)toast(`Preparing ${i+1} of ${list.length}\u2026`);await addHtml(P,mk(list[i]))}
  await shareFile(P.pdf.output('blob'),name,'application/pdf',share);
 }catch(e){toast('Could not create PDF',1)}
 busy(false);
};
const pdfGo=(id,slip,share)=>{const d=find(id);if(d)return bundlePdf([d],slip?slipHtml:docHtml,pdfName(d,slip),share)};
A.savePdf=id=>pdfGo(id,0,0);
A.sharePdf=id=>pdfGo(id,0,1);
A.slipSave=id=>pdfGo(id,1,0);
A.slipShare=id=>pdfGo(id,1,1);
A.print=id=>{
 const d=find(id),t=document.title;
 $('#pv').innerHTML=docHtml(d);
 document.title=d.no;window.onafterprint=()=>{document.title=t};
 window.print();
};
