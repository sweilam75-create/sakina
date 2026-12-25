(() => {
 'use strict';
 const $=id=>document.getElementById(id),tab=$('tab-correction');
 const status=$('correctionStatus'), reciter=$('passageReciter'), learner=$('correctionAudio'), preview=$('correctionPlayback');
 const recordButton=$('correctionStart'),finishButton=$('correctionStop'),repeatButton=$('correctionRedo'),deleteButton=$('correctionDelete'),identifyButton=$('correctReading');
 const manual=$('passageManual'),surah=$('correctionSurah'),from=$('passageFrom'),to=$('passageTo'),all=$('passageAll'),manualPlay=$('passageManualPlay');
 const result=$('passageResult'), label=$('passageLabel'), words=$('passageText'), play=$('passagePlay'), stop=$('passageStop'), change=$('passageChange'), audioStatus=$('passageAudioStatus');
 const allowed=isSecureContext&&/\/recitation-pilot\/(?:pilot(?:-v3)?|recitation)\.html$/.test(location.pathname);
 const supported=allowed&&!!navigator.mediaDevices?.getUserMedia&&typeof MediaRecorder==='function';
 const capMs=120000, capBytes=18*1024*1024, asNumber=n=>n.toLocaleString('ar-SA');
 const cdn='https://cdn.mp3quran.net/verse/data';
 const sourceDirs=Object.freeze({husary:'Husary_128kbps',minshawi:'Minshawy_Murattal_128kbps'});
 const cacheKey='sakina-tilawa-pilot-audio-v1';
 const packageKey='sakina-tilawa-pilot-model-v1';
 const files={"vendor/tilawa/v3/models/tilawa-v3-lite-c16-l256-int8/1/model.onnx":[24869045,"532f6195f75e4801ce4f99797de891debc5dc6bde27d9cfc4d9a8ab87409533a"],"vendor/tilawa/v3/models/tilawa-v3-lite-c16-l256-int8/1/manifest.json":[12500,"4d1d829d57b9488701d7fe700f5e3ef7aa026df7c5053a7da1e67e62e5d840d1"],"vendor/tilawa/v3/reference/ref-v3.json":[8517268,"9e9cdfa8e6cf394306b0980d9a0db33040aa187fbb1ad2c797271eaf555ed077"],"vendor/tilawa/v3/runtime/ort/1.30.0/ort-wasm-simd-threaded.jsep.mjs":[46851,"709853412fd1ffc34247af1e73569227b5b79629c5ca3f59cc39cf7e500e4947"],"vendor/tilawa/v3/runtime/ort/1.30.0/ort-wasm-simd-threaded.jsep.wasm":[28312028,"3ad23231b5bd6d9dda55a7f84606315e0bf35b6750c28ee993c987c54cacab0f"],"vendor/tilawa/v3/models/tilawa-v3-full-c16-l256-int8/1/model.onnx":[68114094,"411d8e8b2767953c456bb0fe1daa937b7de8631f8e88e8fbed647c3b09c4f6b0"],"vendor/tilawa/v3/models/tilawa-v3-full-c16-l256-int8/1/manifest.json":[15016,"f32d22f578146620486ce3a76525c77f5f268a5f77eb1eb315fde76a6cdbfd3d"]};
 const prepare=$('preparePilot'),cancelPilot=$('cancelPilot'),manualPilot=$('manualPilot'),pilotState=$('pilotState');
 let prepared=false, downloadJob, controllerReady=false;
 const modelURL=p=>new URL(p,location.href).href;
 const isOwnWorker=()=>navigator.serviceWorker?.controller?.scriptURL===new URL('pilot-sw.js?v=3',location.href).href;
 async function checkPrepared(){if(!controllerReady)return false; const c=await caches.open(packageKey); return (await Promise.all(Object.keys(files).map(p=>c.match(modelURL(p))))).every(Boolean);}
 function setupText(){if(!controllerReady)return;prepare.disabled=prepared||!navigator.onLine||!!downloadJob;cancelPilot.hidden=!downloadJob;if(!downloadJob)pilotState.textContent=prepared?'حزمة التعرّف جاهزة على هذا الجهاز.':navigator.onLine?'لا يبدأ تنزيل الحزمة إلا بضغطة منك.':'تنزيل الحزمة يحتاج إلى الإنترنت.';buttons();}
 async function prepareModel(){if(prepared||!controllerReady||downloadJob||!navigator.onLine)return;const job=new AbortController();downloadJob=job;setupText();let message='';try{const c=await caches.open(packageKey), todo=[];for(const [p,asset] of Object.entries(files))if(!await c.match(modelURL(p)))todo.push([p,...asset]); const remaining=todo.reduce((n,x)=>n+x[1],0), total=Object.values(files).reduce((n,x)=>n+x[0],0);let got=total-remaining;const space=await navigator.storage?.estimate?.().catch(()=>null);if(space?.quota&&space.quota-space.usage<remaining*1.15)throw new DOMException('Quota','QuotaExceededError');for(const [p,size,sha] of todo){pilotState.textContent=`جارٍ تنزيل الحزمة: ${asNumber(Math.floor(100*got/total))}٪. اترك الصفحة مفتوحة.`;const url=modelURL(p), r=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:job.signal});if(!r.ok)throw Error('asset');const bytes=await r.arrayBuffer();if(bytes.byteLength!==size)throw Error('size');const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==sha)throw Error('digest');job.signal.throwIfAborted();await c.put(url,new Response(bytes,{headers:{'Content-Type':p.endsWith('.wasm')?'application/wasm':p.endsWith('.mjs')?'text/javascript':p.endsWith('.json')?'application/json':'application/octet-stream'}}));got+=size;}prepared=await checkPrepared();if(!prepared)throw Error('incomplete');}catch(e){message=job.signal.aborted?'أُوقف التنزيل. يمكنك استئنافه دون تنزيل الملفات المكتملة مرة أخرى.':e?.name==='QuotaExceededError'?'لم تتّسع مساحة الحفظ لحزمة التعرّف. جرّب نافذة Chrome عادية بدل التصفح الخاص، أو اختر الآيات يدويًا الآن. الملفات المكتملة محفوظة.':'لم يكتمل التنزيل. تحقق من الاتصال وحاول مجددًا؛ الملفات المكتملة محفوظة.';}finally{downloadJob=null;setupText();if(message)pilotState.textContent=message;if(prepared&&supported&&chapters&&!clip&&!take)say('جاهز للتسجيل. اقرأ آية كاملة أو آيات متتالية.');}}
 async function activatePilot(){if(!isOwnWorker()||controllerReady)return;controllerReady=true;try{prepared=await checkPrepared();}catch{controllerReady=false;pilotState.textContent='مساحة الحفظ غير متاحة. يمكنك اختيار الآيات يدويًا.';return;}setupText();if(prepared&&supported&&chapters)say('جاهز للتسجيل.');}
 prepare.onclick=()=>void prepareModel();cancelPilot.onclick=()=>downloadJob?.abort();manualPilot.onclick=()=>manualOpen(null);
 if(allowed&&navigator.serviceWorker){navigator.serviceWorker.addEventListener('controllerchange',()=>void activatePilot());navigator.serviceWorker.register('pilot-sw.js?v=3').then(registration=>{void activatePilot();if(location.pathname.endsWith('/recitation.html')&&navigator.onLine)void registration.update().catch(()=>{});}).catch(()=>{pilotState.textContent='تعذّر تجهيز الحفظ دون إنترنت. افتح الرابط مباشرة في Chrome أو Safari.';});}else pilotState.textContent='افتح الرابط مباشرة في Chrome أو Safari لتجربة التعرّف.';
 window.addEventListener('online',setupText);window.addEventListener('offline',setupText);
 const say=s=>{status.textContent=s;}, sayAudio=s=>{audioStatus.textContent=s;};
 let chapters, sizes, loading, clip, url, pending, take, matchJob, playing, selected;
 function open(){return tab.classList.contains('active')&&!document.hidden;}
 function buttons(){
  const ready=Boolean(chapters)&&supported&&prepared, mic=Boolean(take||pending), thinking=!!matchJob;
  recordButton.disabled=!ready||!!clip||mic||thinking;finishButton.disabled=!take||take.stopping;
  repeatButton.disabled=!ready||!clip||mic||thinking;deleteButton.disabled=!clip||mic;
  identifyButton.disabled=!ready||!clip||mic||thinking;
  reciter.disabled=mic||thinking||!!playing;manualPilot.disabled=!chapters||mic||thinking;
  play.disabled=mic||thinking||!!playing||!selected;stop.disabled=!playing;
  change.disabled=mic||thinking;manualPlay.disabled=mic||thinking||!!playing||!sizes;
 }
 function stopModel(message=''){
  const job=playing;playing=null;
  if(job){job.cancel.abort();if(job.node){job.node.onended=null;try{job.node.stop();}catch{}job.node.disconnect();}void job.context.close().catch(()=>{});}
  sayAudio(message);buttons();
 }
 function clearMic(){const ar=take;take=null;pending=null;if(ar){clearTimeout(ar.timer);ar.parts.length=0;if(ar.rec.state!=='inactive')try{ar.rec.stop();}catch{} ar.stream.getTracks().forEach(x=>x.stop());}}
 function dropClip(){clip=null;learner.pause();learner.removeAttribute('src');learner.load();if(url)URL.revokeObjectURL(url);url=null;preview.hidden=true;}
 function clearMatch(){if(matchJob){matchJob.abort();matchJob=null;}stopModel();selected=null;result.hidden=true;manual.hidden=true;}
 function purge(message=''){clearMic();dropClip();clearMatch();buttons();if(message)say(message);}
 async function initialize(){
  if(!allowed){say('افتح رابط التجربة مباشرة في Chrome أو Safari.');return;}
  if(chapters||loading)return;
  loading=(async()=>{
   try{
    const [q,catalog]=await Promise.all(['../data/quran.json','range-sizes.json'].map(async p=>{const r=await fetch(p,{credentials:'omit',redirect:'error'});if(!r.ok)throw Error();return r.json();}));
    if(!Array.isArray(q)||q.length!==114||!q.every((s,i)=>s.n===i+1&&typeof s.name==='string'&&Array.isArray(s.ayahs)&&s.ayahs.length&&s.ayahs.every(a=>typeof a==='string')))throw Error();
    for(const id of Object.keys(sourceDirs))for(const s of q){const indexed=catalog[id]?.[pad(s.n)];if(!indexed||s.ayahs.some((_,i)=>!Number.isSafeInteger(indexed[pad(i+1)])))throw Error();}
    chapters=q;sizes=catalog;surah.replaceChildren(...q.map(s=>new Option(`${asNumber(s.n)}. ${s.name}`,s.n)));chooseFrom();say(supported?(prepared?'جاهز للتسجيل. الحد الأقصى دقيقتان.':'جهّز الحزمة لتتمكن من التسجيل والتعرّف.'):'لم يتوفر الميكروفون في هذا المتصفح. يمكنك اختيار الآيات يدويًا.');
   }catch{say('لم تُفتح ملفات تصويب التلاوة. أعد فتح الرابط وأنت متصل.');}
   finally{loading=null;buttons();}
  })();
  return loading;
 }
 function pad(n){return String(n).padStart(3,'0');}
 function chooseFrom(start=1,end=start){const s=chapters[Number(surah.value)-1];from.replaceChildren(...s.ayahs.map((_,i)=>new Option(asNumber(i+1),i+1)));from.value=start;chooseTo(end);}
 function chooseTo(end=Number(from.value)){const s=chapters[Number(surah.value)-1], start=Number(from.value);to.replaceChildren(...s.ayahs.slice(start-1).map((_,i)=>new Option(asNumber(i+start),i+start)));to.value=Math.min(s.ayahs.length,Math.max(start,end));}
 function manualOpen(value=selected){
  if(!chapters)return;stopModel();manual.hidden=false;
  if(value){surah.value=value.surah;chooseFrom(value.from,value.to);}
 }
 function finish(message){
  const current=take;if(!current||current.stopping)return;
  current.stopping=true;current.message=message;clearTimeout(current.timer);buttons();
  try{if(current.rec.state!=='inactive')current.rec.stop();}catch{purge('تعذّر إيقاف التسجيل. أعد المحاولة.');}
  finally{current.stream.getTracks().forEach(x=>x.stop());}
 }
 async function record(){
  if(!supported||!prepared||!chapters||!open()||take||pending||matchJob)return;
  purge();const marker={};pending=marker;buttons();say('بانتظار إذن الميكروفون…');let stream;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
   if(pending!==marker||!open()){stream.getTracks().forEach(x=>x.stop());return;}
   const recorder=new MediaRecorder(stream), current={rec:recorder,stream,parts:[],bytes:0};take=current;pending=null;
   recorder.ondataavailable=e=>{if(take!==current||!e.data.size)return;current.bytes+=e.data.size;if(current.bytes>capBytes){purge('التسجيل كبير جدًا. أعد المحاولة بمقطع أقصر.');return;}current.parts.push(e.data);};
   recorder.onerror=()=>{if(take===current)purge('تعذّر التسجيل. تحقق من الميكروفون ثم أعد المحاولة.');};
   recorder.onstop=()=>{
    stream.getTracks().forEach(x=>x.stop());if(take!==current)return;clearTimeout(current.timer);take=null;
    const type=recorder.mimeType||current.parts[0]?.type||'';
    if(current.bytes&&type.startsWith('audio/')){clip=new Blob(current.parts,{type});url=URL.createObjectURL(clip);learner.src=url;preview.hidden=false;say(current.message||'انتهى التسجيل. اضغط «تصويب التلاوة».');}
    else say('لم يُلتقط تسجيل يمكن الاستماع إليه. أعد المحاولة.');
    current.parts.length=0;buttons();
   };
   stream.getAudioTracks().forEach(x=>x.addEventListener('ended',()=>{if(take===current&&!current.stopping)finish('انقطع الميكروفون. يمكنك تجربة ما سُجّل.');},{once:true}));
   recorder.start(250);current.timer=setTimeout(()=>finish('توقّف التسجيل بعد دقيقتين. اضغط «تصويب التلاوة».') ,capMs);buttons();say('الميكروفون يعمل. عند الانتهاء، اضغط «إيقاف التسجيل».');
  }catch(e){stream?.getTracks().forEach(x=>x.stop());if(pending===marker||(stream&&take?.stream===stream))purge(e?.name==='NotAllowedError'?'لم يُسمح بالميكروفون. تحقق من إذن المتصفح.':'تعذّر تشغيل الميكروفون.');}
 }
 function rangeOK(p){return p&&Number.isInteger(p.surah)&&Number.isInteger(p.from)&&Number.isInteger(p.to)&&p.from>=1&&p.to>=p.from&&chapters?.[p.surah-1]?.ayahs.length>=p.to;}
 function show(p, automatic){
  if(!rangeOK(p))return false;
  selected=Object.freeze({...p});const c=chapters[p.surah-1];
  const ayat=p.from===p.to?`الآية ${asNumber(p.from)}`:`الآيات ${asNumber(p.from)} إلى ${asNumber(p.to)}`;
  label.textContent=`${c.name} · ${ayat}`;
  words.textContent=c.ayahs.slice(p.from-1,p.to).map((v,i)=>`${v} ﴿${asNumber(p.from+i)}﴾`).join('  ');
  result.hidden=false;manual.hidden=true;say(automatic?'تعرّف سكينة على هذا الموضع في تسجيلك.':'هذا هو الموضع الذي حدّدته للاستماع.');buttons();
  requestAnimationFrame(()=>result.scrollIntoView({block:'nearest'}));return true;
 }
 function newContext(){try{const context=new AudioContext();return {context,ready:context.resume().then(()=>true,()=>false)};}catch{return null;}}
 async function identify(){
  if(!clip||!prepared||!open()||take||pending||matchJob)return;
  clearMatch();learner.pause();
  const preload=newContext(), current=clip, job=new AbortController();matchJob=job;buttons();say('جارٍ التعرّف على الموضع على جهازك…');
  let raw,decoded,pcm,p;const deadline=setTimeout(()=>job.abort(),75000);
  try{
   const [engine,bytes]=await Promise.all([(location.pathname.endsWith('/recitation.html')?import('./range-engine.js?v=4'):import('./range-engine.js?v=3')),current.arrayBuffer()]);raw=bytes;job.signal.throwIfAborted();
   if(!preload)throw Error();
   // Decode at the model's rate directly; avoid round-tripping through the speaker's rate.
   const decoder=new OfflineAudioContext(1,1,16000);decoded=await decoder.decodeAudioData(raw);job.signal.throwIfAborted();
   if(decoded.duration>.84&&decoded.duration<=120.5){
    if(decoded.numberOfChannels===1)pcm=decoded.getChannelData(0);
    else {const ctx=new OfflineAudioContext(1,decoded.length,16000), node=ctx.createBufferSource();node.buffer=decoded;node.connect(ctx.destination);node.start();pcm=(await ctx.startRendering()).getChannelData(0);node.disconnect();}
    p=await engine.identifyPassage(pcm,job.signal);
   }
  }catch{}finally{
   clearTimeout(deadline);pcm?.fill(0);try{if(raw?.byteLength)new Uint8Array(raw).fill(0);if(decoded)for(let k=0;k<decoded.numberOfChannels;k++)decoded.getChannelData(k).fill(0);}catch{}
  }
  if(matchJob!==job||!open()){preload?.context.close().catch(()=>{});return;}
  matchJob=null;dropClip();
  if(show(p,true)){void playRange(preload);}
  else{preload?.context.close().catch(()=>{});say('لم أتمكّن من تحديد الموضع بثقة. حدّده أدناه، أو أعد التسجيل بآية كاملة أو بآيات متتالية.');manualOpen(null);buttons();}
 }
 async function readVerse(job,p,id,ayah){
  const s=pad(p.surah),a=pad(ayah), size=sizes[id]?.[s]?.[a];
  if(!Number.isInteger(size)||size<200||size>11000000)throw Error();
  const url=`${cdn}/${sourceDirs[id]}/${s}${a}.mp3`;
  const cache=await caches.open(cacheKey).catch(()=>null);job.cancel.signal.throwIfAborted();
  async function validate(r){if(!r?.ok||!r.headers.get('content-type')?.includes('audio/mpeg'))return null;const bytes=await r.arrayBuffer();return bytes.byteLength===size?bytes:null;}
  let bytes=await validate(await cache?.match(url).catch(()=>null));job.cancel.signal.throwIfAborted();
  if(!bytes){
   const r=await fetch(url,{method:'GET',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:job.cancel.signal});
   bytes=await validate(r);if(!bytes)throw Error();
   job.cancel.signal.throwIfAborted();const decoded=await job.context.decodeAudioData(bytes.slice(0));
   if(cache&&playing===job){await cache.put(url,new Response(bytes,{headers:{'Content-Type':'audio/mpeg'}})).catch(()=>{});const ks=await cache.keys().catch(()=>[]);for(let i=0;i<ks.length-70;i++)void cache.delete(ks[i]);}
   return decoded;
  }
  return job.context.decodeAudioData(bytes);
 }
 async function playRange(prepared=null){
  const p=selected,id=reciter.value;
  if(!rangeOK(p)||!Object.hasOwn(sourceDirs,id)||!open()||playing||take||pending||matchJob){prepared?.context.close().catch(()=>{});return;}
  learner.pause();const audio=prepared||newContext();if(!audio){sayAudio('تعذّر بدء الصوت. اضغط زر الاستماع مرة أخرى.');return;}
  const job={...audio,cancel:new AbortController(),node:null};playing=job;buttons();
  const load=(n)=>readVerse(job,p,id,n).then(buffer=>({buffer}),()=>({failed:true}));
  try{
   if(!await job.ready||playing!==job)return;
   let fetchResult=load(p.from);
   for(let a=p.from;a<=p.to;a++){
    if(playing!==job)return;
    sayAudio(`جارٍ تجهيز الآية ${asNumber(a)}…`);
    const {buffer,failed}=await fetchResult;
    if(playing!==job)return;
    if(failed||!buffer||buffer.duration<.15)throw Error();
    if(a<p.to)fetchResult=load(a+1);
    await new Promise(resolve=>{
     const node=job.context.createBufferSource();job.node=node;node.buffer=buffer;node.connect(job.context.destination);
     const onAbort=()=>resolve();job.cancel.signal.addEventListener('abort',onAbort,{once:true});
     node.onended=()=>{job.cancel.signal.removeEventListener('abort',onAbort);node.disconnect();job.node=null;resolve();};
     node.start();sayAudio(`تلاوة الشيخ · الآية ${asNumber(a)}`);
    });
   }
   if(playing===job)stopModel('انتهت تلاوة المقطع المحدد.');
  }catch{if(playing===job)stopModel('تعذّر تحميل إحدى الآيات. لن نتجاوزها. تحقّق من الإنترنت ثم أعد الاستماع.');}
  finally{if(playing===job)stopModel('لم يبدأ الصوت. اضغط زر الاستماع مرة أخرى.');}
 }
 recordButton.onclick=repeatButton.onclick=record;finishButton.onclick=()=>finish('');deleteButton.onclick=()=>purge('حُذف التسجيل.');identifyButton.onclick=identify;
 surah.onchange=()=>chooseFrom();from.onchange=()=>chooseTo();all.onclick=()=>chooseFrom(1,chapters[Number(surah.value)-1].ayahs.length);
 manualPlay.onclick=()=>{if(show({surah:Number(surah.value),from:Number(from.value),to:Number(to.value)},false))void playRange();};
 play.onclick=()=>void playRange();stop.onclick=()=>stopModel('أُوقف تشغيل التلاوة.');change.onclick=()=>manualOpen();reciter.onchange=()=>{if(selected)sayAudio('اخترت قارئًا آخر. اضغط للاستماع.');};
 new MutationObserver(()=>{if(open())void initialize();else purge();}).observe(tab,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)purge();});window.addEventListener('pagehide',()=>purge());
 buttons();if(open())void initialize();
})();
