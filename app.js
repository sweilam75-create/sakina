/* سكينة — Quran & Adhkar PWA */
const $=s=>document.querySelector(s);
const AUDIO_CACHE='tilawa-audio-v1';
let QURAN=[],RECITERS=[],ADHKAR={};
let state={tab:'tab-mushaf',surah:null,reciter:null,
  fontSize:22,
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
  [QURAN,RECITERS,ADHKAR,PAGES]=await Promise.all([
    fetch('data/quran.json').then(r=>r.json()),
    fetch('data/reciters.json').then(r=>r.json()),
    fetch('data/adhkar.json').then(r=>r.json()),
    fetch('data/pages.json').then(r=>r.json()),
  ]);
  renderSurahList(QURAN,$('#surahList'),openSurah);
  renderIndex();renderContinue();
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
  bindUI();bindStudy();
  window.openDefaultMushaf?.();
}

/* ---------- navigation ---------- */
function setVersePick(on){
  state.pickVerse=on;
  $('#pickVerse').setAttribute('aria-pressed',String(on));
  updateReaderToolsHint();
}
function updateReaderToolsHint(){
  $('#verseColorHint').textContent=state.pickVerse?'المس الآية التي تريد تفسيرها':'المس الصفحة لإخفاء الأدوات';
}
function setReaderTools(on){
  $('#readerTools').classList.toggle('hidden',!on);
  $('#readerToolsKey').setAttribute('aria-expanded',String(on));
  if(!on)setVersePick(false);
}
function bindReaderTools(){
  const tools=$('#readerTools'),key=$('#readerToolsKey');
  const toggle=()=>setReaderTools(tools.classList.contains('hidden'));
  key.onclick=()=>{toggle();if(!tools.classList.contains('hidden'))$('#backToList').focus({preventScroll:true});};
  $('#hideReaderTools').onclick=e=>{setReaderTools(false);if(e.detail===0)key.focus({preventScroll:true});};
  $('#pickVerse').onclick=()=>setVersePick(!state.pickVerse);
  $('#pageSheet').addEventListener('click',()=>{
    if(Date.now()<(state.ignoreVerseUntil||0)||!window.getSelection()?.isCollapsed)return;
    toggle();
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||tools.classList.contains('hidden')||document.querySelector('dialog[open]'))return;
    const focused=tools.contains(document.activeElement);
    setReaderTools(false);if(focused)key.focus({preventScroll:true});
  });
}
function bindReadingNavigation(){
  const sheet=$('#pageSheet');
  function step(d,fromKeyboard=false){
    const current=state.surahPage||curPage, next=current+d;
    if(state.surahPage?!isShortSurah(next):next<1||next>604)return;
    const returnFocus=fromKeyboard&&$('#readView').contains(document.activeElement);
    if(state.surahPage)openSurah(next);else openPage(next);
    if(returnFocus)sheet.focus({preventScroll:true});
  }
  let start=null;
  sheet.addEventListener('touchstart',e=>{
    const t=e.touches[0];
    start=e.touches.length===1?{id:t.identifier,x:t.clientX,y:t.clientY,time:performance.now(),drift:0}:null;
  },{passive:true});
  // A second finger can also land outside the sheet. Never turn while zooming.
  document.addEventListener('touchstart',e=>{if(e.touches.length!==1)start=null;},{passive:true});
  sheet.addEventListener('touchmove',e=>{
    if(!start)return;
    const t=e.touches[0];
    if(t?.identifier===start.id)start.drift=Math.max(start.drift,Math.hypot(t.clientX-start.x,t.clientY-start.y));
  },{passive:true});
  sheet.addEventListener('touchcancel',()=>{start=null;},{passive:true});
  sheet.addEventListener('touchend',e=>{
    const origin=start;start=null;
    if(!origin||e.touches.length||!window.getSelection()?.isCollapsed)return;
    const t=Array.from(e.changedTouches).find(t=>t.identifier===origin.id);
    if(!t)return;
    const dx=t.clientX-origin.x, dy=t.clientY-origin.y;
    if(Math.abs(dx)<54||Math.abs(dx)<Math.abs(dy)*1.55){
      if(e.cancelable&&Math.max(origin.drift,Math.hypot(dx,dy))<=9&&performance.now()-origin.time<=350){
        // Deliver a quick touch once, even when Chromium suppresses the click after a swipe.
        e.preventDefault();
        const target=document.elementFromPoint(t.clientX,t.clientY);
        if(target instanceof HTMLElement&&sheet.contains(target))target.click();
      }
      return;
    }
    if(e.cancelable)e.preventDefault(); // Don't turn the swipe's trailing click into a tap.
    state.ignoreVerseUntil=Date.now()+180;
    step(dx>0?1:-1);
  },{passive:false});
  document.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key)||e.repeat||e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    if(!document.body.classList.contains('reading')||$('#readView').classList.contains('hidden')||document.querySelector('dialog[open]')||!window.getSelection()?.isCollapsed)return;
    if(e.target.closest?.('input,select,textarea,[contenteditable],.bottom-nav'))return;
    e.preventDefault();step(e.key==='ArrowRight'?1:-1,true);
  });
}
function bindUI(){
  const tabPositions=new Map();
  document.querySelectorAll('.nav-btn').forEach(b=>b.onclick=()=>{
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
    if(b.dataset.tab!=='tab-mushaf'){setReaderTools(false);window.hidePrintTools?.();}
    document.body.classList.toggle('reading',b.dataset.tab==='tab-mushaf'&&(!$('#readView').classList.contains('hidden')||!$('#printView').classList.contains('hidden')));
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
  $('#backToList').onclick=()=>{setReaderTools(false);$('#readView').classList.add('hidden');$('#surahListView').classList.remove('hidden');document.body.classList.remove('reading');renderMarks();};
  $('#markBtn').onclick=toggleMark;
  bindReaderTools();
  document.querySelectorAll('.seg-btn').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('.seg-btn').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});
    document.querySelectorAll('.seg-pane').forEach(p=>p.classList.toggle('hidden',p.id!==b.dataset.seg));
    if(b.dataset.seg==='segPages'&&!pageIndexData)renderPageIndex();
  });
  $('#pageIndexSearch').oninput=e=>renderPageIndex(e.target.value);
  const go=()=>{const v=latinDigits($('#pageJump').value.trim());if(/^\d{1,3}$/.test(v)&&+v>=1&&+v<=604)openPage(+v);else toast('اكتب رقم صفحة من ١ إلى ٦٠٤');};
  $('#pageJumpBtn').onclick=go;$('#pageJump').onkeydown=e=>{if(e.key==='Enter')go();};
  bindReadingNavigation();
  window.bindPrintedReader?.();
  $('#backToReciters').onclick=()=>{$('#reciterSurahView').classList.add('hidden');$('#reciterView').classList.remove('hidden');};
  $('#backToAdhkar').onclick=()=>{$('#adhkarListView').classList.add('hidden');$('#adhkarHome').classList.remove('hidden');};
  bindAppearance();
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
const APPEARANCE_KEY='sakinaReadingAppearance';
const baseAppearance=()=>({paper:'cream',face:'amiri',weight:400,size:24,seal:'octagon'});
let appearance=baseAppearance();
function readAppearance(){
  const d=baseAppearance();
  try{
    const x=JSON.parse(localStorage.getItem(APPEARANCE_KEY)||'{}')||{};
    const legacy=+localStorage.getItem('pageFont');
    const n=+(x.size||(legacy&&legacy!==22?legacy:d.size));
    if(Number.isFinite(n))d.size=Math.max(16,Math.min(40,Math.round(n/2)*2));
    if(['cream','sage','white'].includes(x.paper))d.paper=x.paper;
    if(x.seal==='shamsa')d.seal=x.seal;
    if(x.face==='amiri'){d.face='amiri';d.weight=400;}
    if(x.face==='scheherazade'){d.face=x.face;d.weight=+x.weight===500?500:400;}
  }catch(e){}
  return d;
}
function applyAppearance(save){
  const a=appearance;state.fontSize=a.size;
  document.body.dataset.readerPaper=a.paper;
  document.body.dataset.readerSeal=a.seal;
  $('#sealChoice').value=a.seal;
  document.body.dataset.readerFace=a.face;
  document.body.dataset.readerWeight=a.weight;
  $('#ayahText').style.fontSize=a.size+'px';$('#appearanceVerse').style.fontSize=a.size+'px';
  $('#paperChoice').value=a.paper;$('#faceChoice').value=a.face;$('#weightChoice').value=a.weight;
  $('#weightChoice').disabled=a.face==='amiri';
  $('#weightHint').textContent=a.face==='amiri'?'أميري قرآن متاح بسماكته الأصلية. اختر شهرزاد لتغيير السماكة.':'شهرزاد متاح بسماكتين أصليتين، عادي ومتوسط.';
  $('#sizeChoice').value=a.size;$('#sizeDisplay').textContent=AR(a.size);
  $('#fontDown').disabled=a.size===16;$('#fontUp').disabled=a.size===40;
  if(save){try{localStorage.setItem(APPEARANCE_KEY,JSON.stringify(a));localStorage.setItem('pageFont',a.size);}catch(e){}}
}
function setFont(px){appearance.size=Math.min(40,Math.max(16,px));applyAppearance(true);}
function bindAppearance(){
  appearance=readAppearance();applyAppearance(false);
  const dlg=$('#appearanceDialog');
  $('#appearanceVerse').innerHTML=readerWordMarkup(QURAN[111].ayahs[0]);
  $('#appearanceBtn').onclick=()=>dlg.showModal();
  $('#doneAppearance').onclick=()=>dlg.close();
  $('#sealChoice').onchange=e=>{appearance.seal=e.target.value;applyAppearance(true);};
  $('#paperChoice').onchange=e=>{appearance.paper=e.target.value;applyAppearance(true);};
  $('#faceChoice').onchange=e=>{appearance.face=e.target.value;appearance.weight=400;applyAppearance(true);};
  $('#weightChoice').onchange=e=>{appearance.weight=+e.target.value;applyAppearance(true);};
  $('#sizeChoice').oninput=e=>setFont(+e.target.value);
  $('#fontUp').onclick=()=>setFont(appearance.size+2);
  $('#fontDown').onclick=()=>setFont(appearance.size-2);
  $('#resetAppearance').onclick=()=>{appearance=baseAppearance();applyAppearance(true);};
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
const openingBasmala=()=>QURAN[0].ayahs[0];
let PAGES=null,curPage=1;
const lsJ=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch(e){return d;}};
const surahStartPage=n=>{const p=PAGES.p;for(let i=0;i<604;i++){if(p[i][0]===n&&p[i][1]===1)return i+1;if(p[i][0]>n)return i;}return 604;};
const juzOfPage=p=>{let j=1;PAGES.juz.forEach((st,i)=>{if(st<=p)j=i+1;});return j;};
const hizbOfPage=p=>{let q=1;PAGES.hq.forEach((st,i)=>{if(st<=p)q=i+1;});return q;};
function pageSegments(p){
  const [s0,a0]=PAGES.p[p-1];const [s1,a1]=p<604?PAGES.p[p]:[115,1];
  const segs=[];let s=s0,a=a0;
  while(s<s1||(s===s1&&a<a1)){
    const last=QURAN[s-1].ayahs.length;
    const end=(s===s1)?a1-1:last;
    segs.push({s,from:a,to:end});
    s++;a=1;
  }
  return segs;
}
function renderSegments(segs){
  let html='';
  segs.forEach(g=>{
    const sr=QURAN[g.s-1];
    if(g.from===1){
      html+=`<div class="surah-banner" data-opening="${g.s}"><span class="surah-banner-stat">ترتيبها <b>${AR(g.s)}</b></span><h2>سورة ${sr.name}</h2><span class="surah-banner-stat">آياتها <b>${AR(sr.ayahs.length)}</b></span></div>`;
      if(g.s!==1&&g.s!==9)html+=`<div class="basmala-line">${tajOn?escText(openingBasmala()):readerWordMarkup(openingBasmala())}</div>`;
    }
    for(let i=g.from;i<=g.to;i++)html+=`<span class="verse-tap" role="button" tabindex="0" aria-haspopup="dialog" aria-label="تفسير الآية ${AR(i)} من سورة ${escText(sr.name)}" data-s="${g.s}" data-a="${i}">${verseMarkup(g.s,i,sr.ayahs[i-1])} <span class="ayah-num${i>=100?' ayah-num-wide':i>=10?' ayah-num-double':''}" aria-hidden="true"><span class="ayah-num-digit">${AR(i)}</span></span></span> `;
  });
  return {html,first:segs[0].s};
}
function installReadingMarkup(root,html){
  root.innerHTML=html;
  // The seal belongs with the final word. Move the existing nodes without
  // adding a joiner to the Quran text or changing optional Tajweed spans.
  for(const verse of root.querySelectorAll('.verse-tap')){
    const seal=verse.lastElementChild;
    const walker=document.createTreeWalker(verse,NodeFilter.SHOW_TEXT);
    const textNodes=[];
    for(let node;(node=walker.nextNode())&&!seal.contains(node);)textNodes.push(node);
    const text=textNodes.map(node=>node.data).join('');
    const tail=text.match(/\S+\s*$/u);
    if(!tail)continue;
    let offset=tail.index;
    for(const node of textNodes){
      if(offset>=node.length){offset-=node.length;continue;}
      const range=document.createRange();
      range.setStart(node,offset);range.setEndAfter(seal);
      const pair=document.createElement('span');pair.className='verse-end';
      pair.append(range.extractContents());verse.append(pair);
      break;
    }
  }
}
const isShortSurah=n=>Number.isInteger(n)&&n>=93&&n<=114;
function renderCurrentReading(){const n=state.surahPage;return renderSegments(n?[{s:n,from:1,to:QURAN[n-1].ayahs.length}]:pageSegments(curPage));}
function openPage(p,noScroll){
  p=Math.max(1,Math.min(604,p));if(!Number.isInteger(p))return;
  showReading(p,0,renderSegments(pageSegments(p)),noScroll);
}
function openSurah(n){
  if(!isShortSurah(n)){
    openPage(surahStartPage(n));
    const heading=$(`[data-opening="${n}"]`);
    if(heading&&heading!==$('#ayahText').firstElementChild)heading.scrollIntoView({block:'start',behavior:'instant'});
    return;
  }
  showReading(surahStartPage(n),n,renderSegments([{s:n,from:1,to:QURAN[n-1].ayahs.length}]));
}
function showReading(p,n,r,noScroll){
  setReaderTools(false);
  curPage=p;state.surahPage=n;state.surah=r.first;
  localStorage.setItem('lastPage',p);
  if(n)localStorage.setItem('lastShortSurah',n);else localStorage.removeItem('lastShortSurah');
  $('#surahListView').classList.add('hidden');$('#readView').classList.remove('hidden');
  document.body.classList.add('reading');
  const t=$('#ayahText');t.style.fontSize=state.fontSize+'px';installReadingMarkup(t,r.html);
  $('#pageSheet').classList.toggle('short-sheet',!!n);
  $('#pgJuz').textContent=`الجزء ${AR(juzOfPage(p))}`;
  $('#pgSurah').textContent=n?'عرض السورة':`سورة ${QURAN[r.first-1].name}`;
  $('#pgHizb').textContent=`الحزب ${AR(Math.ceil(hizbOfPage(p)/4))}`;
  $('#pageNum').textContent=n?'نهاية السورة':`﴿ ${AR(p)} ﴾`;
  updateMarkBtn();renderContinue();
  if(!noScroll)window.scrollTo({top:0,behavior:'instant'});
}
const marks=()=>lsJ('marks',[]);
const matchMark=x=>x.page===curPage&&(x.surah||0)===(state.surahPage||0);
function toggleMark(){
  let m=marks();const i=m.findIndex(matchMark);
  if(i>=0){m.splice(i,1);toast('أُزيلت العلامة');}
  else{const m0={page:curPage,t:Date.now()};if(state.surahPage)m0.surah=state.surahPage;m.push(m0);toast('حُفظت العلامة');}
  localStorage.setItem('marks',JSON.stringify(m));updateMarkBtn();renderMarks();
}
function updateMarkBtn(){const on=marks().some(matchMark);const b=$('#markBtn');b.classList.toggle('on',on);b.textContent=on?'✓ محفوظة':'علامة';}
let pageIndexData=null;
function latinDigits(s){return s.replace(/[٠-٩۰-۹]/g,d=>d.charCodeAt(0)&15);}
function renderPageIndex(input=''){
  if(!pageIndexData)pageIndexData=PAGES.p.map((_,i)=>pageSegments(i+1).filter(g=>g.from<=g.to).map(g=>QURAN[g.s-1]));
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
    const [s]=PAGES.p[p-1];
    const b=document.createElement('button');b.className='surah-item';
    b.innerHTML=`<span class="surah-num">${AR(i+1)}</span><span class="surah-name">الجزء ${AR(i+1)}</span><span class="surah-meta">${QURAN[s-1].name} · ص ${AR(p)}</span>`;
    b.onclick=()=>openPage(p);j.appendChild(b);
  });
  renderMarks();
}
function renderMarks(){
  const el=$('#marksList');if(!el)return;el.innerHTML='';
  const m=marks().sort((a,b)=>a.page-b.page);
  if(!m.length){el.innerHTML='<p class="hint">لا علامات بعد. افتح أي صفحة واضغط «🔖 علامة» لحفظ موضعك.</p>';return;}
  m.forEach(x=>{
    const n=isShortSurah(x.surah)?x.surah:0;
    const s=n||PAGES.p[x.page-1][0];
    const b=document.createElement('button');b.className='surah-item';
    b.innerHTML=`<span class="surah-num">🔖</span><span class="surah-name">${n?'سورة '+QURAN[n-1].name:'صفحة '+AR(x.page)}</span><span class="surah-meta">${n?'':QURAN[s-1].name+' · '}الجزء ${AR(juzOfPage(x.page))}</span>`;
    b.onclick=()=>n?openSurah(n):openPage(x.page);el.appendChild(b);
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

function renderContinue(){
  const p=+(localStorage.getItem('lastPage')||0);
  const w=$('#continueWrap');
  if(!Number.isInteger(p)||p<1||p>604||!PAGES){w.innerHTML='';return;}
  const n=+localStorage.getItem('lastShortSurah');
  const short=isShortSurah(n)&&surahStartPage(n)===p;
  const sn=QURAN[(short?n:PAGES.p[p-1][0])-1].name;
  w.innerHTML=`<button class="continue-card" id="continueBtn">
    <span class="cc-label">${short?'متابعة قراءة السورة':'متابعة القراءة · صفحة '+AR(p)}</span>
    <span class="cc-surah">سورة ${sn} ‹</span>
  </button>`;
  $('#continueBtn').onclick=()=>short?openSurah(n):openPage(p);
}
function renderAdhkarProgress(){
  document.querySelectorAll('.ac-progress').forEach(el=>{
    const cat=el.dataset.prog,list=ADHKAR[cat]||[],st=adhkarState(cat);
    const done=list.filter((d,i)=>(st[i]||0)>=d.count).length;
    el.textContent=done?`أنجزت ${AR(done)} من ${AR(list.length)}`:`${AR(list.length)} ذكرًا`;
  });
}

boot();
