/* سكينة — Quran & Adhkar PWA */
const $=s=>document.querySelector(s);
const AUDIO_CACHE='tilawa-audio-v1';
let QURAN=[],RECITERS=[],ADHKAR={};
let state={tab:'tab-mushaf',surah:null,reciter:null,
  fontSize:+(localStorage.getItem('fontSize')||30),
  current:{reciter:null,surah:null}};

const AR=n=>n.toLocaleString('ar-EG');
const normT=t=>t.replace(/[\u0640\u064B-\u065F\u0670\u06D6-\u06ED]/g,'').replace(/[\u0671\u0625\u0623\u0622]/g,'\u0627').replace(/\u0629/g,'\u0647').replace(/\u0649/g,'\u064A');
const pad3=n=>String(n).padStart(3,'0');

function isInAppBrowser(){
  return /WhatsApp|FBAN|FBAV|Instagram|Line\/|Twitter/i.test(navigator.userAgent);
}
function showOfflineReady(){
  $('#offlineBadge').classList.remove('hidden');
  const card=$('#offlineCard');
  card.classList.remove('hidden');card.classList.add('ready');
  $('#offlineCardText').textContent='نسخة دون إنترنت جاهزة على هذا الجهاز ✓';
  $('#offlineCardBtn').classList.add('hidden');
}
function showOfflineProgress(done,total){
  const card=$('#offlineCard');
  card.classList.remove('hidden','ready');
  $('#offlineCardText').textContent=`جارٍ تجهيز نسخة دون إنترنت… ${AR(Math.round(done/total*100))}٪`;
}
function showOfflineIncomplete(missing){
  const card=$('#offlineCard');
  card.classList.remove('hidden','ready');
  $('#offlineCardText').textContent='لم تكتمل نسخة دون إنترنت بعد — تحقق من الاتصال ثم:';
  $('#offlineCardBtn').classList.remove('hidden');
}
function setupOfflineUX(){
  if(isInAppBrowser() && !localStorage.getItem('wbDismissed')){
    $('#webViewBanner').classList.remove('hidden');
  }
  $('#wbClose').onclick=()=>{localStorage.setItem('wbDismissed','1');$('#webViewBanner').classList.add('hidden');};
  if(!('serviceWorker' in navigator)){
    $('#swMissingBanner').classList.remove('hidden');
    return;
  }
  $('#offlineCardBtn').onclick=()=>{
    showOfflineProgress(0,1);
    navigator.serviceWorker.controller&&navigator.serviceWorker.controller.postMessage({type:'ENSURE_CACHE'});
  };
  // ask the browser not to evict our offline copy under storage pressure
  try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist();}catch(e){}
  // ask the SW to verify/repair the offline copy on every load
  navigator.serviceWorker.ready.then(reg=>{
    (reg.active||reg.waiting||reg.installing)&& (reg.active||reg.waiting||reg.installing).postMessage({type:'ENSURE_CACHE'});
  });
}
function toast(msg,ms=2600){const t=$('#toast');t.textContent=msg;t.classList.remove('hidden');clearTimeout(t._x);t._x=setTimeout(()=>t.classList.add('hidden'),ms);}

async function boot(){
  [QURAN,RECITERS,ADHKAR]=await Promise.all([
    fetch('data/quran.json').then(r=>r.json()),
    fetch('data/reciters.json').then(r=>r.json()),
    fetch('data/adhkar.json').then(r=>r.json()),
  ]);
  renderSurahList(QURAN,$('#surahList'),openSurah);
  renderContinue();
  renderReciters();
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('sw.js').catch(()=>{});
    navigator.serviceWorker.addEventListener('message',e=>{
      const d=e.data||{};
      if(d.type==='SW_READY')showOfflineReady();
      else if(d.type==='CACHE_PROGRESS')showOfflineProgress(d.done,d.total);
      else if(d.type==='CACHE_INCOMPLETE')showOfflineIncomplete(d.missing);
    });
  }
  setupOfflineUX();
  window.addEventListener('offline',()=>toast('أنت الآن دون اتصال — سكينة يعمل'));
  window.addEventListener('online',()=>toast('عاد الاتصال'));
  const last=localStorage.getItem('lastSurah');
  bindUI();
}

/* ---------- navigation ---------- */
function bindUI(){
  document.querySelectorAll('.nav-btn').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('.nav-btn').forEach(x=>x.classList.toggle('active',x===b));
    document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.id===b.dataset.tab));
  });
  $('#surahSearch').oninput=e=>{
    const q=normT(e.target.value.trim());
    renderSurahList(QURAN.filter(s=>!q||s.plain.includes(q)),$('#surahList'),openSurah);
  };
  $('#audioSurahSearch').oninput=e=>{
    const q=normT(e.target.value.trim());
    renderAudioSurahs(QURAN.filter(s=>!q||s.plain.includes(q)));
  };
  $('#backToList').onclick=()=>{$('#readView').classList.add('hidden');$('#surahListView').classList.remove('hidden');};
  $('#backToReciters').onclick=()=>{$('#reciterSurahView').classList.add('hidden');$('#reciterView').classList.remove('hidden');};
  $('#backToAdhkar').onclick=()=>{$('#adhkarListView').classList.add('hidden');$('#adhkarHome').classList.remove('hidden');};
  $('#fontUp').onclick=()=>setFont(state.fontSize+2);
  $('#fontDown').onclick=()=>setFont(Math.max(20,state.fontSize-2));
  $('#prevSurah').onclick=()=>state.surah>1&&openSurah(state.surah-1);
  $('#nextSurah').onclick=()=>state.surah<114&&openSurah(state.surah+1);
  $('#playPause').onclick=togglePlay;
  $('#seek').oninput=e=>{const a=$('#audio');if(a.duration)a.currentTime=e.target.value/1000*a.duration;};
  document.querySelectorAll('.adhkar-card').forEach(c=>c.onclick=()=>openAdhkar(c.dataset.cat));
  renderAdhkarProgress();
  $('#resetAdhkar').onclick=resetAdhkar;
  const a=$('#audio');
  a.ontimeupdate=()=>{if(a.duration)$('#seek').value=a.currentTime/a.duration*1000;};
  a.onended=()=>{$('#playPause').textContent='▶';};
  a.onerror=()=>{if(!a.getAttribute('src'))return;audioFail(a.src.startsWith('blob:'));};
}
function setFont(px){state.fontSize=px;localStorage.setItem('fontSize',px);$('#ayahText').style.fontSize=px+'px';}

/* ---------- mushaf ---------- */
function renderSurahList(list,el,cb){
  el.innerHTML='';
  list.forEach(s=>{
    const b=document.createElement('button');b.className='surah-item';
    b.innerHTML=`<span class="surah-num">${AR(s.n)}</span><span class="surah-name">${s.name}</span><span class="surah-meta">${AR(s.ayahs.length)} آية</span>`;
    b.onclick=()=>cb(s.n);el.appendChild(b);
  });
}
function openSurah(n){
  state.surah=n;localStorage.setItem('lastSurah',n);
  const s=QURAN[n-1];
  $('#surahListView').classList.add('hidden');$('#readView').classList.remove('hidden');
  $('#readSurahName').textContent=`سورة ${s.name}`;
  renderContinue();
  $('#basmala').style.display=(n===9||n===1)?'none':'block';
  const t=$('#ayahText');
  t.style.fontSize=state.fontSize+'px';
  t.innerHTML=s.ayahs.map((a,i)=>`${a} <span class="ayah-num">﴿${AR(i+1)}﴾</span>`).join(' ');
  $('#prevSurah').style.visibility=n>1?'visible':'hidden';
  $('#nextSurah').style.visibility=n<114?'visible':'hidden';
  window.scrollTo(0,0);
}

/* ---------- audio ---------- */
function dlKey(rid,s){return rid+'-'+s;}
function dlMap(){try{return JSON.parse(localStorage.getItem('downloads')||'{}');}catch(e){return{};}}
function saveDl(rid,s){const m=dlMap();m[dlKey(rid,s)]=1;localStorage.setItem('downloads',JSON.stringify(m));}
function delDl(rid,s){const m=dlMap();delete m[dlKey(rid,s)];localStorage.setItem('downloads',JSON.stringify(m));}

function renderReciters(){
  const el=$('#reciterList');el.innerHTML='';
  RECITERS.forEach(r=>{
    const b=document.createElement('button');b.className='reciter-card';
    b.innerHTML=`${r.name}<span class="rmeta">${r.country} · ${r.style}</span>`;
    b.onclick=()=>{state.reciter=r;$('#reciterView').classList.add('hidden');$('#reciterSurahView').classList.remove('hidden');$('#reciterName').textContent=r.name;renderAudioSurahs(QURAN);};
    el.appendChild(b);
  });
}
function audioUrl(r,s){return r.server+pad3(s)+'.mp3';}

function renderAudioSurahs(list){
  const el=$('#audioSurahList');el.innerHTML='';
  const m=dlMap(),r=state.reciter;
  list.forEach(s=>{
    const row=document.createElement('div');row.className='surah-item audio-row';
    const done=m[dlKey(r.id,s.n)];
    row.innerHTML=`<span class="surah-num">${AR(s.n)}</span>
      <span class="surah-name">${s.name}</span>
      <span class="dl-progress" id="prog-${s.n}"></span>
      <button class="icon-btn play" title="تشغيل">▶</button>
      <button class="icon-btn dl ${done?'dl-done':''}" title="${done?'محفوظة — اضغط للحذف':'تنزيل'}">${done?'✓':'⬇'}</button>`;
    row.querySelector('.play').onclick=()=>playSurah(r,s.n);
    row.querySelector('.dl').onclick=ev=>done?removeSurah(r,s.n,ev.target):downloadSurah(r,s.n,row);
    el.appendChild(row);
  });
}

async function playSurah(r,n){
  const a=$('#audio');
  state.current={reciter:r,surah:n};
  const url=audioUrl(r,n);
  const cached=await caches.open(AUDIO_CACHE).then(c=>c.match(url));
  if(!cached&&!navigator.onLine){
    a.pause();a.removeAttribute('src');a.load();
    $('#playerBar').classList.remove('hidden');
    $('#playerTitle').textContent=`سورة ${QURAN[n-1].name} — ${r.name}`;
    $('#playPause').textContent='▶';
    toast('هذه السورة غير محمّلة على جوالك. حمّلها مسبقًا بزر التحميل لتسمعها دون إنترنت',6000);
    return;
  }
  a.src=cached?URL.createObjectURL(await cached.blob()):url;
  $('#playerBar').classList.remove('hidden');
  $('#playerTitle').textContent=`سورة ${QURAN[n-1].name} — ${r.name}`;
  a.play().then(()=>$('#playPause').textContent='⏸').catch(e=>{if(e&&e.name==='NotAllowedError')return;audioFail(a.src.startsWith('blob:'));});
}
function audioFail(isLocal){
  if(isLocal)toast('تعذر تشغيل الملف المحمّل. احذف التحميل ثم حمّل السورة من جديد',5000);
  else if(!navigator.onLine)toast('هذه السورة غير محمّلة على جوالك. حمّلها مسبقًا بزر التحميل لتسمعها دون إنترنت',6000);
  else toast('تعذر الوصول إلى التلاوة. تحقق من قوة الإنترنت وحاول مجددًا',4500);
}
function togglePlay(){const a=$('#audio');if(a.paused){a.play();$('#playPause').textContent='⏸';}else{a.pause();$('#playPause').textContent='▶';}}

async function downloadSurah(r,n,row){
  const prog=row.querySelector(`#prog-${n}`),btn=row.querySelector('.dl');
  const url=audioUrl(r,n);
  try{
    btn.disabled=true;prog.textContent='…';
    const resp=await fetch(url);
    if(!resp.ok)throw 0;
    const total=+resp.headers.get('content-length')||0;
    const reader=resp.body.getReader();const chunks=[];let got=0;
    while(true){
      const{done,value}=await reader.read();if(done)break;
      chunks.push(value);got+=value.length;
      if(total)prog.textContent=Math.round(got/total*100)+'٪';
    }
    const blob=new Blob(chunks,{type:'audio/mpeg'});
    const cache=await caches.open(AUDIO_CACHE);
    await cache.put(url,new Response(blob,{headers:{'Content-Type':'audio/mpeg'}}));
    saveDl(r.id,n);
    btn.classList.add('dl-done');btn.textContent='✓';btn.title='محفوظة — اضغط للحذف';
    btn.disabled=false;prog.textContent='';
    btn.onclick=ev=>removeSurah(r,n,btn);
    toast(`نُزّلت سورة ${QURAN[n-1].name} وتعمل الآن دون إنترنت`);
  }catch(e){
    btn.disabled=false;prog.textContent='';toast(navigator.onLine?'فشل التنزيل. تحقق من قوة الإنترنت وحاول مجددًا':'لا يوجد اتصال بالإنترنت الآن. التنزيل يحتاج إنترنت، جرّب عند توفره',5000);
  }
}
async function removeSurah(r,n,btn){
  const url=audioUrl(r,n);
  const cache=await caches.open(AUDIO_CACHE);await cache.delete(url);
  delDl(r.id,n);
  btn.classList.remove('dl-done');btn.textContent='⬇';btn.title='تنزيل';
  btn.onclick=ev=>downloadSurah(r,n,btn.closest('.surah-item'));
  toast('حُذفت النسخة المحفوظة');
}

/* ---------- adhkar ---------- */
const CATS={morning:'أذكار الصباح',evening:'أذكار المساء',sleep:'أذكار قبل النوم'};
let adhkarCat=null;
function adhkarState(cat){try{return JSON.parse(localStorage.getItem('adhkar-'+cat)||'[]');}catch(e){return[];}}
function openAdhkar(cat){
  renderAdhkarProgress();
  adhkarCat=cat;
  $('#adhkarHome').classList.add('hidden');$('#adhkarListView').classList.remove('hidden');
  $('#adhkarTitle').textContent=CATS[cat];
  renderAdhkar();
  window.scrollTo(0,0);
}
function renderAdhkar(){
  const list=ADHKAR[adhkarCat],st=adhkarState(adhkarCat);
  const el=$('#adhkarList');el.innerHTML='';
  list.forEach((d,i)=>{
    const left=st[i]||0;
    const card=document.createElement('div');card.className='dhikr-card';
    card.innerHTML=`<div class="dhikr-text">${d.text}</div>
      ${d.note?`<div class="dhikr-note">${d.note}</div>`:''}
      <button class="dhikr-counter ${left>=d.count?'done':''}">${left>=d.count?'تمّت ✓':`التكرار: ${AR(left)} / ${AR(d.count)}`}</button>`;
    const btn=card.querySelector('.dhikr-counter');
    btn.onclick=()=>{
      const s=adhkarState(adhkarCat);s[i]=(s[i]||0)+1;
      localStorage.setItem('adhkar-'+adhkarCat,JSON.stringify(s));
      if(s[i]>=d.count){btn.classList.add('done');btn.textContent='تمّت ✓';}
      else btn.textContent=`التكرار: ${AR(s[i])} / ${AR(d.count)}`;
      if(navigator.vibrate)navigator.vibrate(15);
      renderAdhkarProgress();
    };
    el.appendChild(card);
  });
}
function resetAdhkar(){
  if(!adhkarCat)return;
  localStorage.removeItem('adhkar-'+adhkarCat);
  renderAdhkar();renderAdhkarProgress();toast('أُعيد العدّ');
}

function renderContinue(){
  const n=+(localStorage.getItem('lastSurah')||0);
  const w=$('#continueWrap');
  if(!n){w.innerHTML='';return;}
  const s=QURAN[n-1];
  w.innerHTML=`<button class="continue-card" id="continueBtn">
    <span class="cc-label">متابعة القراءة</span>
    <span class="cc-surah">سورة ${s.name} ‹</span>
  </button>`;
  $('#continueBtn').onclick=()=>openSurah(n);
}
function renderAdhkarProgress(){
  document.querySelectorAll('.ac-progress').forEach(el=>{
    const cat=el.dataset.prog,list=ADHKAR[cat]||[],st=adhkarState(cat);
    const done=list.filter((d,i)=>(st[i]||0)>=d.count).length;
    el.textContent=done?`أنجزت ${AR(done)} من ${AR(list.length)}`:`${AR(list.length)} ذكرًا`;
  });
}

boot();
