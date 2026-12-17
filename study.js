/* Verse commentary and the AlQuran Cloud colour key. */
const BOOKS=[
  ['moyassar','الميسّر',0],['saadi','السعدي',0],['baghawy','البغوي',3.5],
  ['katheer','ابن كثير',5.4],['tabary','الطبري',8.9]
];
const RULES={
  h:['همزة الوصل','#696969'],s:['حرف لا يُنطق','#696969'],l:['لام شمسية','#696969'],
  n:['مد طبيعي','#235fa6'],p:['مد جائز','#463aca'],m:['مد لازم','#21136e'],
  o:['مد واجب','#2348b7'],q:['قلقلة','#bf1a27'],c:['إخفاء شفوي','#ab217e'],
  f:['إخفاء حقيقي','#791889'],w:['إدغام شفوي','#4b6d00'],i:['إقلاب','#006887'],
  a:['إدغام بغنة','#00755f'],u:['إدغام بغير غنة','#167129'],
  d:['إدغام متجانسين','#696969'],b:['إدغام متقاربين','#696969'],g:['غنة','#a94b00']
};
let tajOn=localStorage.getItem('tajOn')==='1',tajData=null,tajLoad=null;
let selected=null,bookId=localStorage.getItem('tafsirBook')||BOOKS[0][0],showSeq=0,focusVerse=null;
const booksInMemory=new Map(),downloadsInProgress=new Map();
const tafsirCache='sakina-tafsir-downloads-v1';
const bookUrl=book=>new URL(`data/tafsir/${book[0]}.json${book[2]?'.gz':''}`,document.baseURI).href;
const escText=t=>t.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const arabicDecimal=n=>n.toLocaleString('ar-EG',{minimumFractionDigits:1,maximumFractionDigits:1});
// Apply a colour class to the original token (including all attached marks).
const readerWordSet=new Set(['الله','إله','رب']);
const readerSuffixedDivine=/^(?:رب|إله)(?:[يى]|نا|ك|كما|كم|كن|ه|ها|هما|هم|هن)$/u;
// These are references to a person, an idol or desire, not the divine name.
// Leave the ambiguous second occurrence in Yusuf 12:42 uncoloured too.
const readerSuffixExceptions=new Map([
  ['12:41',new Set(['ربه'])],['12:42',new Set(['ربك','ربه'])],['12:50',new Set(['ربك'])],
  ['20:88',new Set(['إلهكم'])],['20:97',new Set(['إلهك'])],['25:43',new Set(['إلهه'])],
  ['45:23',new Set(['إلهه'])],['79:24',new Set(['ربكم'])]
]);
function readerWordMarkup(text,s,a){
  const exceptions=s&&a?readerSuffixExceptions.get(`${s}:${a}`):null;
  return text.split(/(\s+)/).map(token=>{
    const key=token.replace(/[\p{M}ـۥۦ]/gu,'').replace(/ٱ/g,'ا');
    return (readerWordSet.has(key)||readerSuffixedDivine.test(key)&&!exceptions?.has(key))?`<span class="reader-word-accent">${escText(token)}</span>`:escText(token);
  }).join('');
}
const tajTag=/\[([hslnpmqocfwiaudbg])(?::\d+)?\[|\]/g;
function verseMarkup(s,a,plain){
  if(!tajOn)return readerWordMarkup(plain,s,a);
  const marked=tajData?.[s-1]?.[a-1];
  // Preserve the separately sourced, optional Tajweed edition as before.
  if(!marked)return escText(plain);
  let out='',pos=0;
  for(const m of marked.matchAll(tajTag)){
    out+=escText(marked.slice(pos,m.index));
    out+=m[1]?`<span style="color:${RULES[m[1]][1]}">`:'</span>';
    pos=m.index+m[0].length;
  }
  return out+escText(marked.slice(pos));
}
async function fetchStudyData(url){
  const r=await fetch(url);
  if(!r.ok)throw new Error(`HTTP ${r.status}`);
  return r.json();
}
function markSelected(){
  document.querySelectorAll('#ayahText .verse-selected').forEach(e=>e.classList.remove('verse-selected'));
  if(selected)$(`#ayahText [data-s="${selected.s}"][data-a="${selected.a}"]`)?.classList.add('verse-selected');
}
async function updateTajweed(){
  const btn=$('#tajToggle');
  btn.setAttribute('aria-pressed',String(tajOn));
  if(tajOn&&!tajData){
    btn.setAttribute('aria-busy','true');
    try{tajLoad??=fetchStudyData('data/tajweed.json');tajData=await tajLoad;}
    catch(e){tajLoad=null;tajOn=false;localStorage.setItem('tajOn','0');toast('لم تُحمّل ألوان التجويد بعد. أعد المحاولة عند الاتصال.');}
    finally{btn.removeAttribute('aria-busy');}
  }
  btn.setAttribute('aria-pressed',String(tajOn));
  updateReaderToolsHint();
  if(!$('#readView').classList.contains('hidden')){
    installReadingMarkup($('#ayahText'),renderCurrentReading().html);
    markSelected();
  }
}
function selectVerse(s,a){
  selected={s,a};
  const inReading=state.surahPage===s||!state.surahPage&&pageSegments(curPage).some(g=>g.s===s&&a>=g.from&&a<=g.to);
  if(!inReading&&state.surahPage&&isShortSurah(s))openSurah(s);
  else if(!inReading){
    const i=PAGES.p.findIndex(([sn,an])=>sn>s||(sn===s&&an>a));
    openPage(i<0?604:i);
  }
  markSelected();
  renderTafsir();
}
function moveVerse(delta){
  if(!selected)return;
  let {s,a}=selected;a+=delta;
  if(a<1&&s>1){s--;a=QURAN[s-1].ayahs.length;}
  if(a>QURAN[s-1].ayahs.length&&s<QURAN.length){s++;a=1;}
  if(a>0&&a<=QURAN[s-1].ayahs.length)selectVerse(s,a);
}
async function decodeBook(book,r){
  if(!r.ok)throw new Error(`HTTP ${r.status}`);
  if(!book[2])return r.json();
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
}
function storeStudyBook(id,data){
  if(!Array.isArray(data)||data.length!==QURAN.length||data.some((x,i)=>!Array.isArray(x)||x.length!==QURAN[i].ayahs.length))throw new Error('unexpected commentary file');
  booksInMemory.set(id,data);
  // Keep the small built-ins, but hold only one of the larger books in memory.
  if(BOOKS.find(x=>x[0]===id)[2])for(const [other,,size] of BOOKS)if(size&&other!==id)booksInMemory.delete(other);
  return data;
}
function studyNote(text,action,handler){
  const el=$('#studyText');el.textContent='';
  const card=document.createElement('div');card.className='study-note';
  const p=document.createElement('p');p.textContent=text;card.append(p);
  if(action){const b=document.createElement('button');b.className='btn';b.textContent=action;b.onclick=handler;card.append(b);}
  el.append(card);
}
async function downloadBook(book){
  if(downloadsInProgress.has(book[0]))return;
  const task=(async()=>{
    const r=await fetch(bookUrl(book));
    if(!r.ok)throw new Error(`HTTP ${r.status}`);
    // Finish the download before unzipping. Save only a file that passed validation.
    const blob=await r.blob();
    const data=await decodeBook(book,new Response(blob));
    const cache=await caches.open(tafsirCache);
    await cache.put(bookUrl(book),new Response(blob,{headers:{'Content-Type':'application/gzip'}}));
    return storeStudyBook(book[0],data);
  })();
  downloadsInProgress.set(book[0],task);
  studyNote(`جارٍ تنزيل تفسير ${book[1]}…`);
  try{await task;downloadsInProgress.delete(book[0]);if(bookId===book[0]&&$('#tafsirDialog').open)renderTafsir();}
  catch(e){downloadsInProgress.delete(book[0]);if(bookId===book[0]&&$('#tafsirDialog').open)studyNote('تعذّر تنزيل الكتاب. تحقق من الاتصال ومساحة التخزين، ثم أعد المحاولة.','إعادة التنزيل',()=>downloadBook(book));}
}
async function renderTafsir(){
  const seq=++showSeq;const {s,a}=selected;
  const book=BOOKS.find(x=>x[0]===bookId)||BOOKS[0];bookId=book[0];
  $('#studyPlace').textContent=`سورة ${QURAN[s-1].name} · الآية ${AR(a)}`;
  $('#studyVerse').textContent=QURAN[s-1].ayahs[a-1];
  $('#studyPrev').disabled=s===1&&a===1;
  $('#studyNext').disabled=s===114&&a===QURAN[113].ayahs.length;
  $('#studyBody').scrollTop=0;
  document.querySelectorAll('.book-chip').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.book===book[0])));
  studyNote(`جارٍ فتح تفسير ${book[1]}…`);
  let data=booksInMemory.get(book[0]);
  const current=()=>seq===showSeq&&$('#tafsirDialog').open;
  try{
    if(!data){
      if(book[2]){
        if(!window.DecompressionStream||!window.caches){
          if(current())studyNote('هذا المتصفح لا يدعم تنزيل هذا الكتاب. جرّب متصفحًا حديثًا.');return;
        }
        if(downloadsInProgress.has(book[0])){
          if(current())studyNote(`جارٍ تنزيل تفسير ${book[1]}…`);return;
        }
        const hit=await caches.open(tafsirCache).then(c=>c.match(bookUrl(book)));
        if(!hit){
          if(current())studyNote(`نزّل الكتاب مرة واحدة لقراءته دون إنترنت. حجم التنزيل نحو ${arabicDecimal(book[2])} م.ب.`,'تنزيل الكتاب',()=>downloadBook(book));
          return;
        }
        data=await decodeBook(book,hit);
      }else data=await fetchStudyData(bookUrl(book));
      if(!current())return;
      storeStudyBook(book[0],data);
    }
    if(!current())return;
    const surah=data[s-1];let text=surah[a-1];
    while(typeof text==='number')text=surah[text];
    if(text)$('#studyText').textContent=text;
    else studyNote('لا يوجد نص مستقل لهذه الآية في النسخة المصدرية لهذا التفسير.');
  }catch(e){if(current())studyNote('تعذّر فتح التفسير. أعد المحاولة عند الاتصال بالإنترنت.','إعادة المحاولة',renderTafsir);}
}
function bindStudy(){
  const verses=$('#ayahText'),dialog=$('#tafsirDialog');
  function open(e){
    const target=e.target.closest('.verse-tap');if(!target||Date.now()<(state.ignoreVerseUntil||0))return;
    focusVerse=target;
    dialog.showModal();selectVerse(+target.dataset.s,+target.dataset.a);
  }
  verses.addEventListener('click',e=>{
    if(!state.pickVerse||Date.now()<(state.ignoreVerseUntil||0)||!e.target.closest('.verse-tap')||!window.getSelection()?.isCollapsed)return;
    e.stopPropagation();setReaderTools(false);open(e);
  });
  verses.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(e);}});
  for(const [id,name] of BOOKS){
    const b=document.createElement('button');b.className='book-chip';b.dataset.book=id;b.textContent=name;
    b.onclick=()=>{bookId=id;localStorage.setItem('tafsirBook',id);renderTafsir();};$('#studyBooks').append(b);
  }
  $('#studyPrev').onclick=()=>moveVerse(-1);$('#studyNext').onclick=()=>moveVerse(1);
  dialog.addEventListener('close',()=>{
    selected=null;showSeq++;markSelected();
    (focusVerse?.isConnected?focusVerse:$('#readerToolsKey')).focus({preventScroll:true});
  });
  for(const dlg of document.querySelectorAll('.study-dialog')){
    dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close();});
    dlg.addEventListener('close',()=>{if(!document.querySelector('.study-dialog[open]'))document.body.classList.remove('sheet-open');});
    dlg.querySelector('.close-sheet').onclick=()=>dlg.close();
  }
  for(const [name,color] of Object.values(RULES)){
    const li=document.createElement('li'),dot=document.createElement('span');dot.style.background=color;li.append(dot,name);$('#ruleList').append(li);
  }
  $('#tajToggle').setAttribute('aria-pressed',String(tajOn));
  $('#tajToggle').onclick=()=>{tajOn=!tajOn;localStorage.setItem('tajOn',tajOn?'1':'0');updateTajweed();};
  $('#tajKey').onclick=()=>$('#tajDialog').showModal();
  for(const dlg of document.querySelectorAll('.study-dialog'))new MutationObserver(()=>{if(dlg.open)document.body.classList.add('sheet-open');}).observe(dlg,{attributes:true,attributeFilter:['open']});
  if(tajOn)updateTajweed();
}
