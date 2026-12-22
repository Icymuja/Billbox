/* Order tracking: progress %, Packing / Ready steps, owner-only Call, SMS to the customer */
const TR={};
const PCT={'Received':0,'Measuring':0,'Cutting':20,'In Stitching':50,'Trial Ready':70,'Quality Check':70,'Packing':80,'Completed':90,'Ready':90,'Delivered':100};
TR.owner=()=>!(typeof CL!=='undefined'&&CL.isEmp&&CL.isEmp());
TR.rdy=d=>d.type==='UO'?'Ready':'Completed';
TR.mine=d=>db.asg.filter(a=>a.doc===d.id);
TR.pct=d=>{
 if(d.status==='Delivered'||d.stage==='Delivered')return 100;
 const base=PCT[d.stage]||0,mine=TR.mine(d);
 if(!mine.length||base>=80)return base;
 const rs=[...new Set(mine.map(a=>a.role))],need=(d.mlines||[]).reduce((s,l)=>s+(+l.q||0),0)*rs.length;
 let got=0;mine.forEach(a=>{if(a.st==='V')got+=+a.pcs||0;else if(a.st==='D')got+=(+a.pcs||0)*0.5});
 return Math.max(base,Math.min(79,Math.round(got/Math.max(need,1)*80)));
};
TR.note=d=>{
 const m=TR.mine(d),w=m.filter(a=>a.st==='D').length,a=m.filter(x=>x.st==='A').length;
 return [d.stage,w?w+' to verify':'',a?a+' with labour':''].filter(Boolean).join(' \u00B7 ');
};
TR.bar=p=>`<div class="pb2"><i style="width:${p}%"></i></div>`;
TR.row=d=>{
 if(!isOrd(d.type)||d.status==='Void')return '';
 const p=TR.pct(d);
 return `<div class="trw">${TR.bar(p)}<small><b>${p}%</b> \u00B7 ${esc(TR.note(d))}</small></div>`;
};
TR.callBtn=(d,cls)=>{
 const ph=String((d.cu&&d.cu.phone)||'').replace(/[^\d+]/g,'');
 return TR.owner()&&ph?`<button class="b sm call ${cls||''}" data-act="callTo" data-id="${ph}">\uD83D\uDCDE Call</button>`:'';
};
A.callTo=id=>{if(id)location.href='tel:'+id};
/* card on the order page */
TR.card=d=>{
 if(!isOrd(d.type)||d.status!=='Open'||!TR.owner())return '';
 const p=TR.pct(d),m=TR.mine(d),w=m.filter(a=>a.st==='D').length,rd=TR.rdy(d),S=STAGES[d.type],ix=s=>S.indexOf(s);
 const lab=typeof labOn==='function'&&labOn();
 return `<div class="card trc"><div class="row" style="margin:0"><b>Order progress</b><b class="pcx">${p}%</b></div>${TR.bar(p)}<small>${esc(TR.note(d))}</small>
 <div class="bar" style="margin-top:10px">
  ${w&&lab?`<button class="b pri sm" data-act="asgChk" data-id="${d.id}">\u2705 Verify ${w} done</button>`:''}
  ${lab?`<button class="b sm" data-act="asgOrd" data-id="${d.id}">\uD83D\uDC77 Assign more</button>`:''}
  ${ix(d.stage)<ix('Packing')?`<button class="b sm" data-act="trSet" data-id="${d.id}" data-s="Packing">\uD83D\uDCE6 Packing</button>`:''}
  ${ix(d.stage)<ix(rd)?`<button class="b pri2 sm" data-act="trSet" data-id="${d.id}" data-s="${rd}">\uD83C\uDF89 Mark ready</button>`:''}
  ${TR.callBtn(d)}
 </div></div>`;
};
A.asgChk=id=>{AS.tab='chk';AS.q='';go('#/assign/chk')};
A.trSet=(id,b)=>A.setStage(b.dataset.s,{dataset:{id}});
/* SMS (opens the phone's messages app with the text ready; the owner taps Send) */
TR.msg=d=>{
 const B=db.biz,nm=d.cu.name||d.cu.company||'',due=Math.max(total(d)-(+d.adv||0),0);
 return `Hello ${nm}, your order ${d.no} is ready for pickup.`+(due>0.005?` Balance to pay: Rs ${n2(due)}.`:'')+` Thank you - ${B.name||''}${B.phone?' '+B.phone:''}`;
};
TR.smsAsk=d=>{
 const ph=String((d.cu&&d.cu.phone)||'').replace(/[^\d+]/g,'');
 if(!TR.owner()||!ph)return;
 modal(`<h3>Order ready</h3><p class="mut">Send an SMS to ${esc(d.cu.name||d.cu.company||'')} (${esc(ph)})?</p><div class="g"><label class="w2">Message<textarea id="sm_t" rows="4">${esc(TR.msg(d))}</textarea></label></div><div class="bar"><button class="b pri" data-act="smsGo" data-id="${d.id}">\uD83D\uDCE9 Send SMS</button><button class="b" data-act="close">Skip</button></div>`);
};
A.smsGo=id=>{
 const d=find(id);if(!d)return;
 const ph=String(d.cu.phone||'').replace(/[^\d+]/g,''),t=($('#sm_t')||{}).value||TR.msg(d);
 d.smsAt=today();save();closeM();
 location.href='sms:'+ph+'?body='+encodeURIComponent(t);
};
const _ss=A.setStage;
A.setStage=(v,el)=>{
 const d0=find(el.dataset.id),was=d0&&d0.stage;_ss(v,el);
 const d=find(el.dataset.id);
 if(d&&isOrd(d.type)&&v===TR.rdy(d)&&was!==v&&d.status==='Open')setTimeout(()=>TR.smsAsk(d),250);
};
/* overall strip on the Orders page */
TR.sum=()=>{
 const o=db.docs.filter(d=>isOrd(d.type)&&d.status==='Open');
 if(!o.length)return '';
 const avg=Math.round(o.reduce((s,d)=>s+TR.pct(d),0)/o.length),late=o.filter(d=>d.due&&d.due<today()).length,pk=o.filter(d=>d.stage==='Packing').length,rd=o.filter(d=>d.stage===TR.rdy(d)).length;
 const t=(k,n,l)=>`<div data-act="ohSt" data-id="${k}"><b>${n}</b><small>${l}</small></div>`;
 return `<div class="card trs"><div class="row" style="margin:0"><b>Overall</b><b class="pcx">${avg}%</b></div>${TR.bar(avg)}<div class="sum four">${t('open',o.length,'Open')}${t('late',late,'Overdue')}${t('pack',pk,'Packing')}${t('ready',rd,'Ready')}</div></div>`;
};
