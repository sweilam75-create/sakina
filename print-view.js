/* A zoomable rendering of the unmodified Hafs printing plates, separate from flexible text. */
(() => {
  const BASE='data/print/hafs-v1_1_1/', STORE='sakina-print-hafs-v1_1_1', LAST='sakinaLastPrintedPage', PAUSE='sakinaPrintAutoPaused';
  let manifestPromise, renderId=0, pack, single, page=1, zoom=1, shownPage=0, currentPageBytes=null, endMatter=0, warmTimer;
  const prepared=new Map();
  const inView=()=>state.tab==='tab-mushaf'&&!$('#printView').classList.contains('hidden');
  const scale=()=>window.visualViewport?.scale||1;
  const file=p=>new URL(`${BASE}${pad3(p)}.svg.gz`,location.href).href;
  const cancel=()=>new DOMException('Canceled','AbortError');
  const abortIf=signal=>{if(signal?.aborted)throw cancel();};
  async function getManifest(){
    if(!manifestPromise)manifestPromise=fetch(`${BASE}manifest.json`).then(async r=>{
      if(!r.ok)throw Error('Print manifest unavailable');
      const m=await r.json();
      if(m.release!=='v1.1.1'||m.pages?.length!==604||m.starts?.length!==604||m.starts[0]!==1001||!m.starts.every((v,i)=>Number.isInteger(v)&&(!i||v>m.starts[i-1]))||!m.pages.every(x=>/^[0-9a-f]{64}$/.test(x[0])&&Number.isInteger(x[1])&&x[1]>0)||m.bytes!==m.pages.reduce((n,x)=>n+x[1],0))throw Error('Invalid print manifest');
      return m;
    }).catch(e=>{manifestPromise=null;throw e;});
    return manifestPromise;
  }
  async function verifiedPage(response, ref){
    if(!response.ok)throw Error('Page unavailable');
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength!==ref[1])throw Error('Incomplete print page');
    const decompressed=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',decompressed)),n=>n.toString(16).padStart(2,'0')).join('');
    if(hash!==ref[0])throw Error('Print checksum mismatch');
    return {bytes, svg:new Blob([decompressed],{type:'image/svg+xml'})};
  }
  async function readLegacyPage(p,signal,{savedOnly=false}={}){
    const m=await getManifest(), ref=m.pages[p-1], url=file(p);
    abortIf(signal);
    let store;
    try{store=await caches.open(STORE);}catch(e){}
    const hit=await store?.match(url);
    if(hit){try{return await verifiedPage(hit,ref);}catch(e){if(!savedOnly)await store.delete(url);}}
    abortIf(signal);
    if(savedOnly)throw Error('No previously saved page');
    // The Android wrapper serves its packaged resources at this HTTPS origin even in airplane mode.
    if(!navigator.onLine&&location.origin!=='https://appassets.androidplatform.net')throw Error('Page not saved offline');
    return verifiedPage(await fetch(url,{signal,cache:'no-store'}),ref);
  }
  const warmCacheOnly=()=>location.origin!=='https://appassets.androidplatform.net'&&!navigator.onLine;
  async function readPage(p,signal,{warm=false,cachedOnly=false}={}){
    try{return await window.privatePrint1441.obtain(p,{signal,savedOnly:cachedOnly,priority:warm?'low':'auto'});}
    catch(error){
      abortIf(signal);
      // Some browsers stay "online" when there is no route to the host.
      if(navigator.onLine&&!cachedOnly&&!(error instanceof TypeError))throw error;
      try{return await readLegacyPage(p,signal,{savedOnly:true});}catch(e){throw error;}
    }
  }
  const formattedSize=bytes=>`${(bytes/1e6).toLocaleString('ar-EG',{maximumFractionDigits:1})} م.ب`;
  function setTools(show){
    $('#printTools').classList.toggle('hidden',!show);
    $('#printToolsKey').setAttribute('aria-expanded',String(show));
  }
  window.hidePrintTools=()=>setTools(false);
  function setZoom(value){
    zoom=Math.max(1,Math.min(3,value));
    $('#printSheet').style.setProperty('--print-zoom',zoom);
    $('#printSheet').classList.toggle('is-zoomed',zoom>1);
    $('#printZoomOut').disabled=zoom===1;$('#printZoomReset').disabled=zoom===1;$('#printZoomIn').disabled=zoom===3;
    $('#printGestureHint').textContent=zoom===1?'اسحب للتقليب، وكبّر بإصبعين. المس الصفحة لإخفاء الأدوات.':'حرّك الصفحة أفقيًا وهي مكبّرة. اختر ملء العرض لتعود للتقليب.';
    if(zoom===1)$('#printZoomViewport').scrollLeft=0;
  }
  // An opt-in saved page stays saved; preloading neighbours uses RAM only.
  // Keep the current, next and previous images decoded, plus one already
  // decoded trailing page for a quick reversal. Abort obsolete loads.
  function discard(p,entry){
    entry.controller.abort();if(entry.url)URL.revokeObjectURL(entry.url);
    prepared.delete(p);
  }
  function prune(wanted){for(const [p,entry] of prepared)if(!wanted.includes(p))discard(p,entry);}
  function prepare(p,warm=false){
    const prior=prepared.get(p);
    if(prior){
      // A previously warmed fallback must not outlive recovery of the connection.
      if(!warm&&navigator.onLine&&prior.warm&&(prior.value?!prior.value.printed1441:prior.cachedOnly))discard(p,prior);
      else return prior;
    }
    const controller=new AbortController(),entry={controller,warm,cachedOnly:warm&&warmCacheOnly(),url:'',value:null};
    const signal=controller.signal;prepared.set(p,entry);
    entry.promise=(async()=>{
      const verified=await readPage(p,signal,{warm,cachedOnly:entry.cachedOnly});abortIf(signal);
      const image=new Image();image.id='printArtwork';image.className='print-artwork';image.draggable=false;
      image.alt=`الصفحة ${AR(p)} من مصحف المدينة النبوية برواية حفص عن عاصم`;
      entry.url=URL.createObjectURL(verified.svg);image.src=entry.url;
      const [source]=await Promise.all([verified.source||verified.svg.text(),image.decode()]);abortIf(signal);
      return entry.value={image,source,bytes:verified.bytes,printed1441:verified.printed1441};
    })().catch(error=>{if(prepared.get(p)===entry)discard(p,entry);throw error;});
    entry.promise.catch(()=>{});return entry;
  }
  function trail(p,direction){
    const trailing=p-2*direction;
    return prepared.get(trailing)?.value?trailing:0;
  }
  function warmAround(p,direction){
    clearTimeout(warmTimer);
    if(document.hidden||(navigator.onLine&&navigator.connection?.saveData))return;
    warmTimer=setTimeout(async()=>{
      const relevant=()=>p===shownPage&&p===page&&inView()&&!endMatter&&!document.hidden;
      if(!relevant())return;
      // Favour the current reading direction on a slow link. Don't make one
      // page wait for both images to compete for the same bandwidth.
      const likely=p+direction,other=p-direction;
      try{if(likely>=1&&likely<=604)await prepare(likely,true).promise;}catch(e){}
      if(relevant()&&other>=1&&other<=604)prepare(other,true);
    },65);
  }
  // Automatic offline preparation. Pages are stored as they are read, then the pages ahead are
  // filled in quietly while the reader stays connected, so nothing has to be downloaded by hand.
  const AUTO_METERED_LIMIT=20;
  let autoFill=null,autoFillStop=false,autoFillSaved=0,autoQuotaNoted=false,autoCompleteNoted=false;
  const autoMetered=()=>{const t=navigator.connection?.type;return !(t==='wifi'||t==='ethernet');};
  const autoReady=()=>navigator.onLine&&!navigator.connection?.saveData&&!autoFillStop;
  async function autoStore(pages){
    const api=window.privatePrint1441;if(!api?.autoSave||!autoReady())return 0;
    try{
      const result=await api.autoSave(pages);
      autoFillSaved+=result?.saved||0;
      if(result?.saved){window.printRefreshSavedCount?.();if(!autoQuotaNoted)autoNoteSaved();}
      return result?.checked||0;
    }catch(e){
      if(e.name==='QuotaExceededError'){autoFillStop=true;if(!autoQuotaNoted){autoQuotaNoted=true;toast('المساحة على الجهاز لا تكفي لحفظ المزيد من الصفحات.');}}
      return 0;
    }
  }
  let autoHintShown=false;
  function autoNoteSaved(){
    if(autoHintShown||!inView()||endMatter||document.hidden)return;
    const note=$('#printEditionStatus');
    if(!note||!note.classList.contains('hidden'))return;
    autoHintShown=true;
    note.textContent='تُحفظ الصفحات تلقائيًا للقراءة دون إنترنت وأنت متصل.';
    note.classList.remove('hidden');
    setTimeout(()=>{if(note.textContent.startsWith('تُحفظ الصفحات تلقائيًا')){note.textContent='';note.classList.add('hidden');}},6000);
  }
  function autoPrepare(p,direction){
    if(!autoReady())return;
    const ahead=[p+direction,p+2*direction].filter(v=>v>=1&&v<=604);
    autoStore([p,...ahead]).then(checked=>{if(checked)fillMushaf(p,direction);}).catch(()=>{});
  }
  // Fill the whole Mushaf, not just the neighbourhood of the reading position: first the pages
  // ahead of the reader, then wrap around and cover the pages before it. Pages already stored are
  // skipped, so closing and reopening the app simply continues from what is left.
  function fillMushaf(from,direction){
    if(autoFill||!autoReady()||!inView()||document.hidden)return;
    autoFill=(async()=>{
      let saved=new Set();
      try{saved=new Set((await window.privatePrint1441.inventory()).saved);}catch(e){}
      const order=[];
      for(let p=from;p>=1&&p<=604;p+=direction)if(!saved.has(p))order.push(p);
      for(let p=direction>0?1:604;p>=1&&p<=604&&p!==from;p+=direction)if(!saved.has(p))order.push(p);
      let i=0;
      while(i<order.length&&autoReady()&&inView()&&!document.hidden){
        if(autoMetered()&&autoFillSaved>=AUTO_METERED_LIMIT)break;
        // Never compete with the page the reader is opening.
        if($('#printSheet').hasAttribute('aria-busy')){await new Promise(r=>setTimeout(r,700));continue;}
        const batch=order.slice(i,i+2);i+=batch.length;
        const checked=await autoStore(batch);
        if(checked<batch.length)break;
        await new Promise(r=>setTimeout(r,1600));
      }
      try{
        const {saved:have}=await window.privatePrint1441.inventory();
        if(have.length>=604&&!autoCompleteNoted){autoCompleteNoted=true;toast('جميع صفحات المصحف جاهزة دون إنترنت.');}
      }catch(e){}
      window.printRefreshSavedCount?.();
    })().finally(()=>{autoFill=null;});
  }
  function clearImage(){
    window.printStudyClear?.();$('#printZoomViewport').classList.add('hidden');
    const art=$('#printArtwork');art.classList.add('hidden');
    if(prepared.get(shownPage)?.value?.image!==art)art.removeAttribute('src');
    shownPage=0;currentPageBytes=null;$('#printSheet').removeAttribute('aria-busy');
  }
  function closeImages(){clearTimeout(warmTimer);prune([]);clearImage();}
  async function showPage(p,{reset=true,keepAudio=false}={}){
    if(!Number.isInteger(p)||p<1||p>604)return;
    if(!keepAudio)window.printVerseAudioStop?.();
    const previous=shownPage, direction=p<previous?-1:1;
    if(p===previous&&currentPageBytes&&!endMatter&&reset){
      window.printStudyReset?.();setZoom(1);setTools(false);window.scrollTo({top:0,behavior:'instant'});warmAround(p,direction);return true;
    }
    showEndControls(0,p);
    if(reset){window.printStudyReset?.();setZoom(1);setTools(false);window.scrollTo({top:0,behavior:'instant'});}
    clearTimeout(warmTimer);
    const id=++renderId;
    prune([p,p-1,p+1,previous,trail(p,direction)]);
    const status=$('#printStatus'),sheet=$('#printSheet');
    const adjacent=previous>0&&Math.abs(p-previous)===1;
    if(!adjacent)clearImage();else{window.printStudyClear?.();currentPageBytes=null;}
    page=p;appHistory.changed();updatePrintMark(p);try{localStorage.setItem(LAST,String(p));}catch(e){}
    const topSurah=QURAN[Math.floor(PRINT_STARTS[p-1]/1000)-1];
    $('#printSurahTitle').textContent=topSurah?`سورة ${topSurah.name}`:'';
    $('#printPageLabel').textContent=`الصفحة ${AR(p)}`;$('#printPageNum').textContent=`﴿ ${AR(p)} ﴾`;
    $('#printJump').value=AR(p);$('#printRetry').classList.add('hidden');$('#printFallback').classList.add('hidden');
    const editionStatus=$('#printEditionStatus');editionStatus.classList.add('hidden');
    sheet.setAttribute('aria-busy','true');status.classList.toggle('hidden',adjacent);status.textContent='جارٍ فتح الصفحة…';
    try{
      const entry=prepare(p);
      // Use the prepared element itself, so a ready page doesn't decode a second time.
      const verified=entry.value||await entry.promise;
      if(id!==renderId)return;
      const old=$('#printArtwork'),art=verified.image;
      if(old!==art)old.replaceWith(art);
      if(verified.source)window.printStudyMap?.(verified.source);
      currentPageBytes=verified.bytes;shownPage=p;
      if(!verified.printed1441){editionStatus.textContent='هذه الصفحة محفوظة من الطبعة السابقة، بلا زخرفة الطبعة الحالية. افتح التطبيق مرة وأنت متصل لتحل محلها الصفحة المزخرفة.';editionStatus.classList.remove('hidden');}
      else if(editionStatus.textContent.startsWith('هذه الصفحة محفوظة من الطبعة السابقة')){editionStatus.textContent='';editionStatus.classList.add('hidden');}
      art.classList.remove('hidden');$('#printZoomViewport').classList.remove('hidden');status.classList.add('hidden');sheet.removeAttribute('aria-busy');
      prune([p,p-1,p+1,trail(p,direction)]);warmAround(p,direction);autoPrepare(p,direction);return true;
    }catch(e){
      if(id!==renderId||e.name==='AbortError')return;
      clearImage();status.classList.remove('hidden');
      status.textContent=navigator.onLine?'تعذّر فتح هذه الصفحة المطبوعة. تأكّد من الاتصال ثم أعد المحاولة.':'هذه الصفحة ليست محفوظة على الجهاز بعد.\nتُحفظ الصفحات تلقائيًا وأنت تقرأ متصلًا، وتجد المحفوظ في «الصفحات المحفوظة».';
      $('#printRetry').classList.toggle('hidden',!navigator.onLine);$('#printFallback').classList.remove('hidden');
    }
  }
  function showEndControls(section,p){
    endMatter=section;
    $('#printEndMatter').classList.toggle('hidden',!section);
    $('#waqfPage').classList.toggle('hidden',section!==1);
    $('#khatmPage').classList.toggle('hidden',section!==2);
    $('#printEndNav').classList.toggle('hidden',!section);
    $('#printOpenEnd').classList.toggle('hidden',!!section||p!==604);
    $('#printEndBack').classList.toggle('hidden',!section);
    $('#printEndIndex').classList.toggle('hidden',!section);
    $('#printEndForward').classList.toggle('hidden',section===2);
    $('#printEndBack').textContent=section===2?'علامات الوقف':'العودة إلى الصفحة ٦٠٤';
    $('#printEndForward').textContent=section===1?'دعاء ختم القرآن':'علامات الوقف';
    for(const sel of ['#printPageNum','#printToolsKey','#printAccessNote'])$(sel).classList.toggle('hidden',!!section);
    $('#printSheet').classList.toggle('is-postscript',!!section);
    $('#printSheet').setAttribute('aria-label',section?'ملحق ختام المصحف':'الصفحة المطبوعة');
  }
  function showEnd(section){
    ++renderId;window.printVerseAudioStop?.();window.printStudyReset?.();closeImages();
    setZoom(1);setTools(false);
    for(const sel of ['#printStatus','#printRetry','#printFallback'])$(sel).classList.add('hidden');
    $('#printSurahTitle').textContent='';
    $('#printPageLabel').textContent='ختام المصحف';
    showEndControls(section,page);
    window.scrollTo({top:0,behavior:'instant'});
    $(section===1?'#waqfTitle':'#khatmTitle').focus({preventScroll:true});
  }
  function pageOf(starts,verse){
    let lo=0,hi=604;
    while(lo+1<hi){const m=lo+hi>>1;if(starts[m]<=verse)lo=m;else hi=m;}
    return lo+1;
  }
  window.findPrintedPage=verse=>pageOf(PRINT_STARTS,verse);
  window.initPrintedIndex=async()=>{PRINT_STARTS=(await getManifest()).starts;};
  window.currentPrintedPage=()=>currentPageBytes?page:0;
  window.openPrintPlaybackPage=p=>inView()&&!endMatter&&showPage(p,{keepAudio:true});
  function lastPrinted(){
    const last=+localStorage.getItem(LAST);
    return Number.isInteger(last)&&last>0&&last<=604?last:0;
  }
  function preferredPage(){
    if(lastPrinted())return lastPrinted();
    const legacySurah=+localStorage.getItem('lastShortSurah');
    if(legacySurah>=93&&legacySurah<=114)return window.findPrintedPage(legacySurah*1000+1);
    const start=PAGES.p[(+localStorage.getItem('lastPage'))-1];
    return start?window.findPrintedPage(start[0]*1000+start[1]):1;
  }
  window.openDefaultMushaf=()=>{if(state.tab!=='tab-mushaf'||inView())return;if(!PRINT_STARTS.length){initMushaf();return;}enter(preferredPage());};
  window.openPrintedPage=p=>{if(!PRINT_STARTS.length){initMushaf().then(()=>{if(PRINT_STARTS.length&&inView())window.openPrintedPage(p);});return;}if(Number.isInteger(p)&&p>=1&&p<=604)enter(p);};
  function enter(p){
    $('#surahListView').classList.add('hidden');$('#printView').classList.remove('hidden');
    document.body.classList.add('reading');showPage(p);$('#printSheet').focus({preventScroll:true});
  }
  function leave(saved=false,focus=true){
    window.printVerseAudioStop?.();window.printStudyReset?.();setTools(false);++renderId;closeImages();$('#printView').classList.add('hidden');
    $('#surahListView').classList.remove('hidden');document.body.classList.remove('reading');if(PRINT_STARTS.length)renderMarks();
    if(saved)$('#surahListView [data-seg="segSaved"]').click();
    else if($('#surahListView [data-seg="segSaved"]').classList.contains('active'))window.renderSavedPages();
    window.scrollTo({top:0,behavior:'instant'});if(focus)(saved?$('#surahListView [data-seg="segSaved"]'):$('#openPrintIndex')).focus({preventScroll:true});
  }
  window.openMushafIndex=(focus=true)=>{if(inView())leave(false,focus);};
  window.readPrintNavigation=()=>({page,end:endMatter});
  window.restorePrintNavigation=({page:target,end,tools,focus})=>{
    if(!inView())enter(target);
    else if(!end&&(target!==page||endMatter))showPage(target);
    if(end&&end!==endMatter)showEnd(end);
    const focused=focus&&$('#printTools').contains(document.activeElement);
    setTools(tools);
    if(focused&&!tools)$('#printSheet').focus({preventScroll:true});
  };
  const saveStatus=text=>$('#printSaveStatus').textContent=text;
  function buttonState({saved=false,have=0,total=0}={}){
    $('#printSavePage').classList.toggle('hidden',!downloadPage);
    $('#printSavePage').disabled=!navigator.onLine||saved||!!single||!!pack;
    $('#printSavePage').textContent=saved?'هذه الصفحة محفوظة ✓':'تنزيل هذه الصفحة';
    $('#printSavePack').disabled=!navigator.onLine||have===604||!!pack||!!single||total===0;
    $('#printSavePack').textContent=have===604?'جميع الصفحات محفوظة ✓':have?'متابعة تنزيل جميع الصفحات':'تنزيل جميع الصفحات';
    $('#printStopPack').classList.toggle('hidden',!pack);
    $('#printPackProgress').classList.toggle('hidden',!(have||pack));$('#printPackProgress').value=have;
    $('#printPackSize').textContent=total?`الحزمة الكاملة: ${formattedSize(total)}. المحفوظ: ${AR(have)} من ٦٠٤ صفحة.`:'جارٍ تحديد حجم التنزيل…';
  }
  const urlPage=url=>Number(url.pathname.match(/\/(\d{3})\.svg\.gz$/)?.[1])||0;
  window.renderSavedPages=async()=>{
    const list=$('#savedPagesList');let pages=[];
    try{pages=(await(await caches.open(STORE)).keys()).map(k=>urlPage(new URL(k.url))).filter(p=>p>=1&&p<=604);}catch(e){}
    try{pages.push(...(await window.privatePrint1441.inventory()).saved);}catch(e){}
    pages=[...new Set(pages)].sort((a,b)=>a-b);
    list.replaceChildren();
    if(!pages.length){const hint=document.createElement('p');hint.className='hint';hint.textContent='لا صفحات محفوظة بعد. نزّل الصفحات من «تنزيل المصحف دون إنترنت» عند توفر الاتصال.';list.appendChild(hint);}
    for(const p of pages){
      const b=document.createElement('button');b.type='button';b.className='surah-item';b.dataset.page=p;
      const label=document.createElement('span');label.className='surah-name';label.textContent=`صفحة ${AR(p)} · ${pageSegments(p).map(s=>s.name).join('، ')}`;
      b.appendChild(label);b.onclick=()=>window.openPrintedPage(p);list.appendChild(b);
    }
  };
  let downloadPage=1;
  function openDownloads(p){downloadPage=p;$('#printDownloadDialog').showModal();refreshDownloadDialog();}
  async function refreshDownloadDialog(){
    try{const {saved,total,remaining}=await window.privatePrint1441.inventory();
      buttonState({have:saved.length,total,saved:saved.includes(downloadPage)});
      $('#printPackSize').textContent=`حزمة طبعة ١٤٤١ هـ: ${formattedSize(total)} · المحفوظ ${AR(saved.length)} من ٦٠٤ · المتبقي ${formattedSize(remaining)}`;
      autoStatus(saved.length);
    }catch(e){saveStatus('تعذّر التحقق من حزمة الطبعة. أعد المحاولة عند الاتصال.');}
  }
  // Say plainly what the automatic preparation is doing, and only claim completion at 604/604.
  function autoStatus(have){
    const line=$('#printAutoStatusLine');if(!line)return;
    const complete=have>=604,type=navigator.connection?.type,metered=autoMetered();
    if(complete){line.textContent='جميع الصفحات المزخرفة جاهزة دون إنترنت ✓';return;}
    if(autoFillStop){line.textContent=`توقف التحضير التلقائي: المساحة على الجهاز لا تكفي. المحفوظ ${AR(have)} من ٦٠٤.`;return;}
    if(!navigator.onLine){line.textContent=`التحضير التلقائي يكمل عند عودة الاتصال. المحفوظ ${AR(have)} من ٦٠٤.`;return;}
    if(navigator.connection?.saveData){line.textContent=`التحضير التلقائي متوقف لأن وضع توفير البيانات مفعّل. المحفوظ ${AR(have)} من ٦٠٤.`;return;}
    if(metered&&autoFillSaved>=AUTO_METERED_LIMIT){
      line.textContent=(type?'توقف التحضير التلقائي على بيانات الجوال':'توقف التحضير التلقائي لأن المتصفح لا يبيّن نوع الاتصال (يُعامل كبيانات جوال)')+` بعد ${AR(autoFillSaved)} صفحة في هذه الجلسة. أكمل على الواي فاي أو اضغط «متابعة تنزيل جميع الصفحات». المحفوظ ${AR(have)} من ٦٠٤.`;
      return;
    }
    line.textContent=(autoFill?'التحضير التلقائي يعمل الآن':'التحضير التلقائي يبدأ عند فتح المصحف')+` — المحفوظ ${AR(have)} من ٦٠٤.`;
  }
  const activeDownload=()=>!!pack;
  async function downloadEdition(pages){
    if(activeDownload()||!navigator.onLine)return;
    pack=true;
    $('#printSavePage').disabled=true;$('#printSavePack').disabled=true;$('#printStopPack').classList.remove('hidden');
    saveStatus('جارٍ التحقق من المساحة ثم تنزيل الصفحات المتبقية…');
    try{
      await window.privatePrint1441.download(pages,have=>{
        $('#printPackProgress').classList.remove('hidden');$('#printPackProgress').value=have;
        saveStatus(`الصفحات الجاهزة دون إنترنت: ${AR(have)} من ٦٠٤.`);
      });
      saveStatus(pages.length===1?'الصفحة جاهزة دون إنترنت.':'حزمة الطبعة جاهزة دون إنترنت.');
    }catch(e){
      saveStatus({AbortError:'أُوقف التنزيل. الصفحات المكتملة محفوظة.',QuotaExceededError:'المساحة المتاحة لا تكفي. يمكنك تنزيل صفحات بعينها.',NotSupportedError:'المتصفح لا يبيّن المساحة المتاحة. نزّل الصفحات واحدةً تلو الأخرى.',InvalidStateError:'التنزيل جارٍ في نافذة أخرى.'}[e.name]||'تعذّر إكمال التنزيل. الصفحات المكتملة محفوظة.');
    }finally{pack=null;await refreshDownloadDialog();}
  }
  const saveOne=p=>p&&downloadEdition([p]);
  const saveAll=()=>downloadEdition(Array.from({length:604},(_,i)=>i+1));
  window.startAutomaticPrintPack=()=>{};
  window.printRefreshSavedCount=()=>{const d=$('#printDownloadDialog');if(d?.open)refreshDownloadDialog();};
  window.bindPrintedReader=()=>{
    $('#openPrintIndex').onclick=window.openDefaultMushaf;
    $('#printIndex').onclick=()=>leave(false);$('#printFallback').onclick=()=>leave(true);
    $('#printMark').onclick=()=>{if(togglePrintMark(page))setTools(false);};
    $('#printMarkJump').onclick=()=>{const target=window.printNewestMark?.();if(target)window.openPrintedPage(target);};
    $('#printRetry').onclick=e=>{e.stopPropagation();showPage(page,{reset:false});};
    $('#printZoomIn').onclick=()=>{setZoom(zoom+.5);setTools(false);};
    $('#printZoomOut').onclick=()=>{setZoom(zoom-.5);setTools(false);};
    $('#printZoomReset').onclick=()=>{setZoom(1);setTools(false);};
    const tools=$('#printTools'),key=$('#printToolsKey'),sheet=$('#printSheet');
    const toggle=()=>setTools(tools.classList.contains('hidden'));
    document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(warmTimer);prune([page,shownPage]);}else if(inView()&&shownPage&&!endMatter){warmAround(shownPage,1);autoPrepare(shownPage,1);}});
    window.addEventListener('online',()=>{if(inView()&&shownPage&&!endMatter)autoPrepare(shownPage,1);});
    key.onclick=()=>{toggle();if(!tools.classList.contains('hidden'))$('#printIndex').focus({preventScroll:true});};
    $('#printCloseTools').onclick=e=>{setTools(false);if(e.detail===0)key.focus({preventScroll:true});};
    const jump=()=>{const v=latinDigits($('#printJump').value.trim());if(/^\d{1,3}$/.test(v)&&+v>=1&&+v<=604)showPage(+v);else toast('اكتب رقم صفحة من ١ إلى ٦٠٤');};
    $('#printGo').onclick=jump;$('#printJump').onkeydown=e=>{if(e.key==='Enter')jump();};
    $('#printDownloads').onclick=()=>openDownloads(page);$('#indexPrintDownloads').onclick=()=>openDownloads(0);
    $('#printSavedList').onclick=()=>{$('#printDownloadDialog').close();leave(true);};
    $('#printDownloadDialog .close-sheet').onclick=()=>$('#printDownloadDialog').close();
    $('#printSavePage').onclick=()=>saveOne(downloadPage);
    $('#printSavePack').onclick=saveAll;$('#printStopPack').onclick=()=>window.privatePrint1441.stop();
    const step=d=>{
      if(endMatter){
        const target=endMatter+d;
        if(target===0){showPage(604);sheet.focus({preventScroll:true});}
        else if(target===1||target===2)showEnd(target);
      }else if(page===604&&d===1)showEnd(1);
      else if(page+d>=1&&page+d<=604)showPage(page+d);
    };
    $('#printOpenEnd').onclick=()=>showEnd(1);
    $('#printEndBack').onclick=()=>step(-1);
    $('#printEndForward').onclick=()=>step(1);
    $('#printEndIndex').onclick=()=>leave(false);
    let start, ignoreClick=0;
    sheet.onclick=e=>{if(!endMatter&&Date.now()>=ignoreClick&&!e.target.closest('button,a')&&!window.printStudySelect?.(e.clientX,e.clientY))toggle();};
    sheet.addEventListener('touchstart',e=>{
      const t=e.touches[0];start=e.touches.length===1?{id:t.identifier,x:t.clientX,y:t.clientY,at:performance.now(),drift:0}:null;
    },{passive:true});
    document.addEventListener('touchstart',e=>{if(e.touches.length!==1)start=null;},{passive:true});
    sheet.addEventListener('touchcancel',()=>{start=null;},{passive:true});
    sheet.addEventListener('touchmove',e=>{
      if(!start)return;const t=e.touches[0];if(t?.identifier===start.id)start.drift=Math.max(start.drift,Math.hypot(t.clientX-start.x,t.clientY-start.y));
    },{passive:true});
    sheet.addEventListener('touchend',e=>{
      const origin=start;start=null;if(!origin||e.touches.length)return;
      const t=Array.from(e.changedTouches).find(t=>t.identifier===origin.id);if(!t)return;
      const dx=t.clientX-origin.x,dy=t.clientY-origin.y,travel=Math.max(origin.drift,Math.hypot(dx,dy));
      if(!endMatter&&travel<=9&&performance.now()-origin.at<=350&&e.cancelable&&!e.target.closest('button,a')){
        e.preventDefault();ignoreClick=Date.now()+350;if(!window.printStudySelect?.(t.clientX,t.clientY))toggle();return;
      }
      if(zoom>1||scale()>1.02||Math.abs(dx)<54||Math.abs(dx)<Math.abs(dy)*1.55)return;
      if(e.cancelable)e.preventDefault();ignoreClick=Date.now()+350;step(dx>0?1:-1);
    },{passive:false});
    document.addEventListener('keydown',e=>{
      if(!inView()||document.querySelector('dialog[open]')||e.defaultPrevented)return;
      if(e.key==='Escape'&&!tools.classList.contains('hidden')){const focused=tools.contains(document.activeElement);setTools(false);if(focused)key.focus({preventScroll:true});return;}
      if(zoom>1||scale()>1.02||!['ArrowLeft','ArrowRight'].includes(e.key)||e.repeat||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,.bottom-nav'))return;
      e.preventDefault();step(e.key==='ArrowRight'?1:-1);
    });
  };
})();
