/* Verse study for the unmodified Hafs printing plates. */
(()=>{
 const context=document.createElement('canvas').getContext('2d');
 const base='data/study/v1/', storeName='sakina-study-v1';
 const ref=n=>`سورة ${QURAN[Math.floor(n/1000)-1].name} · الآية ${AR(n%1000)}`;
 const verse=n=>QURAN[Math.floor(n/1000)-1]?.ayahs[n%1000-1];
 const surahFile=n=>`${pad3(Math.floor(n/1000))}.json.gz`;
 const absolute=name=>new URL(base+name,location.href).href;
 let paths=[],viewBox=[],selected=0,pick='',manifest,pack=null,queryEpoch=0,bookEpoch=0;
 let recent={}, glossary;
 const pending=new Map();
 const clean=s=>normT(s).replace(/[\p{M}ـ]/gu,'').replace(/[^\p{L}\s]/gu,' ').trim().replace(/\s+/g,' ');
 function getManifest(){
   return manifest||=(fetch(absolute('manifest.json')).then(async r=>{
     if(!r.ok)throw Error('Study manifest unavailable');
     const m=await r.json();const lists=Object.entries(m.files||{});
     if(m.version!==1||lists.length!==115||!m.files['words.json.gz']||m.bytes!==lists.reduce((n,[,v])=>n+v[0],0)||!lists.every(([name,[size,hash]])=>/^(?:\d{3}|words)\.json\.gz$/.test(name)&&Number.isInteger(size)&&size>0&&/^[a-f0-9]{64}$/.test(hash)))throw Error('Bad study manifest');
     return m;
   }).catch(e=>{manifest=null;throw e;}));
 }
 async function openCache(){try{return await caches.open(storeName);}catch(e){return null;}}
 async function checkedBytes(r,expected){
   if(!r.ok)throw Error('Study data unavailable');
   const bytes=await r.arrayBuffer();
   if(bytes.byteLength!==expected[0])throw Error('Incorrect study length');
   const digest=await crypto.subtle.digest('SHA-256',bytes);
   const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
   if(hash!==expected[1])throw Error('Incorrect study checksum');
   return bytes;
 }
 async function dataBytes(name,{signal,strictCache=false}={}){
   const m=await getManifest(),entry=m.files[name],url=absolute(name),c=await openCache();
   if(!entry)throw Error('Unknown study section');
   if(!c&&strictCache)throw Error('Study cache unavailable');
   if(signal?.aborted)throw new DOMException('Aborted','AbortError');
   const hit=await c?.match(url);
   if(hit){try{return await checkedBytes(hit,entry);}catch(e){await c.delete(url);}}
   if(!navigator.onLine&&location.origin!=='https://appassets.androidplatform.net')throw Error('Not saved offline');
   const bytes=await checkedBytes(await fetch(url,{cache:'no-store',signal}),entry);
   if(c){try{await c.put(url,new Response(bytes,{headers:{'Content-Type':'application/gzip'}}));}catch(e){if(strictCache)throw e;}}
   return bytes;
 }
 function getData(name){
   if(name==='words.json.gz'&&glossary)return Promise.resolve(glossary);
   if(recent.name===name)return Promise.resolve(recent.body);
   if(!pending.has(name))pending.set(name,(async()=>{
     const bytes=await dataBytes(name);
     const body=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
     if(name==='words.json.gz')glossary=body.map(([n,t,g])=>({n,t,g,key:clean(t)}));
     else recent={name,body};
     return name==='words.json.gz'?glossary:body;
   })().finally(()=>pending.delete(name)));
   return pending.get(name);
 }
 function source(host,label,url){
   const a=document.createElement('a');a.href=url;a.textContent=label;a.target='_blank';a.rel='noopener noreferrer';a.className='study-source-link';host.append(a);
 }
 const dataError=()=>navigator.onLine?'تعذّر تحميل البيانات. أغلق اللوحة وحاول مجددًا.':'هذا المحتوى غير محفوظ على الجهاز. نزّل حزمة الدراسة عندما يتوفر اتصال.';
 function setPick(v){pick=v;document.body.classList.toggle('print-study-pick',!!v);$('#printStudyPick').setAttribute('aria-pressed',String(v==='study'));$('#printAudioPick').setAttribute('aria-pressed',String(v==='audio'));appHistory.changed();}
 window.printStudyReset=()=>setPick('');
 window.readPrintPick=()=>pick;
 window.restorePrintPick=value=>{if(value!==pick)setPick(value);};
 window.printStudyClear=()=>{paths=[];viewBox=[];setPick('');window.printHighlightVerse(0);};
 window.printStudyMap=source=>{
   const svg=new DOMParser().parseFromString(source,'image/svg+xml').documentElement;
   viewBox=(svg.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
   if(viewBox.length!==4||!viewBox.every(Number.isFinite)||viewBox[2]<=0||viewBox[3]<=0){viewBox=[];paths=[];return;}
   $('#printSelection').setAttribute('viewBox',viewBox.join(' '));
   paths=[...svg.querySelectorAll('path.ayahPolygon')].filter(e=>/^\d{6}$/.test(e.getAttribute('number')||'')&&verse(+e.getAttribute('number'))&&/^[MLZ\d\s.,-]+$/i.test(e.getAttribute('d')||'')).map(e=>{const d=e.getAttribute('d');return {n:+e.getAttribute('number'),p:new Path2D(d),d};});
 };
 window.printHighlightVerse=(n,playing=false,reveal=false)=>{
   const hit=paths.find(x=>x.n===n),svg=$('#printSelection'),path=$('#printSelectionPath');
   path.setAttribute('d',hit?.d||'');svg.classList.toggle('is-playing',!!hit&&playing);
   if(hit&&reveal){const rect=path.getBoundingClientRect(),bar=$('#printAudioBar').getBoundingClientRect();if(rect.bottom>bar.top-12||rect.top<16)window.scrollBy(0,rect.top-innerHeight/3);}
   return !!hit;
 };
 window.printStudySelect=(x,y)=>{
   if(!pick||!paths.length||viewBox.length!==4)return false;
   const r=$('#printArtwork').getBoundingClientRect();
   if(!r.width||!r.height||x<r.left||x>r.right||y<r.top||y>r.bottom)return false;
   const [l,t,w,h]=viewBox;
   const match=paths.find(({p})=>context.isPointInPath(p,l+(x-r.left)*w/r.width,t+(y-r.top)*h/r.height));
   if(!match){toast('المس نص الآية مباشرة');return true;}
   if(pick==='audio'){const notice=$('#toast');if(notice.textContent==='المس الآية التي تريد سماعها')notice.classList.add('hidden');window.printVersePlay?.(match.n);return true;}
   setPick('');openVerse(match.n);return true;
 };
 async function renderBook(book){
   const n=selected,current=++bookEpoch,body=$('#previewExplanation'),credit=$('#previewStudyCredit');
   $('#previewBooks').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.book===book)));
   body.textContent='جارٍ تحميل التفسير…';credit.replaceChildren();
   try{
     const item=await getData(surahFile(n));
     if(current!==bookEpoch)return;
     const a=n%1000;
     $('#previewAsbab').classList.toggle('hidden',!item.asbab[a]);
     if(book==='asbab'){
       body.textContent=item.asbab[a]?.join('\n\n')||'لا تعرض هذه النسخة رواية للآية في مصدر الواحدي.';
       credit.textContent='من كتاب أسباب النزول للواحدي. عرض الرواية لا يعني الحكم بصحتها. المصدر: ';
       source(credit,'الموسوعة القرآنية، 2026-12-16','https://quranpedia.net/book/2919');
     }else{
       const rows=item[book];let i=a-1;
       for(let step=0;typeof rows[i]==='number'&&step<rows.length;step++)i=rows[i];
       body.textContent=rows[i]||'لا يوجد نص تفسير مستقل لهذه الآية في المصدر.';
       credit.textContent='المصدر: ';source(credit,'مركز تفسير للدراسات القرآنية','https://huggingface.co/datasets/tafsircenter/tafsir-mcp-data');
       credit.append(' · ');source(credit,'CC BY 4.0','https://creativecommons.org/licenses/by/4.0/');
     }
   }catch(e){if(current===bookEpoch)body.textContent=dataError();}
 }
 function openVerse(n){
   if(!verse(n))return;
   window.printVerseAudioStop?.();window.printHighlightVerse(n);
   selected=n;const id=`${Math.floor(n/1000)}:${n%1000}`;$('#learnCurrentAyah').href=`learn/hub.html#teacher?ayah=${id}`;$('#learnCurrentAyah').hidden=false;$('#printReflectSelected').href=`learn/hub.html#notes?ayah=${id}`;$('#previewVerseRef').textContent=ref(n);$('#previewVerse').textContent=verse(n);
   $('#previewAsbab').classList.add('hidden');$('#printStudyDialog').showModal();renderBook('m');
 }
 async function renderWords(){
   const current=++queryEpoch, query=clean($('#previewWordQuery').value),host=$('#previewWordsResults');host.replaceChildren();
   if(!query)return;
   host.textContent='جارٍ البحث…';
   try{
     const data=await getData('words.json.gz');if(current!==queryEpoch)return;
     const rank=x=>x.key===query?1:x.key.split(' ').includes(query)?2:x.key.startsWith(query)?3:x.key.includes(query)?4:0;
     const matches=data.map(x=>[rank(x),x]).filter(([r])=>r).sort((a,b)=>a[0]-b[0]);
     host.replaceChildren();
     if(!matches.length){host.textContent='لم يُعثر على هذا اللفظ في التبيان. جرّب كلمة أخرى.';return;}
     for(const [,item] of matches.slice(0,40)){
       const e=document.createElement('div');e.className='preview-word-hit';
       const word=document.createElement('strong');word.textContent=item.t+' · ';
       const place=document.createElement('small');place.textContent=ref(item.n);
       e.append(word,document.createTextNode(item.g),place);host.appendChild(e);
     }
     if(matches.length>40){const more=document.createElement('p');more.className='hint';more.textContent='عُرضت أول ٤٠ نتيجة. اكتب كلمة أدق لتضييق البحث.';host.appendChild(more);}
   }catch(e){if(current===queryEpoch)host.textContent=dataError();}
 }
 async function packState(note=''){
   const status=$('#studyPackStatus'),start=$('#studyPackStart'),stop=$('#studyPackStop'),progress=$('#studyPackProgress');
   try{
     const m=await getManifest(),c=await openCache(),names=new Set((await c?.keys()||[]).map(x=>x.url));
     const all=Object.keys(m.files), saved=all.filter(n=>names.has(absolute(n))).length;
     progress.max=all.length;progress.value=saved;
     start.disabled=!navigator.onLine||!c||!!pack||saved===all.length;
     start.textContent=saved===all.length?'الحزمة محفوظة ✓':saved?'متابعة تنزيل الحزمة':'تنزيل الحزمة';
     stop.classList.toggle('hidden',!pack);
     const mb=(m.bytes/1e6).toLocaleString('ar-EG',{maximumFractionDigits:1});
     status.textContent=note||(saved===all.length?'التفاسير ومعاني الكلمات جاهزة دون إنترنت.':!c?'الحفظ غير متاح في هذا المتصفح.':`حجم الحزمة ${mb} م.ب. · تم حفظ ${AR(saved)} من ${AR(all.length)} ملفات.`);
   }catch(e){start.disabled=true;status.textContent=dataError();}
 }
 async function savePack(){
   if(pack||!navigator.onLine)return;
   const work=new AbortController(),signal=work.signal;pack=work;
   $('#studyPackStart').disabled=true;$('#studyPackStop').classList.remove('hidden');
   let note='',done=0;
   try{
     const m=await getManifest(),c=await openCache();if(!c)throw Error('Cache unavailable');
     const files=Object.keys(m.files),names=new Set((await c.keys()).map(x=>x.url));
     const queue=files.filter(n=>!names.has(absolute(n)));done=files.length-queue.length;
     let cursor=0,fail;
     const mark=()=>{$('#studyPackProgress').value=done;$('#studyPackStatus').textContent=`جارٍ تنزيل حزمة الدراسة: ${AR(done)} من ${AR(files.length)} ملفات.`;};mark();
     await Promise.all(Array.from({length:4},async()=>{
       while(!signal.aborted&&!fail&&cursor<queue.length){
         const next=queue[cursor++];
         try{await dataBytes(next,{signal,strictCache:true});done++;mark();}
         catch(e){fail ||= e;}
       }
     }));
     if(signal.aborted)note='توقف التنزيل. يمكنك متابعته لاحقًا.';
     else if(fail)throw fail;
   }catch(e){note=e.name==='QuotaExceededError'?'المساحة لا تكفي لتنزيل حزمة الدراسة.':'لم يكتمل التنزيل. تحقق من الاتصال واضغط متابعة.';}
   finally{pack=null;packState(note);}
 }
 window.addEventListener('DOMContentLoaded',()=>{
   $('#printStudyPick').onclick=()=>{
     if(!paths.length){toast('افتح صفحة محفوظة أو متاحة أولًا.');return;}
     setPick('study');window.hidePrintTools?.();toast('المس الآية التي تريد تفسيرها');
   };
   $('#printAudioPick').onclick=()=>{
     if(!paths.length||!window.printVersePlay){toast('افتح صفحة متاحة أولًا ثم جرّب مجددًا.');return;}
     setPick('audio');window.hidePrintTools?.();toast('المس الآية التي تريد سماعها');
   };
   $('#printPlaySelected').onclick=()=>{if(!selected||!window.printVersePlay)return;$('#printStudyDialog').close();window.printVersePlay(selected);};
   $('#printStudyList').onclick=()=>{
     const picker=$('#printStudyPicker'),host=$('#printStudyVerseChoices');host.replaceChildren();
     window.hidePrintTools?.();setPick('');
     for(const n of new Set(paths.map(p=>p.n))){
       const b=document.createElement('button');b.type='button';b.className='surah-item';
       const label=document.createElement('small');label.textContent=ref(n);
       const verse=document.createElement('span');verse.className='surah-name';verse.textContent=QURAN[Math.floor(n/1000)-1].ayahs[n%1000-1];
       b.append(label,verse);b.onclick=()=>{picker.close();openVerse(n);};host.appendChild(b);
     }
     if(!paths.length)host.textContent='افتح صفحة مطبوعة متاحة أولًا.';
     picker.showModal();
   };
   function words(){const d=$('#printWordsDialog');window.hidePrintTools?.();d.showModal();$('#previewWordQuery').focus();}
   $('#printWords').onclick=$('#indexWords').onclick=words;
   $('#previewWordQuery').oninput=renderWords;
   const openPack=()=>{if($('#printDownloadDialog').open)$('#printDownloadDialog').close();$('#studyPackDialog').showModal();packState();};
   $('#openStudyPack').onclick=$('#aboutStudyPack').onclick=openPack;
   $('#studyPackStart').onclick=savePack;$('#studyPackStop').onclick=()=>pack?.abort();
   window.addEventListener('online',()=>{if($('#studyPackDialog').open&&!pack)packState();});
   window.addEventListener('offline',()=>{if($('#studyPackDialog').open&&!pack)packState();});
   $('#previewBooks').onclick=e=>{const book=e.target.closest('[data-book]')?.dataset.book;if(book)renderBook(book);};
   for(const id of ['printStudyDialog','printWordsDialog','printStudyPicker','studyPackDialog'])$('#'+id+' .close-sheet').onclick=()=>$('#'+id).close();
   document.addEventListener('keydown',e=>{if(e.key==='Escape')setPick('');});
 });
})();
