/* سكينة — Quran & Adhkar PWA */
const $=s=>document.querySelector(s);
const AUDIO_CACHE='tilawa-audio-v1';
let QURAN=[],RECITERS=[],ADHKAR={};
let state={tab:'tab-home',mushaf:'index',deepAyah:false,reciter:null,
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

function homeRestore(){
  try{const p=Number(localStorage.getItem('sakinaLastPrintedPage'));$('#homeLastPrinted').textContent=Number.isInteger(p)&&p>=1&&p<=604?`آخر صفحة فتحتها: ${AR(p)}`:'ابدأ القراءة في المصحف المزخرف';}catch(e){}
}
const APP_THEME='sakina-app-theme-v1';
function homeTheme(){
  let mode='system';try{const chosen=localStorage.getItem(APP_THEME);if(['light','dark','system'].includes(chosen))mode=chosen;else {const prior=JSON.parse(localStorage.getItem('sakina-learn-v1'));if(['light','dark'].includes(prior?.theme))mode=prior.theme;}}catch(e){}
  document.documentElement.dataset.theme=mode;$('#homeTheme').textContent='المظهر: '+({dark:'داكن',light:'فاتح',system:'حسب الجهاز'}[mode]);
}
$('#homeTheme').onclick=()=>{
  const target=({system:'light',light:'dark',dark:'system'})[document.documentElement.dataset.theme||'system'];
  try{localStorage.setItem(APP_THEME,target);homeTheme();}catch(e){toast('تعذّر حفظ المظهر. لم تتغيّر بياناتك.');}
};
homeTheme();homeRestore();
window.addEventListener('storage',e=>{if(e.key===APP_THEME||e.key==='sakina-learn-v1'||e.key===null)homeTheme();if(e.key==='sakinaLastPrintedPage'||e.key===null)homeRestore();});
window.addEventListener('pageshow',()=>{homeTheme();homeRestore();});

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
  const previous=listenRecord();
  if(previous.selected)openReciter(previous.selected);
  renderListenResume();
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
  const prior=appHistory.start();
  const q=new URLSearchParams(location.search),match=q.get('ayah')?.match(/^(\d{1,3}):(\d{1,3})$/);
  state.deepAyah=!!(match&&QURAN[+match[1]-1]?.ayahs[+match[2]-1]);
  if(!prior&&(state.deepAyah||['index','resume'].includes(q.get('mushaf'))))selectAppTab('tab-mushaf',{mode:state.deepAyah?'deep':q.get('mushaf'),focus:false});
  await initMushaf();
  if(prior)appHistory.restore(prior);
}

async function initMushaf(){
  if(PRINT_STARTS.length)return;
  try{await window.initPrintedIndex();}
  catch(e){toast('تعذّر فتح فهرس المصحف. تحقّق من الاتصال ثم أعد المحاولة.',6000);return;}
  renderSurahList(QURAN,$('#surahList'),openSurah);
  renderIndex();
  if(!$('#segHizb').classList.contains('hidden'))renderHizbIndex();
  if(state.tab==='tab-mushaf'&&state.mushaf==='resume')window.openDefaultMushaf();
  window.startAutomaticPrintPack();
}

/* ---------- navigation ---------- */
// One real browser entry per active view or dismissible layer. The home entry
// is the boundary: never intercept Back there or insert an exit sentinel.
const appHistory=(()=>{
  const key='sakina-navigation-v1', home=[['home']], tabs=['tab-mushaf','tab-audio','tab-adhkar','tab-about'];
  let active=false, applying=false, pending=null;
  const read=s=>Array.isArray(s?.[key])&&s[key][0]?.[0]==='home'?s[key]:null;
  const bootPath=read(history.state);
  const write=(method,path)=>history[method]({...history.state,[key]:path},'');
  const visible=id=>!$('#'+id).classList.contains('hidden');
  const dialogs=()=>Array.from(document.querySelectorAll('dialog[open]'));
  function snapshot(){
    const path=[...home];
    if(tabs.includes(state.tab))path.push(['tab',state.tab]);
    if(state.tab==='tab-mushaf'&&visible('printView')){
      const {page,end}=window.readPrintNavigation();
      path.push(['reader',page]);
      if(end>=1)path.push(['waqf']);
      if(end===2)path.push(['khatm']);
      if(visible('printTools'))path.push(['tools']);
      const mode=window.readPrintPick?.();if(mode)path.push(['pick',mode]);
    }
    if(state.tab==='tab-audio'&&visible('reciterSurahView')&&state.reciter)path.push(['reciter',state.reciter.id]);
    if(state.tab==='tab-adhkar'&&visible('adhkarListView')&&adhkarCat)path.push(['adhkar',adhkarCat]);
    for(const dialog of dialogs())path.push(['dialog:'+dialog.id]);
    return path;
  }
  const depth=(before,after)=>{
    let n=0;
    while(n<before.length&&n<after.length&&before[n][0]===after[n][0]&&(before[n][0]!=='tab'||before[n][1]===after[n][1]))n++;
    return n;
  };
  function extend(from,to){
    const prefix=to.slice(0,from);
    if(JSON.stringify(read(history.state))!==JSON.stringify(prefix))write('replaceState',prefix);
    for(let n=from+1;n<=to.length;n++)write('pushState',to.slice(0,n));
  }
  function sync(){
    if(!active||applying)return;
    const next=snapshot(),before=read(history.state);
    if(pending){pending=next;return;}
    if(!before)return;
    const common=depth(before,next);
    if(common<before.length){pending=next;history.go(common-before.length);}
    else extend(common,next);
  }
  function restore(path,focus=true){
    applying=true;
    try{
      const value=kind=>path.find(x=>x[0]===kind)?.[1],has=kind=>path.some(x=>x[0]===kind);
      const wantedDialogs=path.filter(x=>x[0].startsWith('dialog:')).map(x=>x[0].slice(7));
      for(const d of dialogs().reverse())if(!wantedDialogs.includes(d.id))d.close();
      const tab=value('tab')||'tab-home';
      if(state.tab!==tab)selectAppTab(tab,{mode:value('reader')?'deep':'index',focus});
      if(tab==='tab-mushaf'){
        if(value('reader'))window.restorePrintNavigation?.({page:value('reader'),end:has('khatm')?2:has('waqf')?1:0,tools:has('tools'),focus});
        else window.openMushafIndex?.(focus);
        window.restorePrintPick?.(value('pick')||'');
      }
      if(tab==='tab-audio'){
        const reciter=RECITERS.find(r=>r.id===value('reciter'));
        if(reciter&&(!visible('reciterSurahView')||state.reciter?.id!==reciter.id))openReciter(reciter);
        else if(!reciter&&visible('reciterSurahView'))$('#backToReciters').click();
      }
      if(tab==='tab-adhkar'){
        const category=value('adhkar');
        if(category&&Object.hasOwn(CATS,category)&&(adhkarCat!==category||!visible('adhkarListView')))openAdhkar(category);
        else if(!category&&visible('adhkarListView'))$('#backToAdhkar').click();
      }
      for(const id of wantedDialogs){const d=document.getElementById(id);if(d instanceof HTMLDialogElement&&!d.open)d.showModal();}
    }finally{applying=false;}
  }
  function start(){
    if(!bootPath)write('replaceState',home);
    const observer=new MutationObserver(sync);
    for(const id of ['printView','printTools','waqfPage','khatmPage','reciterSurahView','adhkarListView']){
      observer.observe($('#'+id),{attributes:true,attributeFilter:['class']});
    }
    for(const d of document.querySelectorAll('dialog'))observer.observe(d,{attributes:true,attributeFilter:['open']});
    window.addEventListener('popstate',e=>{
      const path=read(e.state);if(!path)return;
      if(pending){const next=pending;pending=null;const common=depth(path,next);if(common<path.length){pending=next;history.go(common-path.length);}else extend(common,next);return;}
      restore(path);
    });
    active=true;
    return bootPath;
  }
  let queued=false;
  return {start,bootPath,restore:path=>{
    // Modal and tool layers are transient; a reload restores only the view.
    restore(path.filter(([kind])=>kind!=='tools'&&kind!=='pick'&&!kind.startsWith('dialog:')),false);
    sync();
  },changed(){
    if(queued)return;queued=true;queueMicrotask(()=>{queued=false;sync();});
  }};
})();
window.sakinaResumeNavigation=!!appHistory.bootPath;
const tabPositions=new Map();
function selectAppTab(tab,{mode,focus=true}={}){
  if(state.tab!==tab)tabPositions.set(state.tab,window.scrollY);state.tab=tab;
  document.querySelectorAll('.nav-btn[data-tab]').forEach(x=>{const active=x.dataset.tab===tab;x.classList.toggle('active',active);if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current');});
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.id===tab));
  document.body.classList.toggle('home-active',tab==='tab-home');
  if(tab!=='tab-mushaf'){window.hidePrintTools?.();window.printVerseAudioStop?.();}
  document.body.classList.toggle('reading',tab==='tab-mushaf'&&!$('#printView').classList.contains('hidden'));
  if(tab==='tab-home')homeRestore();
  if(tab==='tab-audio')renderListenResume();
  if(tab==='tab-mushaf'){
    state.mushaf=mode||'index';
    if(mode==='index'||!mode)window.openMushafIndex?.(false);
    if(mode==='resume'&&PRINT_STARTS.length)window.openDefaultMushaf?.();
  }
  window.scrollTo({top:tab==='tab-mushaf'||tab==='tab-home'||tab==='tab-about'?0:(tabPositions.get(tab)||0),behavior:'instant'});
  appHistory.changed();
  if(focus){const target=tab==='tab-mushaf'&&mode==='resume'&&!$('#printView').classList.contains('hidden')?$('#printSheet'):document.getElementById(tab)?.querySelector('h2');if(target){if(!target.hasAttribute('tabindex'))target.tabIndex=-1;target.focus({preventScroll:true});}}
}
function bindUI(){
  document.querySelectorAll('.nav-btn[data-tab],[data-open-tab]').forEach(b=>b.onclick=()=>selectAppTab(b.dataset.openTab||b.dataset.tab,{mode:b.dataset.mushaf}));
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
  $('#fullAudioResumePlay').onclick=()=>{
    saveListenPosition(true);
    const last=listenRecord().last;if(!last)return;
    openReciter(last.reciter,true);
    playSurah(last.reciter,last.surah,last.completed?0:last.seconds);
  };
  $('#seek').oninput=e=>{const a=$('#audio');if(Number.isFinite(a.duration)&&a.duration>0)a.currentTime=e.target.value/1000*a.duration;};
  document.querySelectorAll('.adhkar-card').forEach(c=>c.onclick=()=>openAdhkar(c.dataset.cat));
  renderAdhkarProgress();
  $('#resetAdhkar').onclick=resetAdhkar;
  const a=$('#audio');
  a.ontimeupdate=()=>{
    if(Number.isFinite(a.duration)&&a.duration>0)$('#seek').value=a.currentTime/a.duration*1000;
    if(!a.paused)saveListenPosition();
  };
  a.onloadedmetadata=()=>{
    if(!trackLoaded())return;
    const target=resumeAt&&Number.isFinite(a.duration)?Math.min(resumeAt,Math.max(0,a.duration-.25)):0;
    resumeAt=0;
    if(target>0){try{a.currentTime=target;}catch{resumeAt=target;}}
  };
  a.onseeked=()=>{if(resumeAt===0)saveListenPosition(true);};
  a.onplaying=()=>{updatePlayerButton(true);saveListenPosition(true);};
  a.onpause=()=>{if(a.paused){updatePlayerButton(false);saveListenPosition(true);}};
  a.onended=()=>{if(a.ended){updatePlayerButton(false);saveListenPosition(true,true);}};
  a.onerror=()=>{if(a.getAttribute('src'))showPlayError();};
  window.addEventListener('pagehide',()=>saveListenPosition(true));
  window.addEventListener('storage',e=>{if(e.key===FULL_LISTEN||e.key===null)renderListenResume();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)saveListenPosition(true);else if(state.reciter)syncAudioRows(state.reciter);
  });
}
/* ---------- mushaf ---------- */
// Ibn al-Hassar's 20 Madani and 12 disputed, as recorded by al-Suyuti in al-Itqan, type 1.
// https://shamela.ws/book/11728/37 and https://shamela.ws/book/11728/38
const MADANI_SURAHS=new Set([2,3,4,5,8,9,24,33,47,48,49,57,58,59,60,62,63,65,66,110]);
const DISPUTED_SURAHS=new Set([1,13,55,61,64,83,97,98,99,112,113,114]);
function renderSurahList(list,el,cb){
  el.innerHTML='';
  list.forEach(s=>{
    const b=document.createElement('button');b.type='button';b.className='surah-item surah-index-item';b.dataset.surah=s.n;
    const kind=DISPUTED_SURAHS.has(s.n)?'disputed':MADANI_SURAHS.has(s.n)?'madani':'makki';
    const label={disputed:'مختلف فيها',madani:'مدنية',makki:'مكية'}[kind];
    b.innerHTML=`<span class="surah-num">${AR(s.n)}</span><span class="surah-name">${s.name}</span><span class="surah-meta"><span class="surah-revelation" data-revelation="${kind}">${label}</span><small>${AR(s.ayahs.length)} آية${PAGES?' · ص '+AR(surahStartPage(s.n)):''}</small></span>`;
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
  const m=marks(),i=m.findIndex(x=>x.page===page),latest=newestMark();
  if(i>=0&&page===latest){m.splice(i,1);toast('أُزيلت علامة الصفحة');}
  else if(i>=0){m[i]={page,t:Date.now()};toast(`حُفظت العلامة: صفحة ${AR(page)}`);}
  else{m.push({page,t:Date.now()});toast(`حُفظت العلامة: صفحة ${AR(page)}`);}
  localStorage.setItem(PRINT_MARKS,JSON.stringify(m));updatePrintMark(page);renderMarks();
  return newestMark()===page;
}
function newestMark(){let best=0,at=-1;for(const x of marks()){const t=Number(x.t)||0;if(t>=at){at=t;best=Number(x.page)||0;}}return best;}
window.printNewestMark=newestMark;
function updatePrintMark(page){
  // The ribbon marks the reading position only: it shows on the page saved most recently,
  // while older saved places stay in «علاماتي» and remain reachable from there.
  const latest=newestMark(),on=latest===page,b=$('#printMark');
  if(b){b.setAttribute('aria-pressed',String(on));b.textContent=on?'✓ محفوظة':'حفظ علامة';}
  const ribbon=$('#printRibbon');if(ribbon)ribbon.classList.toggle('hidden',!on);
  const jump=$('#printMarkJump');
  if(jump){const newest=latest;jump.disabled=!newest;jump.setAttribute('aria-disabled',String(!newest));jump.title=newest?`الانتقال إلى آخر علامة محفوظة: صفحة ${AR(newest)}`:'لا علامة محفوظة بعد. اضغط «حفظ علامة».';}
}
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
  renderVerseMarks();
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


/* ---------- saved verses: «آياتي» ---------- */
const VERSE_MARKS='sakinaPrintVerseMarks';
function verseMarks(){
  const raw=lsJ(VERSE_MARKS,null);
  if(!Array.isArray(raw))return [];
  return raw.filter(x=>Number.isInteger(x&&x.n)&&x.n>=1001&&x.n<=114999&&x.n%1000>=1);
}
function sheetVerse(){
  const a=$('#learnCurrentAyah'),m=a&&/ayah=(\d{1,3}):(\d{1,3})/.exec(a.getAttribute('href')||'');
  return m?+m[1]*1000+ +m[2]:0;
}
function updateVerseMarkButton(n){
  const b=$('#printSaveVerse');if(!b)return;
  const on=!!n&&verseMarks().some(x=>x.n===n);
  b.setAttribute('aria-pressed',String(on));
  b.textContent=on?'✓ في آياتي':'احفظ الآية';
}
function toggleVerseMark(n){
  if(!n)return;
  const m=verseMarks(),i=m.findIndex(x=>x.n===n);
  if(i>=0){m.splice(i,1);toast('أُزيلت الآية من «آياتي»');}
  else if(m.length>=500){toast('بلغت حدّ ٥٠٠ آية محفوظة. أزل بعضها أولًا.');return;}
  else{m.push({n,t:Date.now()});toast('حُفظت الآية في «آياتي»');}
  try{localStorage.setItem(VERSE_MARKS,JSON.stringify(m));}
  catch(e){toast('تعذّر الحفظ: مساحة التخزين ممتلئة.');return;}
  updateVerseMarkButton(n);renderVerseMarks();
}
function renderVerseMarks(){
  const el=$('#verseMarksList');if(!el)return;
  el.replaceChildren();
  const list=verseMarks().sort((a,b)=>a.n-b.n);
  if(!list.length){const hint=document.createElement('p');hint.className='hint';hint.textContent='لا آيات محفوظة بعد. اضغط «تفسير آية باللمس» أو «قائمة الآيات»، اختر آية، ثم «احفظ الآية».';el.appendChild(hint);return;}
  for(const x of list){
    const s=QURAN[Math.floor(x.n/1000)-1];if(!s||!s.ayahs[x.n%1000-1])continue;
    const a=x.n%1000,p=window.findPrintedPage(x.n);
    const b=document.createElement('button');b.type='button';b.className='surah-item';b.dataset.verse=x.n;
    b.setAttribute('aria-label',`سورة ${s.name}، الآية ${AR(a)}، صفحة ${AR(p)}`);
    const num=document.createElement('span');num.className='surah-num';num.textContent=AR(a);
    const name=document.createElement('span');name.className='surah-name';name.textContent=s.name;
    const meta=document.createElement('span');meta.className='surah-meta';meta.textContent=`الآية ${AR(a)} · ص ${AR(p)}`;
    b.append(num,name,meta);
    b.onclick=()=>openPage(p);
    el.appendChild(b);
  }
}
(function wireVerseMarks(){
  const b=$('#printSaveVerse'),ref=$('#previewVerseRef');
  if(b)b.onclick=()=>toggleVerseMark(sheetVerse());
  if(ref)new MutationObserver(()=>updateVerseMarkButton(sheetVerse())).observe(ref,{childList:true,subtree:true,characterData:true});
  window.addEventListener('storage',e=>{if(e.key===VERSE_MARKS||e.key===null){renderVerseMarks();updateVerseMarkButton(sheetVerse());}});
})();

/* ---------- audio ---------- */
const audioBusy=new Set();
const FULL_LISTEN='sakina-full-listen-v1';
let playTurn=0,localAudioUrl='',playErrorTurn=-1,audioSrc='',resumeAt=0,lastWrite=0,lastPosition='';
const reciterWith=id=>RECITERS.find(x=>x.id===id)||null;
function listenRecord(){
  const saved=lsJ(FULL_LISTEN,{})||{},l=saved.last,r=reciterWith(l?.reciter);
  const last=r&&Number.isInteger(l.surah)&&QURAN[l.surah-1]?.n===l.surah&&Number.isFinite(l.seconds)&&l.seconds>=0
    ?{reciter:r,surah:l.surah,seconds:l.seconds,completed:l.completed===true}:null;
  return {selected:reciterWith(saved.selected)||last?.reciter||null,last};
}
function writeListen(values){
  const {selected,last}=listenRecord();
  const record={selected:selected?.id??null,last:last&&{...last,reciter:last.reciter.id},...values};
  try{localStorage.setItem(FULL_LISTEN,JSON.stringify(record));return true;}catch{return false;}
}
function renderListenResume(){
  const {last}=listenRecord();$('#fullAudioResume').classList.toggle('hidden',!last);
  if(!last)return;
  const s=QURAN[last.surah-1].name,seconds=Math.floor(last.seconds);
  $('#fullAudioResumeTitle').textContent=`${s} · ${last.reciter.name}`;
  $('#fullAudioResumePosition').textContent=last.completed?'اكتمل الاستماع':`آخر موضع: ⁦${AR(Math.floor(seconds/60))}:${AR(seconds%60).padStart(2,'٠')}⁩`;
  $('#fullAudioResumePlay').textContent=last.completed?'أعد التلاوة من البداية':'استأنف الاستماع';
}
function openReciter(r,remember=false){
  state.reciter=r;$('#reciterView').classList.add('hidden');$('#reciterSurahView').classList.remove('hidden');
  $('#reciterName').textContent=r.name;$('#audioSurahSearch').value='';renderAudioSurahs(QURAN);
  if(remember)writeListen({selected:r.id});
  appHistory.changed();
}
function trackLoaded(){const a=$('#audio');return audioSrc&&a.currentSrc===audioSrc&&a.readyState>=1&&!a.error;}
function updatePlayerButton(playing){const b=$('#playPause');b.textContent=playing?'⏸':'▶';b.setAttribute('aria-label',playing?'إيقاف التلاوة مؤقتًا':'تشغيل التلاوة');}
function saveListenPosition(force=false,completed=false){
  const a=$('#audio'),{reciter,surah}=state.current,now=Date.now();
  if(!reciter||!trackLoaded()||resumeAt||a.seeking||(!a.played.length&&!completed)||!Number.isFinite(a.currentTime)||(!force&&now-lastWrite<3000))return;
  const last={reciter:reciter.id,surah,seconds:Math.round(a.currentTime*100)/100,completed:completed||a.ended};
  const fingerprint=`${last.seconds}/${last.completed}`;
  if(lastPosition!==fingerprint&&writeListen({last})){lastPosition=fingerprint;lastWrite=now;}
  if(force)renderListenResume();
}

function renderReciters(){
  const el=$('#reciterList');el.innerHTML='';
  RECITERS.forEach(r=>{
    const b=document.createElement('button');b.className='reciter-card';
    b.innerHTML=`${r.name}<span class="rmeta">${r.country} · ${r.style}</span>`;
    b.onclick=()=>openReciter(r,true);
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
  audioSrc='';resumeAt=0;lastPosition='';
  a.pause();a.removeAttribute('src');a.load();
  if(localAudioUrl)URL.revokeObjectURL(localAudioUrl);
  localAudioUrl=blobUrl;
  if(src){a.src=src;audioSrc=a.src;}
  $('#seek').value=0;updatePlayerButton(false);
}
async function playSurah(r,n,seconds=0){
  window.printVerseAudioStop?.();
  const a=$('#audio'),turn=++playTurn,url=audioUrl(r,n);
  let cached,blob,unavailable=false;
  try{
    cached=await (await caches.open(AUDIO_CACHE)).match(url);
    if(cached)blob=await cached.blob();
  }catch(e){unavailable=true;}
  if(turn!==playTurn)return;
  if(!unavailable)setAudioBadge(r,n,!!cached);
  saveListenPosition(true);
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
  resumeAt=seconds;lastWrite=0;
  startAudio(a,turn);
}
function showPlayError(){
  if(playErrorTurn===playTurn)return;playErrorTurn=playTurn;
  updatePlayerButton(false);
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
    if(state.current&&state.current.reciter===r&&state.current.surah===n&&localAudioUrl){saveListenPosition(true);++playTurn;changeAudioSource($('#audio'),'');}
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
  appHistory.changed();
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
