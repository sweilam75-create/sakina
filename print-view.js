/* A zoomable rendering of the unmodified Hafs printing plates, separate from flexible text. */
(() => {
  const BASE='data/print/hafs-v1_1_1/', STORE='sakina-print-hafs-v1_1_1', LAST='sakinaLastPrintedPage', PAUSE='sakinaPrintAutoPaused';
  let manifestPromise, activeLoad, renderId=0, pack, single, page=1, zoom=1, blobUrl='', currentPageBytes=null, endMatter=0;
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
  async function readPage(p,signal){
    const m=await getManifest(), ref=m.pages[p-1], url=file(p);
    abortIf(signal);
    let store;
    try{store=await caches.open(STORE);}catch(e){}
    const hit=await store?.match(url);
    if(hit){try{return await verifiedPage(hit,ref);}catch(e){await store.delete(url);}}
    abortIf(signal);
    // The Android wrapper serves its packaged resources at this HTTPS origin even in airplane mode.
    if(!navigator.onLine&&location.origin!=='https://appassets.androidplatform.net')throw Error('Page not saved offline');
    return verifiedPage(await fetch(url,{signal,cache:'no-store'}),ref);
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
  function clearImage(){
    window.printStudyClear?.();
    $('#printZoomViewport').classList.add('hidden');
    $('#printArtwork').classList.add('hidden');
    $('#printArtwork').removeAttribute('src');
    if(blobUrl)URL.revokeObjectURL(blobUrl);
    blobUrl='';currentPageBytes=null;
  }
  async function showPage(p,{reset=true,keepAudio=false}={}){
    if(!Number.isInteger(p)||p<1||p>604)return;
    if(!keepAudio)window.printVerseAudioStop?.();
    showEndControls(0,p);
    if(reset){window.printStudyReset?.();setZoom(1);setTools(false);window.scrollTo({top:0,behavior:'instant'});}
    const id=++renderId;activeLoad?.abort();activeLoad=new AbortController();const signal=activeLoad.signal;
    page=p;updatePrintMark(p);try{localStorage.setItem(LAST,String(p));}catch(e){}
    const topSurah=QURAN[Math.floor(PRINT_STARTS[p-1]/1000)-1];
    $('#printSurahTitle').textContent=topSurah?`سورة ${topSurah.name}`:'';
    $('#printPageLabel').textContent=`الصفحة ${AR(p)}`;$('#printPageNum').textContent=`﴿ ${AR(p)} ﴾`;
    $('#printJump').value=AR(p);$('#printRetry').classList.add('hidden');$('#printFallback').classList.add('hidden');
    const status=$('#printStatus');status.classList.remove('hidden');status.textContent='جارٍ فتح الصفحة…';
    clearImage();
    try{
      const verified=await readPage(p,signal);
      if(id!==renderId)return;
      blobUrl=URL.createObjectURL(verified.svg);
      const source=window.printStudyMap?new TextDecoder().decode(await verified.svg.arrayBuffer()):'';
      if(id!==renderId)return;
      const art=$('#printArtwork');art.alt=`الصفحة ${AR(p)} من مصحف المدينة النبوية برواية حفص عن عاصم`;art.src=blobUrl;
      await art.decode();
      if(id!==renderId)return;
      if(source)window.printStudyMap(source);
      currentPageBytes=verified.bytes;
      art.classList.remove('hidden');$('#printZoomViewport').classList.remove('hidden');status.classList.add('hidden');return true;
    }catch(e){
      if(id!==renderId||e.name==='AbortError')return;
      clearImage();status.textContent=navigator.onLine?'تعذّر فتح هذه الصفحة المطبوعة.':'هذه الصفحة المطبوعة ليست محفوظة على الجهاز.';
      $('#printRetry').classList.toggle('hidden',!navigator.onLine);$('#printFallback').classList.remove('hidden');
    }
  }
  function showEndControls(section,p){
    endMatter=section;
    $('#printEndMatter').classList.toggle('hidden',!section);
    $('#waqfPage').classList.toggle('hidden',section!==1);
    $('#khatmPage').classList.toggle('hidden',section!==2);
    $('#printEndNav').classList.toggle('hidden',!!(!section&&p!==604));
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
    ++renderId;activeLoad?.abort();window.printVerseAudioStop?.();window.printStudyReset?.();clearImage();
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
    window.printVerseAudioStop?.();window.printStudyReset?.();setTools(false);++renderId;activeLoad?.abort();clearImage();$('#printView').classList.add('hidden');
    $('#surahListView').classList.remove('hidden');document.body.classList.remove('reading');if(PRINT_STARTS.length)renderMarks();
    if(saved)$('#surahListView [data-seg="segSaved"]').click();
    else if($('#surahListView [data-seg="segSaved"]').classList.contains('active'))window.renderSavedPages();
    window.scrollTo({top:0,behavior:'instant'});if(focus)(saved?$('#surahListView [data-seg="segSaved"]'):$('#openPrintIndex')).focus({preventScroll:true});
  }
  window.openMushafIndex=(focus=true)=>{if(inView())leave(false,focus);};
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
    try{pages=(await(await caches.open(STORE)).keys()).map(k=>urlPage(new URL(k.url))).filter(p=>p>=1&&p<=604).sort((a,b)=>a-b);}catch(e){}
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
    try{
      const [store,m]=await Promise.all([caches.open(STORE),getManifest()]);
      const have=(await store.keys()).filter(k=>urlPage(new URL(k.url))).length;
      buttonState({have,total:m.bytes,saved:!!downloadPage&&!!(await store.match(file(downloadPage)))});
    }catch(e){saveStatus('تعذّر فتح مساحة الحفظ. جرّب من المتصفح وأنت متصل.');}
  }
  async function saveOne(p){
    if(!p||single||pack||!navigator.onLine)return;
    single=true;
    $('#printSavePage').disabled=true;$('#printSavePack').disabled=true;saveStatus('جارٍ تنزيل الصفحة…');
    try{
      const [store,result]=await Promise.all([caches.open(STORE),p===page&&currentPageBytes?Promise.resolve({bytes:currentPageBytes}):readPage(p)]);
      await store.put(file(p),new Response(result.bytes,{headers:{'Content-Type':'application/gzip'}}));saveStatus('هذه الصفحة جاهزة دون إنترنت.');
    }catch(e){saveStatus(e.name==='QuotaExceededError'?'مساحة الجهاز لا تكفي لتنزيل هذه الصفحة.':'تعذّر تنزيل الصفحة. تأكد من الاتصال وحاول مجددًا.');}
    finally{single=false;await refreshDownloadDialog();}
  }
  let autoRunning=false, autoRetry=0, tries=0, packReady=false, lastAuto='';
  const conn=navigator.connection;
  const onMetered=()=>conn?.saveData||conn?.type==='cellular';
  function autoNote(text,action=''){
    const box=$('#printAutoStatus'),label=$('#printAutoText'),b=$('#printAutoAction');
    box.classList.toggle('hidden',!text);
    if(lastAuto!==text){label.textContent=text;lastAuto=text;}
    b.classList.toggle('hidden',!action);b.textContent=action;
  }
  const pagesIn=async store=>new Set((await store.keys()).map(k=>urlPage(new URL(k.url))).filter(p=>p>=1&&p<=604)).size;
  function pausePack(){
    try{localStorage.setItem(PAUSE,'1');}catch(e){}
    clearTimeout(autoRetry);pack?.abort();autoNote('تم إيقاف تنزيل المصحف. الصفحات المكتملة محفوظة.','متابعة');
  }
  async function automatic(force=false){
    if(autoRunning||packReady||!PRINT_STARTS.length||document.visibilityState==='hidden')return;
    autoRunning=true;clearTimeout(autoRetry);
    try{
      const run=async()=>{
        const store=await caches.open(STORE),have=await pagesIn(store);
        if(have===604){packReady=true;autoNote('');return;}
        if(!navigator.onLine){autoNote('الصفحات المحفوظة متاحة. يتابع تنزيل المصحف عند الاتصال.');return;}
        if(!force&&localStorage.getItem(PAUSE)==='1'){autoNote('تم إيقاف تنزيل المصحف.','متابعة');return;}
        if(!force&&onMetered()){autoNote('تنزيل المصحف تلقائيًا عند الاتصال بالواي فاي · ٩٧ م.ب','تنزيل الآن');return;}
        await savePack();
      };
      if(navigator.locks?.request)await navigator.locks.request(STORE,{ifAvailable:true},async lock=>{
        if(lock){await run();return;}
        autoNote('يجري تنزيل المصحف في نافذة أخرى.');autoRetry=setTimeout(()=>automatic(),8000);
      });else await run();
    }catch(e){autoNote('تعذّر فتح مساحة حفظ المصحف.','إعادة المحاولة');}
    finally{autoRunning=false;}
  }
  window.startAutomaticPrintPack=()=>automatic();
  function resumePack(){try{localStorage.removeItem(PAUSE);}catch(e){}tries=0;automatic(true);}
  async function savePack(){
    if(single||pack||!navigator.onLine)return;
    pack=new AbortController();const {signal}=pack;
    $('#printSavePage').disabled=true;$('#printSavePack').disabled=true;$('#printStopPack').classList.remove('hidden');
    saveStatus('جارٍ تنزيل الصفحات. يمكنك الإيقاف والمتابعة لاحقًا.');
    autoNote('جارٍ تجهيز المصحف دون إنترنت · ٩٧ م.ب','إيقاف');
    try{
      const [store,m]=await Promise.all([caches.open(STORE),getManifest()]);
      const keys=new Set((await store.keys()).map(k=>k.url));let have=0;
      const missing=[];
      for(let p=1;p<=604;p++){if(keys.has(file(p)))have++;else missing.push(p);}
      const need=missing.reduce((n,p)=>n+m.pages[p-1][1],0);
      const space=await navigator.storage?.estimate?.().catch(()=>null);
      if(space?.quota&&space.quota-space.usage<need*1.12)throw new DOMException('Not enough storage','QuotaExceededError');
      const checkedSaved=!!downloadPage&&keys.has(file(downloadPage));
      buttonState({have,total:m.bytes,saved:checkedSaved});
      const show=()=>autoNote(`تنزيل المصحف دون إنترنت · ${AR(Math.floor(100*have/604))}٪ من ٩٧ م.ب`,'إيقاف');
      show();
      const workers=Array.from({length:3},async()=>{
        for(let p;(p=missing.shift());){
          abortIf(signal);
          try{
            const raw=await verifiedPage(await fetch(file(p),{signal,cache:'no-store'}),m.pages[p-1]);
            abortIf(signal);await store.put(file(p),new Response(raw.bytes,{headers:{'Content-Type':'application/gzip'}}));
            keys.add(file(p));buttonState({have:++have,total:m.bytes,saved:!!downloadPage&&keys.has(file(downloadPage))});
            if(have%60===0)show();
          }catch(e){if(!signal.aborted)pack.abort(e);throw e;}
        }
      });
      const outcomes=await Promise.allSettled(workers);
      if(signal.aborted)throw signal.reason||cancel();
      const failed=outcomes.find(o=>o.status==='rejected');if(failed)throw failed.reason;
      packReady=true;tries=0;saveStatus('اكتمل التنزيل. المصحف المطبوع جاهز دون إنترنت.');
      autoNote('✓ اكتمل تنزيل المصحف. جميع الصفحات جاهزة دون إنترنت.');
    }catch(e){
      const paused=localStorage.getItem(PAUSE)==='1',quota=e.name==='QuotaExceededError';
      const message=paused?'أُوقف التنزيل. الصفحات المكتملة محفوظة.':quota?'مساحة الجهاز لا تكفي لتنزيل المصحف.':'انقطع التنزيل. الصفحات المكتملة محفوظة.';
      saveStatus(message);autoNote(message,paused?'متابعة':quota?'إعادة المحاولة':navigator.onLine?'متابعة':'');
      if(!paused&&!quota&&navigator.onLine&&tries<2)autoRetry=setTimeout(()=>automatic(),4000*++tries);
    }
    finally{pack=null;await refreshDownloadDialog();}
  }
  window.bindPrintedReader=()=>{
    $('#openPrintIndex').onclick=window.openDefaultMushaf;
    $('#printIndex').onclick=()=>leave(false);$('#printFallback').onclick=()=>leave(true);
    $('#printMark').onclick=()=>togglePrintMark(page);
    $('#printRetry').onclick=e=>{e.stopPropagation();showPage(page,{reset:false});};
    $('#printZoomIn').onclick=()=>{setZoom(zoom+.5);setTools(false);};
    $('#printZoomOut').onclick=()=>{setZoom(zoom-.5);setTools(false);};
    $('#printZoomReset').onclick=()=>{setZoom(1);setTools(false);};
    const tools=$('#printTools'),key=$('#printToolsKey'),sheet=$('#printSheet');
    const toggle=()=>setTools(tools.classList.contains('hidden'));
    key.onclick=()=>{toggle();if(!tools.classList.contains('hidden'))$('#printIndex').focus({preventScroll:true});};
    $('#printCloseTools').onclick=e=>{setTools(false);if(e.detail===0)key.focus({preventScroll:true});};
    const jump=()=>{const v=latinDigits($('#printJump').value.trim());if(/^\d{1,3}$/.test(v)&&+v>=1&&+v<=604)showPage(+v);else toast('اكتب رقم صفحة من ١ إلى ٦٠٤');};
    $('#printGo').onclick=jump;$('#printJump').onkeydown=e=>{if(e.key==='Enter')jump();};
    $('#printDownloads').onclick=()=>openDownloads(page);$('#indexPrintDownloads').onclick=()=>openDownloads(0);
    $('#printSavedList').onclick=()=>{$('#printDownloadDialog').close();leave(true);};
    $('#printDownloadDialog .close-sheet').onclick=()=>$('#printDownloadDialog').close();
    $('#printSavePage').onclick=()=>saveOne(downloadPage);
    $('#printSavePack').onclick=resumePack;$('#printStopPack').onclick=pausePack;
    $('#printAutoAction').onclick=()=>pack?pausePack():resumePack();
    window.addEventListener('online',()=>automatic());
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)automatic();});
    conn?.addEventListener?.('change',()=>automatic());
    const step=d=>{
      if(endMatter){
        const target=endMatter+d;
        if(target===0){showPage(604);sheet.focus({preventScroll:true});}
        else if(target===1||target===2)showEnd(target);
      }else if(page===604&&d===1)showEnd(1);
      else if(page+d>=1&&page+d<=604)showPage(page+d);
    };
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
