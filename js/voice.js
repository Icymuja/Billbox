/* Voice measurement entry for bulk orders (testing feature).
   Flow per person: name -> confirm -> garment -> confirm -> measurements -> read back -> confirm -> next person / finish.
   Needs the phone's speech recognition + text-to-speech (Capacitor plugins) and the microphone permission. */
const VO={on:0,log:[],cnt:0,last:null,msg:''};
VO.P=n=>window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins[n];
VO.can=()=>!!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform()&&VO.P('SpeechRecognition')&&VO.P('TextToSpeech'));
/* ---- understanding speech (pure functions) ---- */
const VW={zero:0,oh:0,o:0,one:1,won:1,two:2,to:2,too:2,three:3,tree:3,four:4,for:4,fore:4,five:5,six:6,seven:7,eight:8,ate:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
const VT={twenty:20,thirty:30,forty:40,fourty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
VO.nums=(s,cm)=>{
 const t=String(s||'').toLowerCase().replace(/[,;:!?]/g,' ').replace(/(\d)\s*\.\s*(\d)/g,'$1.$2').replace(/(\d)\.(\s|$)/g,'$1 ').split(/\s+/).filter(x=>x&&x!=='and'&&x!=='a'&&x!=='the');
 const out=[],mx=cm?3:2;let bad=false;
 /* read one integer from words/digits starting at i: returns [value,nextIndex] or null */
 const rd=i=>{
  const w=t[i];if(w===undefined)return null;
  if(/^\d+$/.test(w))return [w,i+1,true];
  if(VT[w]!==undefined){let v=VT[w],j=i+1;if(VW[t[j]]!==undefined&&VW[t[j]]>=1&&VW[t[j]]<=9){v+=VW[t[j]];j++}return [String(v),j,false]}
  if(VW[w]!==undefined){return [String(VW[w]),i+1,false]}
  return null;
 };
 for(let i=0;i<t.length;){
  const w=t[i];
  if(/^\d+\.\d+$/.test(w)){out.push(w);i++;continue}
  if(w==='half'||w==='quarter'){if(out.length&&!/\./.test(out[out.length-1])){out[out.length-1]+=(w==='half'?'.5':'.25')}i++;continue}
  const r=rd(i);
  if(!r){i++;continue}
  let v=r[0],j=r[1];
  if(t[j]==='point'||t[j]==='dot'){
   j++;let f='';const q1=rd(j);
   if(q1){f=q1[0];j=q1[1];
    if(f.length===1&&(f==='2'||f==='7')){const q2=rd(j);if(q2&&q2[0]==='5'){f+='5';j=q2[1]}}}   /* .25 / .75 said as two digits */
   v=v+'.'+f.slice(0,2);
  }else if(t[j]==='half'){v+='.5';j++}
  else if(t[j]==='quarter'){v+='.25';j++}
  out.push(v);i=j;
 }
 const vals=out.map(x=>{const p=x.split('.');if(p[0].length>mx||(p[1]||'').length>2||!p[0].length){bad=true}return x});
 return{vals,bad};
};
const VYES=/\b(yes|yeah|yep|correct|right|ok|okay|confirm|confirmed|sure|haan|sari)\b/,VNO=/\b(no|nope|wrong|incorrect|again|repeat|illa|cancel)\b/,VFIN=/\b(finish|finished|done|stop|complete|completed|end|exit)\b/;
VO.yes=s=>VYES.test(String(s||'').toLowerCase());
VO.no=s=>VNO.test(String(s||'').toLowerCase());
VO.fin=s=>VFIN.test(String(s||'').toLowerCase());
const vn=s=>String(s||'').toLowerCase().replace(/[^a-z]/g,'');
const lev=(a,b)=>{const d=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}}return d[b.length]};
const VALIAS={trouser:'pant',trousers:'pant',pants:'pant',shirts:'shirt',coat:'blazer',jacket:'blazer'};
/* best garment for what was heard (alts = recogniser alternatives) */
VO.match=(alts,gl)=>{
 let best=null,bd=9;
 (alts||[]).forEach(a=>String(a||'').toLowerCase().split(/\s+/).forEach(w=>{
  const x=VALIAS[vn(w)]||vn(w);if(!x)return;
  gl.forEach(g=>{const n=vn(g.name),n2=n.replace(/\(.*$/,'');
   const d=n===x||n2===x?0:(n.includes(x)||x.includes(n2))&&x.length>=3?1:lev(x,n2)<=2&&x.length>=3?2+lev(x,n2):9;
   if(d<bd){bd=d;best=g}});
 }));
 return bd<9?best:null;
};
VO.title=s=>String(s||'').trim().replace(/\s+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
/* "change chest to 24" -> {f:'Chest',v:'24'} */
VO.change=(s,fields,cm)=>{
 const m=String(s||'').toLowerCase().match(/(?:change|correct|set|edit|make)\s+(.+?)\s+(?:to|as|is)\s+(.+)/);if(!m)return null;
 const k=vn(m[1]),f=fields.find(x=>vn(x)===k)||fields.find(x=>vn(x).startsWith(k)||k.startsWith(vn(x)));
 const n=VO.nums(m[2],cm);if(!f||n.bad||n.vals.length!==1)return null;
 return{f,v:n.vals[0]};
};
/* ---- talking and listening ---- */
VO.show=t=>{VO.log.push(t);VO.log=VO.log.slice(-7);VO.ui()};
VO.say=async t=>{
 if(!VO.on)return;VO.show('\uD83D\uDD0A '+t);
 try{await VO.P('TextToSpeech').speak({text:t,lang:'en-IN',rate:0.95,pitch:1,volume:1,category:'ambient'})}catch(e){}
 await new Promise(r=>setTimeout(r,VO.gap!=null?VO.gap:200));
};
VO.hear=async()=>{
 if(!VO.on)return [];
 VO.msg='Listening\u2026';VO.ui();
 const SR=VO.P('SpeechRecognition');
 try{
  const r=await Promise.race([SR.start({language:'en-IN',maxResults:3,prompt:'',partialResults:false,popup:false}),new Promise((_,j)=>setTimeout(()=>j(new Error('timeout')),12000))]);
  VO.msg='';const m=((r&&r.matches)||[]).map(String).filter(Boolean);if(m.length)VO.show('\uD83D\uDDE3 '+m[0]);VO.ui();return m;
 }catch(e){try{await SR.stop()}catch(x){}VO.msg='';VO.ui();return []}
};
VO.ask=async q=>{for(let i=0;i<3&&VO.on;i++){await VO.say(q);const m=await VO.hear();if(m.length)return m}return []};
VO.yn=async t=>{for(let i=0;i<2&&VO.on;i++){await VO.say(t+'. Correct?');const m=await VO.hear(),w=m.join(' ');if(VO.yes(w))return true;if(VO.no(w))return false}return false};
/* ---- one person ---- */
VO.name=async()=>{
 for(let i=0;i<4&&VO.on;i++){
  const m=await VO.ask('Name?');
  if(!m.length||VO.fin(m[0]))return null;
  const n=VO.title(m[0]);
  if(await VO.yn(n))return n;
 }
 return null;
};
VO.garment=async()=>{
 const gl=gList();
 for(let i=0;i<4&&VO.on;i++){
  const m=await VO.ask('Garment?');
  if(!m.length)return null;
  if(VO.last&&/\b(same|again)\b/.test(m[0].toLowerCase()))return VO.last;
  const g=VO.match(m,gl);
  if(!g){await VO.say('I did not find that garment');continue}
  if(await VO.yn(g.name))return g;
 }
 return null;
};
VO.measure=async g=>{
 const fl=g.fields.map(f=>f.l),cm=g.unit==='cm',vals={};
 let first=true;
 for(let i=0;i<6&&VO.on;i++){
  await VO.say(first?'Measurements':'Say all measurements again');first=false;
  const m=await VO.hear(),txt=m[0]||'';
  if(!txt)continue;
  const n=VO.nums(txt,cm);
  if(n.bad||!n.vals.length){await VO.say('I could not get the numbers. Say them slowly');continue}
  if(n.vals.length>fl.length){await VO.say('I heard '+n.vals.length+' numbers but there are only '+fl.length+' fields');continue}
  Object.keys(vals).forEach(k=>delete vals[k]);
  n.vals.forEach((v,j)=>vals[fl[j]]=v);
  /* required fields still empty: ask for just those */
  for(let r=0;r<3&&VO.on;r++){
   const miss=g.fields.filter(f=>f.req&&!vals[f.l]).map(f=>f.l);
   if(!miss.length)break;
   await VO.say('Missing '+miss.join(', ')+'. Say those');
   const a=await VO.hear(),q=VO.nums(a[0]||'',cm);
   if(!q.bad)q.vals.slice(0,miss.length).forEach((v,j)=>vals[miss[j]]=v);
  }
  if(g.fields.some(f=>f.req&&!vals[f.l])){await VO.say('Still missing some required measurements');continue}
  for(let r=0;r<4&&VO.on;r++){
   await VO.say(Object.keys(vals).map(k=>k+' '+vals[k]).join(', ')+'. Correct?');
   const a=await VO.hear(),w=a.join(' ');
   const ch=VO.change(a[0]||'',fl,cm);
   if(ch){vals[ch.f]=ch.v;continue}
   if(VO.yes(w))return Object.assign({},vals);
   if(VO.no(w))break;
  }
 }
 return null;
};
VO.save=(name,g,m)=>{
 LM={i:-1,L:newLine({n:name,gid:g.id,i:g.name,u:g.unit}),custom:false};
 lineAuto();LM.L.m=m;
 const L=lineCommit();LM=null;
 if(L){drawItems();VO.cnt++;VO.last=g;VO.show('\u2705 Saved '+name+' - '+g.name)}
 return L;
};
VO.run=async()=>{
 try{
  while(VO.on){
   const name=await VO.name();if(!name)break;
   const g=await VO.garment();if(!g){await VO.say('Skipped');continue}
   const m=await VO.measure(g);if(!m){await VO.say('Skipped');continue}
   if(!VO.save(name,g,m)){await VO.say('Could not save, a required measurement is missing');continue}
   await VO.say('Saved. Next person, or say finish');
  }
  if(VO.on)await VO.say('Voice entry finished. '+VO.cnt+' saved');
 }catch(e){VO.show('Error: '+String((e&&e.message)||e).slice(0,80))}
 VO.on=0;VO.msg='';VO.ui();
};
VO.ui=()=>{
 const s=$('#vo_s'),l=$('#vo_l');if(!s||!l)return;
 s.textContent=VO.on?(VO.msg||'Speaking\u2026'):'Stopped';
 l.innerHTML=VO.log.map(x=>`<div>${esc(x)}</div>`).join('');
 const c=$('#vo_c');if(c)c.textContent=VO.cnt+' saved';
};
VO.perm=async()=>{
 const SR=VO.P('SpeechRecognition');
 try{
  const av=await SR.available();if(av&&av.available===false){toast('Speech recognition is not available on this phone',1);return false}
  const p=await SR.requestPermissions();
  if(p&&p.speechRecognition&&p.speechRecognition!=='granted'){toast('Allow the microphone permission to use voice entry',1);return false}
 }catch(e){toast('Voice setup failed: '+String((e&&e.message)||e).slice(0,70),1);return false}
 return true;
};
/* ================= LIVE MODE: no questions, no spoken replies; words appear on screen while you talk ================= */
const VSTRICT=new Set(['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty','thirty','forty','fourty','fifty','sixty','seventy','eighty','ninety','point','half']);
VO.fresh=()=>({name:'',g:VO.last||null,vals:{},fi:0,warn:''});
VO.flds=g=>g?g.fields.map(f=>f.l):[];
VO.content=(S,w,gl)=>{
 S.warn='';
 if(/\b(undo|go back|delete last)\b/.test(w)){const k=VO.flds(S.g)[S.fi-1];if(k){delete S.vals[k];S.fi--}return}
 const ch=S.g&&VO.change(w,VO.flds(S.g),S.g.unit==='cm');
 if(ch){S.vals[ch.f]=ch.v;return}
 let toks=w.replace(/^\s*name\s+/,' ').trim().split(/\s+/).filter(Boolean);
 const isNum=t=>/^\d/.test(t)||VSTRICT.has(t);
 let gi=-1,gg=null;
 toks.forEach((t,i)=>{if(gi<0&&!isNum(t)&&vn(t).length>=3){const g=VO.match([t],gl);if(g){gi=i;gg=g}}});
 let ni=toks.findIndex(isNum);
 const cut=[gi,ni].filter(x=>x>=0);
 const nameEnd=cut.length?Math.min(...cut):toks.length;
 if(!S.name&&nameEnd>0)S.name=VO.title(toks.slice(0,nameEnd).join(' '));
 if(gg){if(!S.g||S.g.id!==gg.id){S.g=gg;S.vals={};S.fi=0}}
 const numStart=ni>=0?ni:toks.length;
 if(numStart<toks.length){
  if(!S.g){S.warn='Say the garment first';return}
  const fl=VO.flds(S.g),r=VO.nums(toks.slice(numStart).join(' '),S.g.unit==='cm');
  r.vals.forEach(v=>{const p=v.split('.');if(p[0].length>(S.g.unit==='cm'?3:2)||(p[1]||'').length>2||!p[0]){S.warn='Say numbers slowly';return}if(S.fi<fl.length){S.vals[fl[S.fi]]=v;S.fi++}});
 }
};
/* returns the actions (next / finish) found in the sentence; stopAtAct = preview only up to the first one */
VO.apply=(S,text,stopAtAct)=>{
 const gl=gList(),acts=[];
 const parts=String(text||'').toLowerCase().split(/\b(next person|next one|next|finish|finished|done)\b/);
 for(const p of parts){
  const w=p.trim();if(!w)continue;
  if(/^(next person|next one|next)$/.test(w)){acts.push('next');if(stopAtAct)break;continue}
  if(/^(finish|finished|done)$/.test(w)){acts.push('finish');if(stopAtAct)break;continue}
  VO.content(S,w,gl);
 }
 return acts;
};
VO.ready=S=>!!(S.name&&S.g&&!S.g.fields.some(f=>f.req&&!S.vals[f.l]));
VO.liveSave=()=>{
 const S=VO.L;
 if(!S.name){S.warn='Say the name first';return false}
 if(!S.g){S.warn='Say the garment';return false}
 const miss=S.g.fields.filter(f=>f.req&&!S.vals[f.l]).map(f=>f.l);
 if(miss.length){S.warn='Missing: '+miss.join(', ');return false}
 if(!VO.save(S.name,S.g,Object.assign({},S.vals))){S.warn='Could not save';return false}
 VO.L=VO.fresh();return true;
};
VO.commit=text=>{
 const acts=VO.apply(VO.L,text,false);
 for(const a of acts){
  if(a==='next'){VO.liveSave()}
  else if(a==='finish'){if(VO.L.name||Object.keys(VO.L.vals).length)VO.liveSave();VO.on=0;try{VO.P('SpeechRecognition').stop()}catch(e){}}
 }
 VO.draw(VO.L);
};
VO.draw=S=>{
 const n=$('#vl_n');if(!n)return;
 if(document.activeElement!==n)n.value=S.name;
 const gl=gList();
 $('#vl_g').innerHTML=gl.map(g=>`<button class="chip${S.g&&S.g.id===g.id?' on':''}" data-act="voGar" data-id="${g.id}">${esc(g.name)}</button>`).join('');
 const fl=S.g?S.g.fields:[];
 $('#vl_f').innerHTML=fl.map((f,i)=>`<label class="${i===S.fi?'vnext':''}">${esc(f.l)}${f.req?' *':''}<input data-vf="${esc(f.l)}" inputmode="decimal" value="${esc(S.vals[f.l]||'')}" placeholder="${i===S.fi?'\u2026':''}"></label>`).join('')||'<p class="mut">Say the garment</p>';
 $('#vl_w').textContent=S.warn||'';
 const s=$('#vo_s');if(s)s.textContent=VO.on?'\uD83C\uDFA4 Listening\u2026':'Stopped';
 const c=$('#vo_c');if(c)c.textContent=VO.cnt+' saved';
};
VO.partial=t=>{
 VO.cur=t;
 const S=JSON.parse(JSON.stringify(VO.L));S.g=VO.L.g;   /* preview on a copy */
 VO.apply(S,t,true);VO.draw(S);
 const x=$('#vl_t');if(x)x.textContent=t;
 clearTimeout(VO.idle);
 VO.idle=setTimeout(()=>{try{VO.P('SpeechRecognition').stop()}catch(e){}},VO.quiet||1000);   /* short pause = sentence finished, do not wait for the phone's slow timeout */
};
VO.stopped=()=>{clearTimeout(VO.idle);if(VO.wake){const w=VO.wake;VO.wake=null;w()}};
VO.loop=async()=>{
 const SR=VO.P('SpeechRecognition');let errs=0;
 const h1=await SR.addListener('partialResults',e=>{const m=e&&e.matches&&e.matches[0];if(m!==undefined)VO.partial(String(m))});
 const h2=await SR.addListener('listeningState',e=>{if(e&&e.status==='stopped')VO.stopped()});
 try{
  while(VO.on){
   VO.cur='';
   try{await SR.start({language:'en-IN',maxResults:1,partialResults:true,popup:false});errs=0}
   catch(e){if(++errs>=4){toast('Microphone problem: '+String((e&&e.message)||e).slice(0,60),1);break}await new Promise(r=>setTimeout(r,300));continue}
   await Promise.race([new Promise(r=>{VO.wake=r}),new Promise(r=>setTimeout(r,20000))]);
   VO.wake=null;clearTimeout(VO.idle);
   if(VO.cur){const t=VO.cur;VO.cur='';VO.commit(t);const x=$('#vl_t');if(x)x.textContent=''}
   await new Promise(r=>setTimeout(r,VO.gap!=null?VO.gap:60));
  }
 }catch(e){}
 try{h1.remove();h2.remove()}catch(e){}
 VO.on=0;VO.draw(VO.L);
};
A.voStart=async()=>{
 if(!ed||ed.type!=='UO')return;
 if(!VO.can())return toast('Voice entry works in the installed app only',1);
 if(!db.garments.length)return toast('Add garment types first',1);
 if(!await VO.perm())return;
 VO.on=1;VO.cnt=0;VO.last=null;VO.L=VO.fresh();
 modal(`<h3>\uD83C\uDFA4 Voice entry <small>(testing)</small></h3>
 <p class="mut">Just talk: <b>name, garment, then the numbers</b> - for example "Mujahid shirt 22 22.5 32 40". Say <b>next</b> for the next person, <b>finish</b> when done. Tap any box to type a correction.</p>
 <div class="card"><div class="row" style="margin:0"><b id="vo_s">Starting\u2026</b><small id="vo_c">0 saved</small></div><div id="vl_t" style="font-size:18px;min-height:26px;margin-top:6px"></div><div id="vl_w" style="color:var(--er);font-weight:600"></div></div>
 <label>Name<input id="vl_n" autocomplete="off"></label>
 <div class="chips" id="vl_g" style="margin:8px 0"></div><div class="g mg3" id="vl_f"></div>
 <div class="bar" style="margin-top:10px"><button class="b pri" data-act="voNext">Save &amp; next person</button><button class="b del" data-act="voStop">Finish</button></div>
 <div class="bar"><button class="b sm" data-act="voMic">\u23EF Pause / resume mic</button><button class="b sm" data-act="voGuidedGo">Guided mode (asks questions)</button></div>`);
 VO.draw(VO.L);VO.loop();
};
document.addEventListener('input',e=>{
 const t=e.target;if(!t||!VO.L||!VO.on&&!$('#vl_n'))return;
 if(t.id==='vl_n'){VO.L.name=t.value}
 else if(t.dataset&&t.dataset.vf!==undefined){const v=mkClean(t.value,VO.L.g&&VO.L.g.unit==='cm'?3:2);if(v!==t.value)t.value=v;if(v)VO.L.vals[t.dataset.vf]=v;else delete VO.L.vals[t.dataset.vf];VO.L.fi=VO.flds(VO.L.g).findIndex(k=>!VO.L.vals[k]);if(VO.L.fi<0)VO.L.fi=VO.flds(VO.L.g).length}
});
A.voGar=id=>{const g=db.garments.find(x=>x.id===id);if(g&&VO.L){VO.L.g=g;VO.L.vals={};VO.L.fi=0;VO.draw(VO.L)}};
A.voNext=()=>{if(VO.liveSave())toast('Saved');VO.draw(VO.L)};
A.voMic=()=>{
 if(VO.on){VO.on=0;try{VO.P('SpeechRecognition').stop()}catch(e){}VO.draw(VO.L)}
 else{VO.on=1;VO.draw(VO.L);VO.loop()}
};
A.voGuidedGo=async()=>{VO.on=0;try{await VO.P('SpeechRecognition').stop()}catch(e){}closeM();setTimeout(()=>A.voGuided(),150)};
A.voGuided=async()=>{
 if(!ed||ed.type!=='UO')return;
 if(!VO.can())return toast('Voice entry works in the installed app only',1);
 if(!await VO.perm())return;
 if(!db.garments.length)return toast('Add garment types first',1);
 VO.on=1;VO.cnt=0;VO.log=[];VO.last=null;
 modal(`<h3>\uD83C\uDFA4 Voice entry <small>(testing)</small></h3><p class="mut">Say the name, then the garment, then the measurements in order. Say <b>finish</b> when done.</p>
 <div class="card"><div class="row" style="margin:0"><b id="vo_s">Starting\u2026</b><small id="vo_c">0 saved</small></div><div id="vo_l" class="mut" style="margin-top:8px;font-size:15px"></div></div>
 <div class="bar"><button class="b del" data-act="voStop">Stop</button></div>`);
 VO.ui();VO.run();
};
A.voStop=async()=>{
 VO.on=0;clearTimeout(VO.idle);if(VO.L&&(VO.L.name&&VO.ready(VO.L)))VO.liveSave();
 try{await VO.P('SpeechRecognition').stop()}catch(e){}
 try{await VO.P('TextToSpeech').stop()}catch(e){}
 closeM();if(ed)try{drawItems()}catch(e){}
};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&VO.on)A.voStop()});
