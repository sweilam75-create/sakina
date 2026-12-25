import {names,verseBytes} from './verse-audio-source.mjs';
const play=$('#printAudio'),bar=$('#printAudioBar'),button=$('#printAudioPause'),voice=$('#printAudioVoice');
const valid=n=>Number.isInteger(n)&&!!QURAN[Math.floor(n/1000)-1]?.ayahs[n%1000-1];
const title=n=>`سورة ${QURAN[Math.floor(n/1000)-1].name} · الآية ${AR(n%1000)}`;
let selected=0,token=0,request,url='';
function text(s){$('#printAudioStatus').textContent=s;}
function reset(){++token;request?.abort();request=null;play.pause();play.removeAttribute('src');play.load();if(url)URL.revokeObjectURL(url);url='';}
function stop(){reset();selected=0;delete bar.dataset.ayah;bar.classList.add('hidden');window.printHighlightVerse?.(0);}
function neighbor(n,step){
 if(!valid(n))return 0;
 const s=Math.floor(n/1000),a=n%1000;
 if(step===1)return valid(n+1)?n+1:s<114?(s+1)*1000+1:0;
 return a>1?n-1:s>1?(s-1)*1000+QURAN[s-2].ayahs.length:0;
}
async function resume(turn){
 try{await play.play();}catch(e){if(turn!==token||e.name==='AbortError')return;button.disabled=false;button.textContent='تشغيل';text(e.name==='NotAllowedError'?'اضغط تشغيل للسماح بالصوت.':'تعذّر تشغيل التسجيل.');}
}
async function start(n,{reveal=false}={}){
 if(!valid(n))return;
 reset();const turn=token,job=new AbortController();request=job;
 $('#audio').pause();
 selected=n;bar.dataset.ayah=String(n);bar.classList.remove('hidden');$('#printAudioRef').textContent=title(n);
 $('#printAudioPrev').disabled=!neighbor(n,-1);$('#printAudioNext').disabled=!neighbor(n,1);
 button.textContent='تشغيل';button.disabled=true;text('جارٍ تجهيز تسجيل الآية…');
 const s=Math.floor(n/1000),a=n%1000,v=voice.value;
 try{
  const page=window.findPrintedPage(n);
  if(page!==window.currentPrintedPage()){const opened=await window.openPrintPlaybackPage(page);if(turn!==token)return;if(!opened)throw Error('page');}
  if(!window.printHighlightVerse(n,false,reveal))throw Error('page');
  const bytes=await verseBytes(v,{s,a},{signal:job.signal});
  if(turn!==token)return;
  url=URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}));play.src=url;button.disabled=false;
  await resume(turn);
 }catch(e){if(turn===token){text(e.message==='page'?'تعذّر فتح صفحة الآية.':navigator.onLine?'تعذّر تحميل تسجيل هذه الآية.':'هذا التسجيل غير محفوظ للاستماع دون إنترنت.');button.disabled=false;button.textContent='حاول مجددًا';}}
}
window.printVersePlay=start;
window.printVerseAudioStop=()=>{if(selected)stop();};
function skip(step){const n=neighbor(selected,step);if(!n)return;void start(n,{reveal:true});}
$('#printAudioPrev').onclick=()=>skip(-1);$('#printAudioNext').onclick=()=>skip(1);$('#printAudioClose').onclick=()=>{stop();window.printStudyReset();$('#printSheet').focus({preventScroll:true});};
button.onclick=()=>{if(!selected)return;if(!url){void start(selected,{reveal:true});return;}if(play.paused)void resume(token);else play.pause();};
voice.onchange=()=>{if(selected)void start(selected);};
play.addEventListener('playing',()=>{if(!selected||!url||play.paused)return;window.printHighlightVerse(selected,true);button.textContent='إيقاف مؤقت';text(`${names[voice.value]} · جارٍ الاستماع`);});
play.addEventListener('pause',()=>{if(selected&&url&&play.paused&&!play.ended){window.printHighlightVerse(selected);button.textContent='تشغيل';text('التلاوة متوقفة مؤقتًا.');}});
play.addEventListener('ended',()=>{if(selected&&url&&play.ended){window.printHighlightVerse(selected);button.textContent='أعد التلاوة';text('انتهت تلاوة الآية.');}});
window.addEventListener('pagehide',()=>{if(selected)stop();});
