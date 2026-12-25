import {AUDIO_KEY} from './personal.mjs';
import {verseId} from './core.mjs';
const dirs={husary:'Husary_128kbps',minshawi:'Minshawy_Murattal_128kbps'};
const names={husary:'محمود خليل الحصري',minshawi:'محمد صديق المنشاوي'};
const pad=n=>String(n).padStart(3,'0');
const urlFor=(voice,row)=>`https://cdn.mp3quran.net/verse/data/${dirs[voice]}/${pad(row.s)}${pad(row.a)}.mp3`;
const oldAudio='sakina-tilawa-pilot-audio-v1';
let catalog;
const loadCatalog=()=>catalog||=(fetch('../recitation-pilot/range-sizes.json',{credentials:'omit'}).then(r=>{if(!r.ok)throw Error('catalog');return r.json();}).catch(e=>{catalog=null;throw e;}));
async function verseBytes(voice,row,{signal,save=false,progress}={}){
 const sizes=await loadCatalog(),length=sizes[voice]?.[pad(row.s)]?.[pad(row.a)],url=urlFor(voice,row);
 if(!Number.isSafeInteger(length)||length<200||length>11000000)throw Error('ref');
 async function checked(res){if(!res?.ok||!res.headers.get('content-type')?.includes('audio/mpeg'))return null;const a=await res.arrayBuffer();return a.byteLength===length?a:null;}
 const local=await caches.open(AUDIO_KEY).catch(()=>null),prior=await caches.keys().then(keys=>keys.includes(oldAudio)?caches.open(oldAudio):null).catch(()=>null);
 const ours=await checked(await local?.match(url));if(ours)return ours;
 const old=await checked(await prior?.match(url));
 if(save){if(!local)throw Error('cache');const existing=(await local.keys()).length;if(existing>=200)throw Error('limit');const q=await navigator.storage?.estimate?.().catch(()=>null);if(q?.quota&&q.quota-q.usage<length*1.2)throw Error('quota');}
 const bytes=old||await checked(await fetch(url,{method:'GET',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal}));if(!bytes)throw Error('network');
 if(save){signal?.throwIfAborted();await local.put(url,new Response(bytes,{headers:{'Content-Type':'audio/mpeg'}}));progress?.();}
 return bytes;
}
export function advanceRecitation(state){
 const {from,to,ayah,mode,count,pass}=state;
 if(mode==='verse'&&pass<count)return {...state,pass:pass+1};
 if(ayah<to)return {...state,ayah:ayah+1,pass:mode==='verse'?1:pass};
 if(mode==='range'&&pass<count)return {...state,ayah:from,pass:pass+1};
 return null;
}
export function renderAudio(api){
 const {screen,params,ix,read,write,el,btn,link,paragraph,action,card,grid,select,field,ar,reader,controls,rowBy,panel}=api;
 const state=read(), defaults=rowBy(params), c=controls(defaults), reciter=select(Object.entries(names),state?.audio.last?.reciter||'husary'),end=select([],defaults.a);
 const mode=select([['once','بدون تكرار'],['verse','كل آية على حدة'],['range','المقطع كاملًا']],'once'),times=select([[2,'مرتان'],[3,'ثلاث مرات'],[5,'خمس مرات']],2);times.disabled=true;
 const player=el('audio',{controls:'',preload:'none','aria-label':'تلاوة الآية'}),say=paragraph('','tag');say.setAttribute('role','status');
 const storageSay=paragraph('','quiet');storageSay.setAttribute('role','status');
 const confirm=btn('ابدأ تشغيل الصوت',()=>{const token=playToken;void player.play().then(()=>{if(token===playToken&&active)confirm.hidden=true;}).catch(()=>{if(token===playToken)tell('تعذّر بدء التشغيل في هذا المتصفح.');});},true);confirm.hidden=true;
 const info=paragraph('اختر سورة ونطاقًا للبدء.','quiet');let current=null,playToken=0,job,downloadJob,obj='',active=true,lastSync=0;
 const tell=s=>{if(active)say.textContent=s;};
 const get=()=>{const r=c.get();return {reciter:reciter.value,from:r.id,to:verseId(r.s,+end.value||r.a)};};
 const conf=(cfg,ayah=cfg.from)=>({...cfg,ayah,mode:mode.value,count:mode.value==='once'?1:+times.value,pass:1,completed:false});
 function fill(n){const row=c.get(),max=Math.min(row.a+29,ix.surahs.get(row.s).ayahs.length);end.replaceChildren(...Array.from({length:max-row.a+1},(_,i)=>el('option',{value:row.a+i},ar(row.a+i))));end.value=String(Math.max(row.a,Math.min(max,+n||row.a)));}
 const mushaf=link('الموضع في المصحف',reader(c.get()));
 function useSelection(cfg){const first=ix.byId.get(cfg.from),last=ix.byId.get(cfg.to);c.s.value=String(first.s);c.s.dispatchEvent(new Event('change'));c.a.value=String(first.a);reciter.value=cfg.reciter;fill(last.a);mushaf.href=reader(first);}
 const chapterName=row=>ix.surahs.get(row.s).name.replace(/[\u06d6-\u06ed]/gu,'');
 const ref=row=>`${chapterName(row)} · الآية ${ar(row.a)}`;
 function describe(cfg){const first=ix.byId.get(cfg.from),last=ix.byId.get(cfg.to);return `${names[cfg.reciter]} · ${chapterName(first)} · ${first.a===last.a?'الآية '+ar(first.a):'من الآية '+ar(first.a)+' إلى '+ar(last.a)}`;}
 const clock=t=>`${ar(Math.floor(t/60))}:${ar(Math.floor(t%60)).padStart(2,ar(0))}`;
 function lastText(t){const row=ix.byId.get(t.ayah);return [`${names[t.reciter]} · ${ref(row)} · `,t.completed?'اكتمل المقطع':el('bdi',{dir:'ltr'},clock(t.seconds))];}
 const resumeText=paragraph('لا يوجد موضع استماع محفوظ بعد.','quiet');
 const resumeBtn=btn('استأنف في الموضع السابق',()=>resume(false),true),restartBtn=btn('أعد المقطع من بدايته',()=>resume(true));
 function renderLast(last){resumeText.replaceChildren(...(last?lastText(last):['لا يوجد موضع استماع محفوظ بعد.']));resumeBtn.hidden=!last||last.completed;restartBtn.hidden=!last;}
 function resume(restart){const x=read()?.audio.last;if(!x)return;const clip={reciter:x.reciter,from:x.from,to:x.to};useSelection(clip);const fresh=restart||x.completed;void play(conf(clip,fresh?x.from:x.ayah),fresh?0:x.seconds);}
 function detach(){if(obj)URL.revokeObjectURL(obj);obj='';}
 function writePosition(){if(!active||!current||!current.ready||!Number.isFinite(player.currentTime))return;const {reciter,from,to,ayah,completed}=current,seconds=completed?0:Math.min(1800,Math.max(0,player.currentTime));const t={reciter,from,to,ayah,seconds,...(completed?{completed:true}:{})};const result=write(d=>{d.audio.last=t;});if(result)renderLast(result.audio.last);}
 function stop(){writePosition();confirm.hidden=true;current=null;playToken++;job?.abort();job=null;player.pause();player.removeAttribute('src');player.load();detach();}
 async function play(next,seconds=0){
  stop();const token=playToken,ctrl=new AbortController();job=ctrl;const row=ix.byId.get(next.ayah);
  tell('جارٍ تجهيز الآية…');
  try{const bytes=await verseBytes(next.reciter,row,{signal:ctrl.signal});if(!active||token!==playToken)return;
   current={...next,ready:false};obj=URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}));lastSync=0;
   player.addEventListener('loadedmetadata',()=>{if(token!==playToken||!current)return;const duration=player.duration;if(seconds>0&&Number.isFinite(duration))player.currentTime=seconds<duration?Math.min(seconds,Math.max(0,duration-.15)):0;current.ready=true;},{once:true,signal:ctrl.signal});
   player.src=obj;info.textContent=describe(next);tell(`${ref(row)}${next.mode!=='once'?` · التكرار ${ar(next.pass)} من ${ar(next.count)}`:''}`);
   try{await player.play();}catch{if(token===playToken&&active){confirm.hidden=false;tell(`${names[next.reciter]} · ${ref(row)} · اضغط بدء التشغيل لصلاحيات المتصفح.`);}}
  }catch(e){if(!ctrl.signal.aborted)tell(navigator.onLine?'تعذّر تحميل تسجيل هذه الآية. جرّب ثانية أو غيّر القارئ.':'هذه الآية غير محفوظة للاستماع دون إنترنت.');}
 }
 player.addEventListener('playing',()=>{if(current?.ready)writePosition();});
 player.addEventListener('timeupdate',()=>{if(current?.ready&&Date.now()-lastSync>7000&&player.currentTime>0){lastSync=Date.now();writePosition();}});
 player.addEventListener('seeked',()=>{if(current&&!current.completed)writePosition();});
 player.addEventListener('pause',()=>{if(!player.ended)writePosition();});
 player.addEventListener('ended',()=>{if(!current?.ready)return;const next=advanceRecitation(current);if(next)void play(next);else{current.completed=true;writePosition();tell('انتهت تلاوة المقطع.');}});
 player.addEventListener('error',()=>{if(current)tell('تعذّر تشغيل التسجيل في هذا المتصفح.');});
 function changed(){fill();mushaf.href=reader(c.get());}
 c.s.addEventListener('change',changed);c.a.addEventListener('change',changed);mode.addEventListener('change',()=>{times.disabled=mode.value==='once';});fill(params.get('to'));
 function skip(delta){const cfg=current??get(),v=current?.ayah??cfg.from,n=v+delta;if(n>=cfg.from&&n<=cfg.to)void play(conf({reciter:cfg.reciter,from:cfg.from,to:cfg.to},n));}
 const faves=el('div');function favorites(){const d=read();faves.replaceChildren(el('h2',{},'مقاطع مفضلة على الجهاز'));
  if(!d?.audio.favorites.length)faves.append(paragraph('لا توجد مقاطع مفضلة.','quiet'));
  for(const favorite of d?.audio.favorites||[]){const title=describe(favorite);faves.append(el('div',{class:'line'},paragraph(title),action(btn('شغّل المفضلة',()=>{useSelection(favorite);void play(conf(favorite));}),btn('اختر المقطع',()=>{useSelection(favorite);tell('تم اختيار المقطع. يمكنك تشغيله أو تنزيله.');}),btn('أزل من المفضلة',()=>{if(write(x=>{x.audio.favorites=x.audio.favorites.filter(t=>t.reciter!==favorite.reciter||t.from!==favorite.from||t.to!==favorite.to);},'أُزيلت من المفضلة.'))favorites();}))));}
 }
 function addFavorite(){const v=get(),d=read();if(!d)return;if(d.audio.favorites.some(x=>x.from===v.from&&x.to===v.to&&x.reciter===v.reciter)){tell('هذا المقطع موجود بالفعل في المفضلة.');return;}if(d.audio.favorites.length>=350){tell('امتلأت المفضلة. أزل مقطعًا قبل إضافة آخر.');return;}if(write(x=>{if(x.audio.favorites.length<350&&!x.audio.favorites.some(t=>t.from===v.from&&t.to===v.to&&t.reciter===v.reciter))x.audio.favorites.push(v);},'أُضيف المقطع إلى المفضلة.'))favorites();}
 const save=btn('نزّل المقطع للاستماع دون إنترنت',async()=>{if(downloadJob)return;const cfg=get(),ctrl=new AbortController();downloadJob=ctrl;save.disabled=true;cancel.hidden=false;let done=0;
  try{for(let n=cfg.from;n<=cfg.to;n++){ctrl.signal.throwIfAborted();storageSay.textContent=`جارٍ حفظ الآية ${ar(ix.byId.get(n).a)}…`;await verseBytes(cfg.reciter,ix.byId.get(n),{signal:ctrl.signal,save:true});done++;}if(active)storageSay.textContent=`حُفظت ${ar(done)} آية للاستماع دون إنترنت.`;}catch(e){const label=e.message==='limit'?'امتلأت مساحة الحفظ المخصصة لهذه الميزة.':e.message==='quota'||e.name==='QuotaExceededError'?'المساحة المتاحة لا تكفي.':ctrl.signal.aborted?'أوقفت التنزيل.':'تعذّر إكمال التنزيل.';if(active)storageSay.textContent=`${label} الملفات المكتملة بقيت محفوظة.`;}finally{downloadJob=null;save.disabled=false;cancel.hidden=true;} });
 const cancel=btn('أوقف التنزيل',()=>downloadJob?.abort());cancel.hidden=true;
 screen.append(panel(paragraph('التسجيلات الأصلية برواية حفص من المكتبة الصوتية للقرآن الكريم. يمكنك تنزيل نطاق لا يتجاوز ٣٠ آية. الاستئناف هنا خاص بمشغل الآيات ولا يغيّر مشغل السور الحالي.')),
 card(c.node,grid(field('إلى الآية',end),field('القارئ',reciter),field('نوع التكرار',mode),field('مرات التكرار',times)),action(btn('شغّل المقطع',()=>void play(conf(get())),true),btn('الآية السابقة',()=>skip(-1)),btn('الآية التالية',()=>skip(1)),btn('أضف إلى المفضلة',addFavorite)),info,player,confirm,say,action(save,cancel,mushaf),storageSay),
 card(el('h2',{},'استئناف الاستماع'),resumeText,action(resumeBtn,restartBtn)),card(faves));favorites();renderLast(state?.audio.last);
 const exit=()=>{if(!active)return;stop();active=false;downloadJob?.abort();};
 const hide=e=>{if(e.persisted){writePosition();player.pause();}else exit();};
 const vis=()=>{if(document.visibilityState==='hidden')writePosition();};
 window.addEventListener('pagehide',hide);document.addEventListener('visibilitychange',vis);
 return ()=>{window.removeEventListener('pagehide',hide);document.removeEventListener('visibilitychange',vis);exit();};
}
