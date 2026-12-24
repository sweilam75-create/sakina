/* سكينة — Quran & Adhkar PWA */
const $=s=>document.querySelector(s);
const AUDIO_CACHE='tilawa-audio-v1';
let QURAN=[],RECITERS=[],ADHKAR={};
let state={tab:'tab-mushaf',reciter:null,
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
  $('#offlineCardText').textContent='التطبيق جاهز. تابع تجهيز صفحات المصحف من إعدادات التنزيل.';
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
  [QURAN,RECITERS,ADHKAR,PAGES]=await Promise.all([
    fetch('data/quran.json').then(r=>r.json()),
    fetch('data/reciters.json').then(r=>r.json()),
    fetch('data/adhkar.json').then(r=>r.json()),
    fetch('data/pages.json').then(r=>r.json()),
  ]);
  const paper=lsJ('sakinaReadingAppearance',{})?.paper;
  document.body.dataset.readerPaper=['cream','sage','white'].includes(paper)?paper:'cream';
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
  window.addEventListener('online',()=>{toast('عاد الاتصال');initMushaf();});
  bindUI();
  await initMushaf();
}

async function initMushaf(){
  if(PRINT_STARTS.length)return;
  try{await window.initPrintedIndex();}
  catch(e){toast('تعذّر فتح فهرس المصحف. تحقّق من الاتصال ثم أعد المحاولة.',6000);return;}
  renderSurahList(QURAN,$('#surahList'),openSurah);
  renderIndex();
  if(!$('#segHizb').classList.contains('hidden'))renderHizbIndex();
  window.openDefaultMushaf();
  window.startAutomaticPrintPack();
}

/* ---------- navigation ---------- */
function bindUI(){
  const tabPositions=new Map();
  document.querySelectorAll('.nav-btn[data-tab]').forEach(b=>b.onclick=()=>{
    if(state.tab===b.dataset.tab){
      if(state.tab==='tab-mushaf')window.openDefaultMushaf?.();
      return;
    }
    tabPositions.set(state.tab,window.scrollY);state.tab=b.dataset.tab;
    document.querySelectorAll('.nav-btn').forEach(x=>{
      x.classList.toggle('active',x===b);
      if(x===b)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current');
    });
    document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.id===b.dataset.tab));
    if(b.dataset.tab!=='tab-mushaf')window.hidePrintTools?.();
    document.body.classList.toggle('reading',b.dataset.tab==='tab-mushaf'&&!$('#printView').classList.contains('hidden'));
    window.scrollTo({top:state.tab==='tab-about'?0:(tabPositions.get(state.tab)||0),behavior:'instant'});
    if(state.tab==='tab-mushaf')window.openDefaultMushaf?.();
  });
  $('#surahSearch').oninput=e=>{
    const q=normT(e.target.value.trim());
    renderSurahList(QURAN.filter(s=>!q||s.plain.includes(q)),$('#surahList'),openSurah);
  };
  $('#audioSurahSearch').oninput=e=>{
    const q=normT(e.target.value.trim());
    renderAudioSurahs(QURAN.filter(s=>!q||s.plain.includes(q)));
  };
  document.querySelectorAll('.seg-btn').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('.seg-btn').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});
    document.querySelectorAll('.seg-pane').forEach(p=>p.classList.toggle('hidden',p.id!==b.dataset.seg));
    if(b.dataset.seg==='segPages'&&!pageIndexData)renderPageIndex();
    if(b.dataset.seg==='segHizb'&&PRINT_STARTS.length)renderHizbIndex();
    if(b.dataset.seg==='segSaved')window.renderSavedPages();
  });
  $('#pageIndexSearch').oninput=e=>renderPageIndex(e.target.value);
  const go=()=>{const v=latinDigits($('#pageJump').value.trim());if(/^\d{1,3}$/.test(v)&&+v>=1&&+v<=604)openPage(+v);else toast('اكتب رقم صفحة من ١ إلى ٦٠٤');};
  $('#pageJumpBtn').onclick=go;$('#pageJump').onkeydown=e=>{if(e.key==='Enter')go();};
  window.bindPrintedReader?.();
  $('#backToReciters').onclick=()=>{$('#reciterSurahView').classList.add('hidden');$('#reciterView').classList.remove('hidden');};
  $('#backToAdhkar').onclick=()=>{$('#adhkarListView').classList.add('hidden');$('#adhkarHome').classList.remove('hidden');};
  $('#playPause').onclick=togglePlay;
  $('#seek').oninput=e=>{const a=$('#audio');if(a.duration)a.currentTime=e.target.value/1000*a.duration;};
  document.querySelectorAll('.adhkar-card').forEach(c=>c.onclick=()=>openAdhkar(c.dataset.cat));
  renderAdhkarProgress();
  $('#resetAdhkar').onclick=resetAdhkar;
  const a=$('#audio');
  a.ontimeupdate=()=>{if(a.duration)$('#seek').value=a.currentTime/a.duration*1000;};
  a.onplay=()=>{$('#playPause').textContent='⏸';};
  a.onpause=a.onended=()=>{$('#playPause').textContent='▶';};
  a.onerror=()=>{if(a.getAttribute('src'))showPlayError();};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state.reciter)syncAudioRows(state.reciter);});
}
/* ---------- mushaf ---------- */
function renderSurahList(list,el,cb){
  el.innerHTML='';
  list.forEach(s=>{
    const b=document.createElement('button');b.className='surah-item';
    b.innerHTML=`<span class="surah-num">${AR(s.n)}</span><span class="surah-name">${s.name}</span><span class="surah-meta">${AR(s.ayahs.length)} آية${PAGES?' · ص '+AR(surahStartPage(s.n)):''}</span>`;
    b.onclick=()=>cb(s.n);el.appendChild(b);
  });
}
let PAGES=null, PRINT_STARTS=[], hizbRendered=false, hizbLoad=null;
const lsJ=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch(e){return d;}};
const escText=t=>t.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const surahStartPage=n=>window.findPrintedPage(n*1000+1);
const juzOfPage=p=>PAGES.juz.reduce((j,start,i)=>start<=p?i+1:j,1);
function pageSegments(p){
  if(!PRINT_STARTS.length)return [];
  const a=PRINT_STARTS[p-1],next=PRINT_STARTS[p]||115001;
  const last=Math.floor(next/1000)-(next%1000===1?1:0);
  return QURAN.slice(Math.floor(a/1000)-1,last);
}
function openPage(p){window.openPrintedPage(p);}
function openSurah(n){openPage(surahStartPage(n));}
const PRINT_MARKS='sakinaPrintMarks';
function marks(){
  const current=lsJ(PRINT_MARKS,null);
  if(Array.isArray(current))return current;
  const legacy=lsJ('marks',[]), converted=[];
  for(const x of legacy){
    const start=PAGES.p[x.page-1];
    const verse=x.surah?x.surah*1000+1:start?start[0]*1000+start[1]:null;
    if(verse){const page=window.findPrintedPage(verse);if(!converted.some(m=>m.page===page))converted.push({page,t:x.t});}
  }
  try{localStorage.setItem(PRINT_MARKS,JSON.stringify(converted));}catch(e){}
  return converted;
}
function togglePrintMark(page){
  const m=marks(),i=m.findIndex(x=>x.page===page);
  if(i>=0){m.splice(i,1);toast('أُزيلت العلامة');}else{m.push({page,t:Date.now()});toast('حُفظت العلامة');}
  localStorage.setItem(PRINT_MARKS,JSON.stringify(m));updatePrintMark(page);renderMarks();
}
function updatePrintMark(page){const on=marks().some(x=>x.page===page),b=$('#printMark');b.setAttribute('aria-pressed',String(on));b.textContent=on?'✓ محفوظة':'علامة';}
let pageIndexData=null;
function latinDigits(s){return s.replace(/[٠-٩۰-۹]/g,d=>d.charCodeAt(0)&15);}
function renderPageIndex(input=''){
  if(!pageIndexData)pageIndexData=PRINT_STARTS.map((_,i)=>pageSegments(i+1));
  const query=latinDigits(input.trim());
  const byPage=/^\d+$/.test(query),name=normT(query);
  const list=$('#pageIndexList'),out=document.createDocumentFragment();
  pageIndexData.forEach((surahs,i)=>{
    const p=i+1;
    if(query&&(byPage?p!==+query:!surahs.some(s=>s.plain.includes(name))))return;
    const row=document.createElement('button');row.type='button';row.className='page-index-row';row.dataset.page=p;
    row.setAttribute('aria-label',`صفحة ${AR(p)}: ${surahs.map(s=>s.name+'، ترتيبها '+AR(s.n)).join('؛ ')}`);
    row.innerHTML=`<span class="page-index-surahs">${surahs.map(s=>`<span class="page-index-entry"><span class="page-index-order">${AR(s.n)}</span><span class="page-index-name">${escText(s.name)}</span></span>`).join('')}</span><span class="page-index-number">${AR(p)}</span>`;
    row.onclick=()=>openPage(p);out.appendChild(row);
  });
  list.replaceChildren(out);
  if(!list.firstElementChild){const empty=document.createElement('p');empty.className='hint page-index-empty';empty.textContent='لا توجد صفحات مطابقة.';list.appendChild(empty);}
}
function renderIndex(){
  const j=$('#juzList');j.innerHTML='';
  PAGES.juz.forEach((p,i)=>{
    const s=pageSegments(p)[0].n;
    const b=document.createElement('button');b.className='surah-item';
    b.innerHTML=`<span class="surah-num">${AR(i+1)}</span><span class="surah-name">الجزء ${AR(i+1)}</span><span class="surah-meta">${QURAN[s-1].name} · ص ${AR(p)}</span>`;
    b.onclick=()=>openPage(p);j.appendChild(b);
  });
  renderMarks();
}
function renderHizbIndex(){
  if(hizbRendered||hizbLoad)return;
  const host=$('#hizbList');host.textContent='جارٍ فتح فهرس الأحزاب…';
  hizbLoad=(async()=>{
    const r=await fetch('data/hizb-starts.json');if(!r.ok)throw Error('Missing Hizb index');
    const refs=await r.json();
    if(refs.length!==60||refs[0]!==1001||!refs.every((ref,i)=>Number.isInteger(ref)&&(!i||ref>refs[i-1])&&QURAN[Math.floor(ref/1000)-1]?.ayahs[ref%1000-1]))throw Error('Invalid Hizb data');
    const list=document.createDocumentFragment();
    refs.forEach((ref,i)=>{
      const s=QURAN[Math.floor(ref/1000)-1],a=ref%1000,p=window.findPrintedPage(ref);
      const b=document.createElement('button');b.type='button';b.className='surah-item hizb-item';b.dataset.hizb=i+1;
      const label=`${s.name} · الآية ${AR(a)} · ص ${AR(p)}`;
      b.setAttribute('aria-label',`الحزب ${AR(i+1)}، ${label}`);
      b.innerHTML=`<span class="surah-num">${AR(i+1)}</span><span class="surah-name">الحزب ${AR(i+1)}</span><span class="surah-meta">${escText(label)}</span>`;
      b.onclick=()=>openPage(p);list.appendChild(b);
    });
    host.replaceChildren(list);hizbRendered=true;
  })().catch(()=>{
    const retry=document.createElement('button');retry.type='button';retry.className='btn ghost';retry.textContent='إعادة المحاولة';retry.onclick=renderHizbIndex;
    host.replaceChildren('تعذّر فتح فهرس الأحزاب. ',retry);
  }).finally(()=>{hizbLoad=null;});
}
function renderMarks(){
  const el=$('#marksList');if(!el)return;el.innerHTML='';
  const m=marks().sort((a,b)=>a.page-b.page);
  if(!m.length){el.innerHTML='<p class="hint">لا علامات بعد. افتح أي صفحة واضغط «🔖 علامة» لحفظ موضعك.</p>';return;}
  m.forEach(x=>{
    const page=x.page,s=pageSegments(page)[0]?.n;
    if(!s)return;
    const b=document.createElement('button');b.className='surah-item';
    b.innerHTML=`<span class="surah-num">🔖</span><span class="surah-name">صفحة ${AR(page)}</span><span class="surah-meta">${QURAN[s-1].name} · الجزء ${AR(juzOfPage(page))}</span>`;
    b.onclick=()=>openPage(page);el.appendChild(b);
  });
}

/* ---------- audio ---------- */
const audioBusy=new Set();
let playTurn=0,localAudioUrl='',playErrorTurn=-1;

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
  const r=state.reciter;
  list.forEach(s=>{
    const row=document.createElement('div');row.className='surah-item audio-row';row.dataset.audioSurah=s.n;
    row.innerHTML=`<span class="surah-num">${AR(s.n)}</span>
      <span class="surah-name">${s.name}</span>
      <span class="dl-progress" aria-live="polite"></span>
      <button class="icon-btn play" title="تشغيل" aria-label="تشغيل سورة ${escText(s.name)}">▶</button>
      <button class="icon-btn dl" disabled title="جارٍ التحقق من التحميل">…</button>`;
    row.querySelector('.play').onclick=()=>playSurah(r,s.n);
    el.appendChild(row);
  });
  syncAudioRows(r);
}
function setAudioBadge(r,n,done){
  if(state.reciter!==r||audioBusy.has(audioUrl(r,n)))return;
  const row=document.querySelector(`[data-audio-surah="${n}"]`);if(!row)return;
  const btn=row.querySelector('.dl');
  btn.classList.toggle('dl-done',done===true);btn.disabled=done===null;
  btn.textContent=done===null?'!':done?'✓':'⬇';
  btn.title=done===null?'تعذّر التحقق من الملفات المحفوظة':done?'محفوظة: اضغط للحذف':'تنزيل للاستماع دون إنترنت';
  btn.setAttribute('aria-label',btn.title);
  btn.onclick=done===null?null:()=>done?removeSurah(r,n):downloadSurah(r,n,row);
}
async function syncAudioRows(r){
  const rows=Array.from(document.querySelectorAll('[data-audio-surah]'));
  try{
    const cache=await caches.open(AUDIO_CACHE);
    const keys=new Set((await cache.keys()).map(k=>k.url));
    if(rows.length&&rows[0].isConnected)rows.forEach(row=>setAudioBadge(r,+row.dataset.audioSurah,keys.has(audioUrl(r,+row.dataset.audioSurah))));
  }catch(e){if(rows.length&&rows[0].isConnected)rows.forEach(row=>setAudioBadge(r,+row.dataset.audioSurah,null));}
}
function changeAudioSource(a,src,blobUrl=''){
  a.pause();a.removeAttribute('src');a.load();
  if(localAudioUrl)URL.revokeObjectURL(localAudioUrl);
  localAudioUrl=blobUrl;
  if(src)a.src=src;
  $('#seek').value=0;$('#playPause').textContent='▶';
}
async function playSurah(r,n){
  const a=$('#audio'),turn=++playTurn,url=audioUrl(r,n);
  let cached,blob,unavailable=false;
  try{
    cached=await (await caches.open(AUDIO_CACHE)).match(url);
    if(cached)blob=await cached.blob();
  }catch(e){unavailable=true;}
  if(turn!==playTurn)return;
  if(!unavailable)setAudioBadge(r,n,!!cached);
  state.current={reciter:r,surah:n};
  $('#playerBar').classList.remove('hidden');
  $('#playerTitle').textContent=`سورة ${QURAN[n-1].name} · ${r.name}`;
  if(!blob&&!navigator.onLine){
    changeAudioSource(a,'');
    toast(unavailable?'تعذّر فتح الملفات المحفوظة في هذا المتصفح':'هذه السورة غير محمّلة لهذا القارئ. نزّلها عند توفر الإنترنت',6000);
    return;
  }
  const blobUrl=blob?URL.createObjectURL(blob.type==='audio/mpeg'?blob:new Blob([blob],{type:'audio/mpeg'})):'';
  changeAudioSource(a,blobUrl||url,blobUrl);
  startAudio(a,turn);
}
function showPlayError(){
  if(playErrorTurn===playTurn)return;playErrorTurn=playTurn;
  $('#playPause').textContent='▶';
  toast(localAudioUrl?'تعذّر تشغيل هذه التلاوة المحمّلة. أعد تنزيلها عند توفر الإنترنت':navigator.onLine?'تعذّر تشغيل التلاوة. تحقق من الاتصال أو نزّلها مسبقًا':'التلاوة غير متاحة دون تنزيل مسبق',6000);
}
function startAudio(a,turn){
  a.play().catch(e=>{
    if(turn!==playTurn||e.name==='AbortError')return;
    if(e.name==='NotAllowedError')toast('اضغط ▶ في مشغّل التلاوة لبدء الصوت',4500);
    else showPlayError();
  });
}
function togglePlay(){const a=$('#audio');if(!a.getAttribute('src'))return;if(a.paused)startAudio(a,playTurn);else a.pause();}

async function validMP3(blob){
  const magic=new Uint8Array(await blob.slice(0,3).arrayBuffer());
  return blob.size>3&&((magic[0]===73&&magic[1]===68&&magic[2]===51)||(magic[0]===255&&(magic[1]&224)===224));
}
async function downloadSurah(r,n,row){
  const prog=row.querySelector('.dl-progress'),btn=row.querySelector('.dl'),url=audioUrl(r,n);
  if(audioBusy.has(url))return;audioBusy.add(url);
  try{
    btn.disabled=true;prog.textContent='…';
    const resp=await fetch(url);
    if(resp.status!==200)throw new Error('audio-response');
    const total=+resp.headers.get('content-length')||0,encoding=resp.headers.get('content-encoding');
    const reader=resp.body.getReader(),chunks=[];let got=0;
    while(true){
      const{done,value}=await reader.read();if(done)break;
      chunks.push(value);got+=value.length;
      if(total)prog.textContent=Math.min(100,Math.round(got/total*100))+'٪';
    }
    const blob=new Blob(chunks,{type:'audio/mpeg'});
    if(!(await validMP3(blob))||(total&&(!encoding||encoding==='identity')&&blob.size!==total))throw new Error('audio-format');
    const cache=await caches.open(AUDIO_CACHE);
    await cache.put(url,new Response(blob,{headers:{'Content-Type':'audio/mpeg'}}));
    toast(`حُفظت سورة ${QURAN[n-1].name} للاستماع دون إنترنت`);
  }catch(e){
    toast(e.name==='QuotaExceededError'?'لا توجد مساحة كافية لحفظ التلاوة':navigator.onLine?'لم يكتمل تنزيل التلاوة. جرّب مرة أخرى':'التنزيل يحتاج إلى اتصال بالإنترنت',5000);
  }finally{audioBusy.delete(url);prog.textContent='';if(state.reciter===r)syncAudioRows(r);}
}
async function removeSurah(r,n){
  const url=audioUrl(r,n);if(audioBusy.has(url))return;
  audioBusy.add(url);
  try{
    await (await caches.open(AUDIO_CACHE)).delete(url);
    if(state.current&&state.current.reciter===r&&state.current.surah===n&&localAudioUrl){++playTurn;changeAudioSource($('#audio'),'');}
    toast('حُذفت النسخة المحفوظة');
  }catch(e){toast('تعذّر حذف النسخة المحفوظة');}
  finally{audioBusy.delete(url);if(state.reciter===r)syncAudioRows(r);}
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

function renderAdhkarProgress(){
  document.querySelectorAll('.ac-progress').forEach(el=>{
    const cat=el.dataset.prog,list=ADHKAR[cat]||[],st=adhkarState(cat);
    const done=list.filter((d,i)=>(st[i]||0)>=d.count).length;
    el.textContent=done?`أنجزت ${AR(done)} من ${AR(list.length)}`:`${AR(list.length)} ذكرًا`;
  });
}

window.addEventListener('DOMContentLoaded',boot,{once:true});
