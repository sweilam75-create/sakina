/* A zoomable rendering of the unmodified Hafs printing plates, separate from flexible text. */
(() => {
  const BASE='data/print/hafs-v1_1_1/', STORE='sakina-print-hafs-v1_1_1', LAST='sakinaLastPrintedPage';
  let manifestPromise, activeLoad, renderId=0, pack, single, page=1, zoom=1, blobUrl='', currentPageBytes=null;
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
    if(!navigator.onLine)throw Error('Page not saved offline');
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
    $('#printArtwork').classList.add('hidden');
    $('#printArtwork').removeAttribute('src');
    if(blobUrl)URL.revokeObjectURL(blobUrl);
    blobUrl='';currentPageBytes=null;
  }
  async function showPage(p,{reset=true}={}){
    if(!Number.isInteger(p)||p<1||p>604)return;
    if(reset){setZoom(1);setTools(false);window.scrollTo({top:0,behavior:'instant'});}
    const id=++renderId;activeLoad?.abort();activeLoad=new AbortController();const signal=activeLoad.signal;
    page=p;try{localStorage.setItem(LAST,String(p));}catch(e){}
    $('#printPageLabel').textContent=`الصفحة ${AR(p)}`;$('#printPageNum').textContent=`﴿ ${AR(p)} ﴾`;
    $('#printJump').value=AR(p);$('#printRetry').classList.add('hidden');$('#printFallback').classList.add('hidden');
    const status=$('#printStatus');status.classList.remove('hidden');status.textContent='جارٍ فتح الصفحة…';
    clearImage();
    try{
      const verified=await readPage(p,signal);
      if(id!==renderId)return;
      blobUrl=URL.createObjectURL(verified.svg);
      const art=$('#printArtwork');art.alt=`الصفحة ${AR(p)} من مصحف المدينة النبوية برواية حفص عن عاصم`;art.src=blobUrl;
      await art.decode();
      if(id!==renderId)return;
      currentPageBytes=verified.bytes;
      art.classList.remove('hidden');status.classList.add('hidden');
    }catch(e){
      if(id!==renderId||e.name==='AbortError')return;
      clearImage();status.textContent=navigator.onLine?'تعذّر فتح هذه الصفحة المطبوعة.':'هذه الصفحة المطبوعة ليست محفوظة على الجهاز.';
      $('#printRetry').classList.remove('hidden');$('#printFallback').classList.remove('hidden');
    }
  }
  function pageOf(starts,verse){
    let lo=0,hi=604;
    while(lo+1<hi){const m=lo+hi>>1;if(starts[m]<=verse)lo=m;else hi=m;}
    return lo+1;
  }
  async function enterFromReader(){
    const verse=state.surahPage?state.surahPage*1000+1:PAGES.p[curPage-1][0]*1000+PAGES.p[curPage-1][1];
    const current=renderId;
    try{const m=await getManifest();if(current===renderId&&state.tab==='tab-mushaf'&&!$('#readView').classList.contains('hidden'))enter(pageOf(m.starts,verse));}
    catch(e){toast('تعذّر فتح المصحف المطبوع. تحقّق من الاتصال وحاول مرة أخرى.');}
  }
  function lastPrinted(){
    const last=+localStorage.getItem(LAST);
    return Number.isInteger(last)&&last>0&&last<=604?last:0;
  }
  let openingDefault=false;
  window.openDefaultMushaf=async()=>{
    if(state.tab!=='tab-mushaf'||inView()||openingDefault)return;
    if(!$('#readView').classList.contains('hidden')){await enterFromReader();return;}
    const last=lastPrinted(), previous=+localStorage.getItem('lastPage');
    const start=previous>=1&&previous<=604?PAGES.p[previous-1]:null;
    if(last||!start){enter(last||1);return;}
    openingDefault=true;
    const current=renderId;
    let p=1;
    try{const m=await getManifest();p=pageOf(m.starts,start[0]*1000+start[1]);}catch(e){}
    finally{openingDefault=false;}
    if(current===renderId&&state.tab==='tab-mushaf'&&!$('#surahListView').classList.contains('hidden'))enter(p);
  };
  function enter(p){
    setReaderTools(false);$('#readView').classList.add('hidden');$('#surahListView').classList.add('hidden');$('#printView').classList.remove('hidden');
    document.body.classList.add('reading');showPage(p);$('#printSheet').focus({preventScroll:true});
  }
  async function leave(flexible){
    let target=page, verse;
    if(flexible){
      const here=page;
      try{const m=await getManifest();if(page!==here||!inView())return;verse=m.starts[here-1];target=pageOf(PAGES.p.map(([s,a])=>s*1000+a),verse);}
      catch(e){toast('تعذّر تحديد الموضع. يمكنك العودة إلى الفهرس.');return;}
    }
    setTools(false);++renderId;activeLoad?.abort();clearImage();$('#printView').classList.add('hidden');
    if(flexible){
      openPage(target);$('#pageSheet').focus({preventScroll:true});
      if(verse!==PAGES.p[target-1][0]*1000+PAGES.p[target-1][1]){
        document.querySelector(`#ayahText [data-s="${Math.floor(verse/1000)}"][data-a="${verse%1000}"]`)?.scrollIntoView({block:'start',behavior:'instant'});
      }
    }else {$('#surahListView').classList.remove('hidden');document.body.classList.remove('reading');renderMarks();window.scrollTo({top:0,behavior:'instant'});$('#openPrintIndex').focus({preventScroll:true});}
  }
  const saveStatus=text=>$('#printSaveStatus').textContent=text;
  function buttonState({saved=false,have=0,total=0}={}){
    $('#printSavePage').disabled=saved||!!single||!!pack;
    $('#printSavePage').textContent=saved?'هذه الصفحة محفوظة ✓':'تنزيل هذه الصفحة';
    $('#printSavePack').disabled=have===604||!!pack||!!single||total===0;
    $('#printSavePack').textContent=have===604?'جميع الصفحات محفوظة ✓':have?'متابعة تنزيل جميع الصفحات':'تنزيل جميع الصفحات';
    $('#printStopPack').classList.toggle('hidden',!pack);
    $('#printPackProgress').classList.toggle('hidden',!(have||pack));$('#printPackProgress').value=have;
    $('#printPackSize').textContent=total?`الحزمة الكاملة: ${formattedSize(total)}. المحفوظ: ${AR(have)} من ٦٠٤ صفحة.`:'جارٍ تحديد حجم التنزيل…';
  }
  const urlPage=url=>Number(url.pathname.match(/\/(\d{3})\.svg\.gz$/)?.[1])||0;
  async function refreshDownloadDialog(){
    try{
      const [store,m]=await Promise.all([caches.open(STORE),getManifest()]);
      const have=(await store.keys()).filter(k=>urlPage(new URL(k.url))).length;
      buttonState({have,total:m.bytes,saved:!!(await store.match(file(page)))});
    }catch(e){saveStatus('تعذّر فتح مساحة الحفظ. جرّب من المتصفح وأنت متصل.');}
  }
  async function saveOne(p){
    if(single||pack)return;
    single=true;
    $('#printSavePage').disabled=true;$('#printSavePack').disabled=true;saveStatus('جارٍ تنزيل الصفحة…');
    try{
      const [store,result]=await Promise.all([caches.open(STORE),p===page&&currentPageBytes?Promise.resolve({bytes:currentPageBytes}):readPage(p)]);
      await store.put(file(p),new Response(result.bytes,{headers:{'Content-Type':'application/gzip'}}));saveStatus('هذه الصفحة جاهزة دون إنترنت.');
    }catch(e){saveStatus(e.name==='QuotaExceededError'?'مساحة الجهاز لا تكفي لتنزيل هذه الصفحة.':'تعذّر تنزيل الصفحة. تأكد من الاتصال وحاول مجددًا.');}
    finally{single=false;await refreshDownloadDialog();}
  }
  async function savePack(){
    if(single||pack)return;
    pack=new AbortController();const {signal}=pack;
    $('#printSavePage').disabled=true;$('#printSavePack').disabled=true;$('#printStopPack').classList.remove('hidden');
    saveStatus('جارٍ تنزيل الصفحات. يمكنك الإيقاف والمتابعة لاحقًا.');
    try{
      const [store,m]=await Promise.all([caches.open(STORE),getManifest()]);
      const keys=new Set((await store.keys()).map(k=>k.url));let have=0;
      const missing=[];
      for(let p=1;p<=604;p++){if(keys.has(file(p)))have++;else missing.push(p);}
      const need=missing.reduce((n,p)=>n+m.pages[p-1][1],0);
      const space=await navigator.storage?.estimate?.().catch(()=>null);
      if(space?.quota&&space.quota-space.usage<need*1.12)throw new DOMException('Not enough storage','QuotaExceededError');
      const checkedSaved=keys.has(file(page));
      buttonState({have,total:m.bytes,saved:checkedSaved});
      const workers=Array.from({length:3},async()=>{
        for(let p;(p=missing.shift());){
          abortIf(signal);
          try{
            const raw=await verifiedPage(await fetch(file(p),{signal,cache:'no-store'}),m.pages[p-1]);
            abortIf(signal);await store.put(file(p),new Response(raw.bytes,{headers:{'Content-Type':'application/gzip'}}));
            keys.add(file(p));buttonState({have:++have,total:m.bytes,saved:keys.has(file(page))});
          }catch(e){if(!signal.aborted)pack.abort(e);throw e;}
        }
      });
      const outcomes=await Promise.allSettled(workers);
      if(signal.aborted)throw signal.reason||cancel();
      const failed=outcomes.find(o=>o.status==='rejected');if(failed)throw failed.reason;
      saveStatus('اكتمل التنزيل. المصحف المطبوع جاهز دون إنترنت.');
    }catch(e){saveStatus(e.name==='AbortError'?'أُوقف التنزيل. الصفحات التي اكتملت تبقى محفوظة.':e.name==='QuotaExceededError'?'مساحة الجهاز لا تكفي للحزمة الكاملة. يمكنك تنزيل الصفحات منفردة.':'انقطع التنزيل. الصفحات المكتملة محفوظة؛ يمكنك المتابعة لاحقًا.');}
    finally{pack=null;await refreshDownloadDialog();}
  }
  window.bindPrintedReader=()=>{
    $('#openPrintIndex').onclick=window.openDefaultMushaf;
    $('#openPrintReader').onclick=enterFromReader;
    $('#printIndex').onclick=()=>leave(false);$('#printFlexible').onclick=$('#printFallback').onclick=()=>leave(true);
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
    $('#printDownloads').onclick=()=>{$('#printDownloadDialog').showModal();refreshDownloadDialog();};
    $('#printSavePage').onclick=()=>saveOne(page);$('#printSavePack').onclick=savePack;$('#printStopPack').onclick=()=>pack?.abort();
    const step=d=>{if(page+d>=1&&page+d<=604)showPage(page+d);};
    let start, ignoreClick=0;
    sheet.onclick=e=>{if(Date.now()>=ignoreClick&&!e.target.closest('button'))toggle();};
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
      if(travel<=9&&performance.now()-origin.at<=350&&e.cancelable&&!e.target.closest('button')){
        e.preventDefault();ignoreClick=Date.now()+350;toggle();return;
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
