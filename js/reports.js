'use strict';
/* =====================================================================
   Billbook reports - month / date-range / financial-year registers as PDF, all bills in one PDF, CSV.
   Voided numbers are listed (so the series shows no gap) but excluded from totals.
   ===================================================================== */
const RP={type:'INV',mode:'month',month:today().slice(0,7),from:today().slice(0,8)+'01',to:today()};
const RTYPES=[['INV','GST invoices'],['NB','Non-GST bills'],['BILLS','All bills (GST + non-GST)'],['RC','Receipts'],['QT','Quotations'],['OD','Retail orders'],['UO','Uniform orders'],['PO','Purchase orders'],['PI','Proforma invoices'],['DN','Delivery notes']];
const fyOf=d=>{const y=+d.slice(0,4),m=+d.slice(5,7);return m>=4?y:y-1}; /* Indian FY: Apr-Mar */
const rpRange=()=>{
 if(RP.mode==='month'){const m=RP.month||today().slice(0,7),y=+m.slice(0,4),mo=+m.slice(5,7),last=new Date(y,mo,0).getDate();return[m+'-01',m+'-'+String(last).padStart(2,'0')]}
 if(RP.mode==='fy'){const y=fyOf(today());return[y+'-04-01',(y+1)+'-03-31']}
 return[RP.from||'0000-00-00',RP.to||'9999-99-99'];
};
const rpLabel=()=>{
 const [a,b]=rpRange();
 if(RP.mode==='month'){return new Date(a+'T00:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'})}
 if(RP.mode==='fy'){const y=+a.slice(0,4);return 'FY '+y+'-'+String(y+1).slice(2)}
 return fd(a)+' to '+fd(b);
};
const rpFile=()=>{const [a,b]=rpRange();return RP.mode==='month'?RP.month:a+'_to_'+b};
const rpDocs=()=>{
 const [a,b]=rpRange(),ok=RP.type==='BILLS'?isInv:t=>t===RP.type;
 return db.docs.filter(d=>ok(d.type)&&d.date>=a&&d.date<=b).sort((x,y)=>x.date.localeCompare(y.date)||x.type.localeCompare(y.type)||(x.seq||0)-(y.seq||0));
};
const rpHasTax=()=>RP.type!=='RC'&&RP.type!=='DN'&&RP.type!=='NB';
const rpCols=()=>{
 const t=RP.type;
 if(t==='RC')return['Date','No','Customer','Mode','Against bill','Amount'];
 if(t==='DN')return['Date','No','Customer','Ref','Pieces'];
 const c=['Date','No','Customer'];
 if(rpHasTax())c.push('GSTIN','Taxable','CGST','SGST','IGST');
 else c.push('Taxable');
 c.push('Total');
 if(t==='INV'||t==='NB'||t==='BILLS')c.push('Paid','Balance','Status');
 else if(isOrd(t))c.push('Status');
 return c;
};
/* one row of numbers per document; voids keep their number but count as zero */
const rpRow=d=>{
 const v=d.status==='Void',t=d.type,cu=d.cu||{},nm=cu.company||cu.name||'',base={date:d.date,no:d.no,cu:nm,v};
 if(t==='RC')return{...base,mode:d.mode,inv:d.invNo||'',total:v?0:+d.amt||0};
 if(t==='DN')return{...base,ref:d.ref||'',pcs:(d.items||[]).reduce((s,i)=>s+(+i.q||0),0),total:0};
 const c=calc(d),gst=d.tax!=='N';
 const r={...base,gstin:cu.gstin||'',taxable:v?0:c.sub,cgst:v||d.tax!=='CS'?0:c.tt/2,sgst:v||d.tax!=='CS'?0:c.tt/2,igst:v||d.tax!=='I'?0:c.tt,total:v?0:c.g,gst};
 if(isInv(t)){r.paid=v?0:Math.min(+d.paid||0,c.g);r.bal=v?0:Math.max(c.g-(+d.paid||0),0);r.st=stOf(d)}
 else if(isOrd(t))r.st=v?'Void':d.status;
 return r;
};
const rpTable=docs=>{
 const cols=rpCols(),rows=docs.map(rpRow),live=rows.filter(r=>!r.v);
 const sum=k=>live.reduce((s,r)=>s+(+r[k]||0),0);
 const tcode=RP.type;
 const cells=r=>{
  const m=k=>r.v?'\u2014':n2(r[k]),d=fd(r.date);
  if(tcode==='RC')return[d,r.no,r.cu,r.mode,r.inv,m('total')];
  if(tcode==='DN')return[d,r.no,r.cu,r.ref,r.pcs];
  const a=[d,r.no,r.cu];
  if(rpHasTax())a.push(r.gstin,m('taxable'),m('cgst'),m('sgst'),m('igst'));else a.push(m('taxable'));
  a.push(m('total'));
  if(r.paid!==undefined)a.push(m('paid'),m('bal'),r.st);else if(r.st)a.push(r.st);
  return a;
 };
 const tot=[];
 if(tcode==='RC')tot.push('Total','','','','',n2(sum('total')));
 else if(tcode==='DN')tot.push('Total','','','',live.reduce((s,r)=>s+(r.pcs||0),0));
 else{
  tot.push('Total','','');
  if(rpHasTax())tot.push('',n2(sum('taxable')),n2(sum('cgst')),n2(sum('sgst')),n2(sum('igst')));else tot.push(n2(sum('taxable')));
  tot.push(n2(sum('total')));
  if(tcode==='INV'||tcode==='NB'||tcode==='BILLS')tot.push(n2(sum('paid')),n2(sum('bal')),'');
  else if(isOrd(tcode))tot.push('');
 }
 const num=c=>/^(Taxable|CGST|SGST|IGST|Total|Paid|Balance|Amount|Pieces)$/.test(c);
 return{cols,rows,live,cells,tot,num,sum};
};
const regHtml=docs=>{
 const B=db.biz,T=rpTable(docs),name=(RTYPES.find(x=>x[0]===RP.type)||[])[1]||'';
 const body=docs.map((d,i)=>`<tr class="pb${T.rows[i].v?' vdr':''}">${T.cells(T.rows[i]).map((c,j)=>`<td${T.num(T.cols[j])?' class="r"':''}>${esc(c)}</td>`).join('')}</tr>`).join('');
 const voids=T.rows.length-T.live.length;
 return `<div class="doc reg" style="--ac:${esc(B.accent||'#4f46e5')}"><div class="hd pb">${logoHd(B)}<div class="bz"><div class="bn">${esc(B.name)}</div>${B.gstin?ln(`<b>${esc(B.gstLabel||'GSTIN')}:</b> ${esc(B.gstin)}`):''}</div><div class="ttl" style="width:260px">${esc(name.toUpperCase())} REGISTER<br><small>${esc(rpLabel())}</small></div></div>
 <table class="dtb rg"><thead><tr class="pb">${T.cols.map(c=>`<th${T.num(c)?' class="r"':''}>${c.toUpperCase()}</th>`).join('')}</tr></thead><tbody>${body}<tr class="pb tr">${T.tot.map((c,j)=>`<td${T.num(T.cols[j])?' class="r"':''}><b>${esc(c)}</b></td>`).join('')}</tr></tbody></table>
 <div class="nt pb">${docs.length} document${docs.length===1?'':'s'}${voids?` \u00B7 ${voids} voided (shown struck through, not counted)`:''} \u00B7 Generated ${fd(today())}</div></div>`;
};

/* ---------- Page ---------- */
const rpPreview=()=>{
 const docs=rpDocs(),T=rpTable(docs),has=docs.length>0;
 const g=T.sum('total');
 $('#rp_pv').innerHTML=`<div class="stats"><div class="stat a"><small>${esc(rpLabel())}</small><b>${docs.length} docs</b></div><div class="stat"><small>Total</small><b>\u20B9${n2(g)}</b></div>${T.live.length&&T.live[0].paid!==undefined?`<div class="stat"><small>Received</small><b>\u20B9${n2(T.sum('paid'))}</b></div><div class="stat"><small>Outstanding</small><b>\u20B9${n2(T.sum('bal'))}</b></div>`:''}${rpHasTax()&&has?`<div class="stat"><small>Total GST</small><b>\u20B9${n2(T.sum('cgst')+T.sum('sgst')+T.sum('igst'))}</b></div>`:''}</div>`+
 docs.slice(0,50).map(d=>{const s=stOf(d);return `<div class="li" data-act="view" data-id="${d.id}"><div><b>${esc(d.no)}</b><div>${esc(d.cu.company||d.cu.name)}</div><small>${fd(d.date)}</small></div><div class="r"><b>\u20B9${n2(total(d))}</b><br><span class="badge ${s}">${s}</span></div></div>`}).join('')+(docs.length>50?`<p class="mut">\u2026and ${docs.length-50} more (all included in the PDF)</p>`:'')+(has?'':'<p class="mut">No documents in this period</p>');
};
R.reports=()=>{
 app.innerHTML=`<h2>Reports</h2><p class="mut">Share a register or all bills of a month, financial year or any date range as one PDF.</p>
 <div class="card"><div class="g">
  <label class="w2">Document type<select data-chg="repSet" data-k="type">${sel(RP.type,RTYPES)}</select></label>
  <label class="w2">Period<select data-chg="repSet" data-k="mode">${sel(RP.mode,[['month','Month'],['custom','Date range'],['fy','This financial year (Apr\u2013Mar)']])}</select></label>
  ${RP.mode==='month'?`<label class="w2">Month<input type="month" data-chg="repSet" data-k="month" value="${esc(RP.month)}"></label>`:''}
  ${RP.mode==='custom'?`<label>From<input type="date" data-chg="repSet" data-k="from" value="${esc(RP.from)}"></label><label>To<input type="date" data-chg="repSet" data-k="to" value="${esc(RP.to)}"></label>`:''}
 </div></div>
 <div class="bar"><button class="b pri" data-act="repShare">Share register PDF</button><button class="b" data-act="repSave">Download register</button></div>
 <div class="bar"><button class="b pri" data-act="repBills">Share all bills (one PDF)</button><button class="b" data-act="repBillsSave">Download all bills</button><button class="b" data-act="repCsv">CSV</button></div>
 <div id="rp_pv"></div>`;
 rpPreview();
};
A.repSet=(v,el)=>{
 RP[el.dataset.k]=v;
 if(el.dataset.k==='from'&&RP.to<v)RP.to=v;
 if(el.dataset.k==='to'&&RP.from>v)RP.from=v;
 if(el.dataset.k==='type'||el.dataset.k==='mode')R.reports();else rpPreview();
};
const rpNeed=()=>{const d=rpDocs();if(!d.length)toast('No documents in this period',1);return d.length?d:null};
const rpName=()=>(RP.type+'-'+rpFile()).replace(/[^A-Za-z0-9._-]+/g,'-');
const rpReg=share=>{const d=rpNeed();if(d)bundlePdf([d],regHtml,'Register-'+rpName()+'.pdf',share,true)};
const rpBills=share=>{
 const d=rpNeed();if(!d)return;
 const bills=d.filter(x=>x.status!=='Void');
 if(!bills.length)return toast('Only voided bills in this period',1);
 bundlePdf(bills,docHtml,'Bills-'+rpName()+'.pdf',share);
};
A.repShare=()=>rpReg(1);
A.repSave=()=>rpReg(0);
A.repBills=()=>rpBills(1);
A.repBillsSave=()=>rpBills(0);
A.repCsv=()=>{
 const d=rpNeed();if(!d)return;
 const T=rpTable(d),q=s=>'"'+String(s==null?'':s).replace(/"/g,'""')+'"';
 const lines=[T.cols.map(q).join(',')];
 T.rows.forEach(r=>{
  const c=T.cells(r).map((x,j)=>T.num(T.cols[j])&&x!=='\u2014'?String(x).replace(/,/g,''):x);
  lines.push((r.v?c.map((x,j)=>j===T.cols.length-1?'VOID':x):c).map(q).join(','));
 });
 lines.push(T.tot.map((x,j)=>q(T.num(T.cols[j])?String(x).replace(/,/g,''):x)).join(','));
 dl(new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv'}),'Register-'+rpName()+'.csv');
 toast('CSV downloaded');
};
