'use strict';
/* =====================================================================
   Billbook core - utilities, document types, data store, numbering, tax maths.
   Load order: core, docs, views, orders, reports, app
   Upgrade path: bump VER, add MIG[oldVer]=db=>{...}; bump the cache name in sw.js.
   ===================================================================== */
const KEY='invapp_db',VER=7,APPV='3.23.1';
const $=(s,r=document)=>r.querySelector(s);
const uid=()=>Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-3);
const clone=o=>JSON.parse(JSON.stringify(o));
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const br=s=>esc(s).replace(/\n/g,'<br>');
const n2=v=>(+v||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
const fd=s=>s?String(s).split('-').reverse().join('/'):'';
const gv=id=>$('#'+id).value.trim();
const sel=(v,l)=>l.map(([k,t])=>`<option value="${esc(k)}"${String(k)===String(v)?' selected':''}>${esc(t)}</option>`).join('');
const sk=s=>String(s||'').toLowerCase().replace(/[^a-z]/g,'');
const app=$('#app'),A={},R={};
let toastT;
const toast=(t,err)=>{const e=$('#toast');e.textContent=t;e.className='show'+(err?' err':'');clearTimeout(toastT);toastT=setTimeout(()=>e.className='',err?7000:2600)};

/* ---------- Document types ---------- */
const TYPES={
 QT:{n:'Quotation',ic:'\uD83D\uDCDD',desc:'Manage all quotations',pre:'QT-',lbl:'Quotation',party:'BILL TO',pn:'Customer',due:'Valid until',money:1,items:1,tax:1,pay:1,ttl:'QUOTATION'},
 OD:{n:'Order',ic:'\u2702\uFE0F',desc:'Walk-in tailoring orders',pre:'RO-',lbl:'Order',party:'CUSTOMER',pn:'Customer',due:'Delivery date',money:1,items:1,tax:1,pay:1,ttl:'ORDER'},
 UO:{n:'Bulk Order',ic:'\uD83C\uDFE2',desc:'Corporate & bulk uniform orders',pre:'UO-',lbl:'Order',party:'CLIENT',pn:'Client',due:'Delivery date',money:1,items:1,tax:1,pay:1,ttl:'UNIFORM ORDER'},
 INV:{n:'GST Bill',ic:'\uD83E\uDDFE',desc:'GST invoices (own number series)',pre:'INV-',lbl:'Invoice',party:'BILL TO',pn:'Customer',due:'Due date',money:1,items:1,tax:1,pay:1,ttl:'INVOICE'},
 NB:{n:'Non-GST Bill',ic:'\uD83D\uDCD2',desc:'Bills without GST (separate numbers)',pre:'NG-',lbl:'Bill',party:'BILL TO',pn:'Customer',due:'Due date',money:1,items:1,tax:0,pay:1,ttl:'BILL'},
 PO:{n:'Purchase Order',ic:'\uD83D\uDED2',desc:'Manage all purchase orders',pre:'PO-',lbl:'PO',party:'VENDOR',pn:'Vendor',due:'Delivery date',money:1,items:1,tax:1,pay:0,ttl:'PURCHASE ORDER'},
 PI:{n:'Proforma Invoice',ic:'\uD83D\uDCC4',desc:'Manage all proforma invoices',pre:'PI-',lbl:'Proforma',party:'BILL TO',pn:'Customer',due:'Valid until',money:1,items:1,tax:1,pay:1,ttl:'PROFORMA INVOICE'},
 DN:{n:'Delivery Note',ic:'\uD83D\uDE9A',desc:'Manage delivery notes / challans',pre:'DN-',lbl:'Delivery Note',party:'DELIVER TO',pn:'Customer',due:'',money:0,items:1,tax:0,pay:0,ttl:'DELIVERY NOTE'},
 RC:{n:'Receipt',ic:'\uD83D\uDCB0',desc:'Manage all receipts',pre:'RC-',lbl:'Receipt',party:'RECEIVED FROM',pn:'Customer',due:'',money:1,items:0,tax:0,pay:0,ttl:'RECEIPT'}
};
const TKEYS=Object.keys(TYPES);
const gstOn=()=>db.biz.gstOn!==false;
const gDef=()=>db.biz.gstDef!=null&&db.biz.gstDef!==''?+db.biz.gstDef:5;
const isInv=t=>t==='INV'||t==='NB';      /* bills that can receive payments */
const isOrd=t=>t==='OD'||t==='UO';       /* tailoring orders */
const TPL=[['1','Classic'],['2','Modern'],['3','Minimal'],['4','Bordered'],['5','Elegant']];
const MODES=['Cash','UPI','Bank transfer','Cheque','Card'].map(x=>[x,x]);
const GR=[0,5,12,18,28].map(x=>[x,x]);
const PRI={N:'Normal',U:'Urgent',E:'Express'};
/* workflow stages (separate from document status Open/Delivered/Invoiced/Void) */
const STAGES={OD:['Received','Cutting','In Stitching','Trial Ready','Packing','Completed','Delivered'],UO:['Measuring','Cutting','In Stitching','Quality Check','Packing','Ready','Delivered']};

/* ---------- Default garment catalogue (editable in the app) ---------- */
const tbl=(labels,rows)=>Object.fromEntries(Object.entries(rows).map(([s,v])=>[s,Object.fromEntries(labels.map((l,i)=>[l,String(v[i])]))]));
const seedGarments=()=>{
 const sl=['Length','Chest','Waist','Shoulder','Sleeve','Collar / Neck','Cuff'],pl=['Length','Waist','Hip','Thigh','Knee','Bottom / Hem','Inseam'],bl=['Length','Chest','Waist','Shoulder','Sleeve'];
 return[
  {id:'g_shirt',name:'Shirt',cat:'Top',rate:0,unit:'in',fields:[{l:'Length',req:1},{l:'Chest',req:1},{l:'Waist',req:0},{l:'Shoulder',req:1},{l:'Sleeve',req:1},{l:'Collar / Neck',req:1},{l:'Cuff',req:0}],sizes:tbl(sl,{S:[28,38,34,16.5,24,15,9],M:[29,40,36,17,24.5,15.5,9.5],L:[30,42,38,17.5,25,16,10],XL:[31,44,40,18,25.5,16.5,10]})},
  {id:'g_pant',name:'Pant (Trouser)',cat:'Bottom',rate:0,unit:'in',fields:[{l:'Length',req:1},{l:'Waist',req:1},{l:'Hip',req:1},{l:'Thigh',req:0},{l:'Knee',req:0},{l:'Bottom / Hem',req:0},{l:'Inseam',req:0}],sizes:tbl(pl,{30:[39,30,36,20,17,14,11],32:[40,32,38,22,17.5,14.5,11],34:[40,34,40,24,18,15,11],36:[41,36,42,26,18.5,15.5,11],38:[42,38,44,28,19,16,11]})},
  {id:'g_blazer',name:'Blazer / Jacket',cat:'Outerwear',rate:0,unit:'in',fields:[{l:'Length',req:1},{l:'Chest',req:1},{l:'Waist',req:0},{l:'Shoulder',req:1},{l:'Sleeve',req:1}],sizes:tbl(bl,{38:[28,38,32,17,24.5],40:[29,40,34,17.5,25],42:[30,42,36,18,25.5],44:[31,44,38,18.5,26]})}
 ];
};
const MF='Length, Chest, Waist, Hip, Shoulder, Sleeve, Neck, Thigh, Bottom'; /* fallback fields for custom garments */

/* ---------- Data store ---------- */
const DEF=()=>({v:VER,biz:{gstLabel:'GSTIN',defTpl:'1',accent:'#4f46e5',mfields:MF},seq:{},clients:[],products:[],terms:[],garments:seedGarments(),fabrics:[],tailors:[],docs:[],exps:[],asg:[],lpay:[]});
const MIG={}; /* MIG[n]=fn(db): upgrade schema n -> n+1 */
MIG[1]=d=>{
 const b=d.biz=d.biz||{};
 if(!b.pay){const p=[b.bank,b.acc&&'A/c: '+b.acc,b.ifsc&&'IFSC: '+b.ifsc,b.upi&&'UPI: '+b.upi].filter(Boolean).join('\n');if(p)b.pay=p}
 if(b.terms){d.terms=d.terms||[];d.terms.push({id:uid(),title:'Default',text:b.terms,def:true});delete b.terms}
 (d.docs||[]).forEach(x=>{x.tpl=x.tpl||'1'});
};
MIG[2]=d=>{ /* v3: garment catalogue, fabric stock, order priority */
 if(!Array.isArray(d.garments)||!d.garments.length)d.garments=seedGarments();
 d.fabrics=d.fabrics||[];
 (d.docs||[]).forEach(x=>{if(x.type==='OD'||x.type==='UO'){x.pri=x.pri||'N';x.fu=x.fu||{}}});
};
MIG[3]=d=>{ /* v4: tailors, workflow stage, per-piece progress, advance + trial date */
 d.tailors=d.tailors||[];
 (d.docs||[]).forEach(x=>{if(x.type==='OD'||x.type==='UO'){x.stage=x.stage||(x.status==='Delivered'?'Delivered':STAGES[x.type][0]);x.trial=x.trial||'';x.adv=+x.adv||0;(x.mlines||[]).forEach(l=>{l.tl=l.tl||'';l.cut=l.cut||0;l.sti=l.sti||0})}});
};
MIG[4]=d=>{ /* v5: payment history on orders (adv stays as their total), expenses */
 d.exps=d.exps||[];
 (d.docs||[]).forEach(x=>{if(x.type==='OD'||x.type==='UO'){x.pays=x.pays||[];if(!x.pays.length&&+x.adv>0)x.pays=[{id:'p'+x.id,date:x.date||'',amt:+x.adv,mode:'Cash',note:'Advance'}]}});
};
MIG[5]=d=>{d.asg=d.asg||[]}; /* v6: labour assignments */
MIG[6]=d=>{d.lpay=d.lpay||[]}; /* v7: payments to labour */
/* starter products for a tailoring shop (rates left empty; edit or delete freely) */
const SEEDP=[['Buttons (set)','','Set',18],['Zip','','Pcs',18],['Lining cloth','','Mtr',18],['Interlining / fusing','','Mtr',18],['Thread reel','','Nos',18],['Hook & eye','','Set',18],['Elastic','','Mtr',18],['Shoulder pad','','Pair',18],['Label / tag','','Nos',18],['Packing (cover & hanger)','','Nos',18],['Alteration charge','9988','Job',5],['Embroidery / logo work','9988','Pcs',5]];
const norm=d=>{
 d=Object.assign(DEF(),d);
 while(d.v<VER){if(MIG[d.v])MIG[d.v](d);d.v++}
 if(!d.seedP){SEEDP.forEach((s,i)=>{if(!d.products.some(p=>p.id==='ps'+i))d.products.push({id:'ps'+i,name:s[0],hsn:s[1],unit:s[2],rate:0,gst:s[3]})});d.seedP=1}
 d.biz=Object.assign({gstLabel:'GSTIN',defTpl:'1',accent:'#4f46e5',mfields:MF},d.biz);d.tailors=d.tailors||[];
 TKEYS.forEach(t=>{if(!d.seq[t])d.seq[t]={prefix:TYPES[t].pre,next:1,pad:4}});
 return d;
};
let db;try{db=norm(JSON.parse(localStorage.getItem(KEY))||{})}catch(e){db=norm({})}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(db));if(typeof SY!=='undefined')SY.touch();if(typeof LB!=='undefined')LB.touch();return true}catch(e){toast('Storage full - export a backup',1);return false}};
const syOn=()=>typeof SY!=='undefined'&&SY.on();
const SY_off=()=>typeof SY!=='undefined'&&SY.needOnline();
const find=id=>db.docs.find(d=>d.id===id);
/* items shared by the admin are read only for normal accounts */
const roCat=(a,id)=>{const x=a.find(y=>y.id===id);if(x&&x._cat){toast('Shared by the admin - cannot be changed',1);return true}return false};
const snap=()=>clone({...db.biz,logo:undefined,sign:undefined});

/* ---------- Numbering: one gap-free series per type; void instead of delete ---------- */
const fmtNo=t=>{const s=db.seq[t];return s.prefix+String(s.next).padStart(s.pad,'0')};
const assignNo=d=>{
 if(syOn()){ /* sync on: the cloud gives the final number; until then it is a draft (shown first in lists) */
  d.draft=1;d.cr=Date.now();d.seq=9e9+Math.floor((d.cr-1.7e12)/1e3);d.no='DRAFT-'+uid().slice(0,4).toUpperCase();return;
 }
 const s=db.seq[d.type];let no;do{no=fmtNo(d.type);d.seq=s.next;s.next++}while(db.docs.some(x=>x.no===no&&x.type===d.type));d.no=no};
const maxSeq=t=>Math.max(0,...db.docs.filter(d=>d.type===t&&!d.draft).map(d=>d.seq||0));

/* ---------- Calculation ---------- */
const calc=d=>{
 let sub=0,tt=0;const br={};
 const rows=(d.items||[]).map(i=>{const gp=d.gm==='O'?(+d.gr||0):i.g,b=i.q*i.r,t=b-b*i.d/100,x=d.tax==='N'?0:t*gp/100;sub+=t;tt+=x;if(x)br[gp]=(br[gp]||0)+x;return{...i,g:gp,taxable:t,tax:x,total:t+x}});
 let g=sub+tt+(+d.ship||0),rof=0;
 if(+d.ro){rof=Math.round(g)-g;g=Math.round(g)}
 return{rows,sub,tt,br,ship:+d.ship||0,rof,g};
};
const total=d=>d.type==='RC'?(+d.amt||0):calc(d).g;
const stOf=d=>{
 if(d.status==='Void')return 'Void';
 if(d.type==='RC')return 'Received';
 if(isInv(d.type)){const g=total(d),p=+d.paid||0;return g>0&&p>=g-0.005?'Paid':p>0?'Partial':'Unpaid'}
 return d.status;
};
const W1=['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
const W2=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
const w=n=>n<20?W1[n]:W2[Math.floor(n/10)]+(n%10?'-'+W1[n%10].toLowerCase():'');
const w3=n=>(n>99?W1[Math.floor(n/100)]+' Hundred'+(n%100?' ':''):'')+(n%100?w(n%100):'');
const words=a=>{
 let r=Math.floor(a+1e-9),p=Math.round((a-r)*100),s='';
 if(!r&&!p)return 'Zero Rupees Only/-';
 [[10000000,'Crore'],[100000,'Lakh'],[1000,'Thousand']].forEach(([v,l])=>{const q=Math.floor(r/v);if(q){s+=w3(q)+' '+l+' ';r%=v}});
 if(r)s+=w3(r)+' ';
 s=s.trim();
 return (s?s+' Rupees':'')+(p?(s?' and ':'')+w(p)+' Paise':'')+' Only/-';
};
/* receipts adjust the paid amount of the bill they are linked to */
const unapply=d=>{if(d.type==='RC'&&d.inv&&d.applied){const i=find(d.inv);if(i)i.paid=Math.max((+i.paid||0)-d.applied,0)}if(d.type==='RC')d.applied=0};
/* ---------- Payments: orders keep pays[] (adv = their sum); bills use linked receipts ---------- */
/* an order that only has the old advance number gets it as its first payment (same id on every phone) */
const payInit=d=>{if(isOrd(d.type)&&!(d.pays&&d.pays.length)&&+d.adv>0)d.pays=[{id:'p'+d.id,date:d.date||'',amt:+d.adv,mode:'Cash',note:'Advance'}]};
const paySum=d=>(d.pays||[]).reduce((s,p)=>s+(+p.amt||0),0);
const paySet=d=>{d.adv=Math.round(paySum(d)*100)/100};
const payRows=d=>{
 if(isOrd(d.type))return (d.pays||[]).slice().sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
 const r=db.docs.filter(x=>x.type==='RC'&&x.inv===d.id&&x.status!=='Void'&&(+x.applied||0)>0).map(x=>({id:x.id,rc:1,date:x.date,amt:+x.applied,mode:x.mode,note:x.no}));
 const c=(+d.paid||0)-r.reduce((s,x)=>s+x.amt,0);
 if(c>0.005)r.push({id:'carry',date:d.date,amt:c,mode:'Advance',note:d.from?'from '+d.from:''});
 return r.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
};
/* every rupee received between two dates (YYYY-MM-DD): order payments + receipts */
const payIn=(from,to)=>{
 const o=[];
 db.docs.forEach(d=>{
  if(d.status==='Void')return;
  const who=(d.cu&&(d.cu.company||d.cu.name))||'';
  if(isOrd(d.type))(d.pays||[]).forEach(p=>{if(p.date>=from&&p.date<=to)o.push({date:p.date,amt:+p.amt||0,mode:p.mode||'Cash',who,no:d.no,id:d.id})});
  else if(d.type==='RC'&&d.date>=from&&d.date<=to)o.push({date:d.date,amt:+d.amt||0,mode:d.mode||'Cash',who,no:d.no,id:d.id});
 });
 return o;
};
const apply=d=>{if(d.type==='RC'&&d.inv){const i=find(d.inv);if(i){const bal=Math.max(total(i)-(+i.paid||0),0),a=Math.min(+d.amt||0,bal);i.paid=(+i.paid||0)+a;d.applied=a}}};
