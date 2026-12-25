/* Private test only. Archived full-colour publisher PDF; distribution rights not confirmed. */
(() => {
  const base=new URL('edition/hafs39-1441/',location.href), CACHE='sakina-print-hafs39-1441-private-v1';
  const pad=n=>String(n).padStart(3,'0'), name=(p,ext)=>`${pad(p)}.${ext}`, url=name=>new URL(name,base).href;
  const h=bytes=>crypto.subtle.digest('SHA-256',bytes).then(v=>Array.from(new Uint8Array(v),n=>n.toString(16).padStart(2,'0')).join(''));
  let ready,pack;
  function stop(){pack?.abort();}
  function assertActive(signal){if(signal?.aborted)throw new DOMException('Paused','AbortError');}
  async function manifest(){
    const wanted='5c4297de1fb6b654f641eed33242408d89432cbecf8a96ff5d297cb45fea7f07';
    return ready||=(async()=>{
      const cache=await caches.open(CACHE), k=url('manifest.json');
      const response=await cache.match(k)||await fetch(k,{cache:'no-store'});
      if(!response.ok)throw Error('Edition manifest unavailable');const duplicate=response.clone(),m=await response.json();
      const validHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
      if(m.revision!=='hafs39-1441-private-v1'||m.sourcePdfSha256!==wanted||m.numberedLeaves!==604||m.pages?.length!==604||!m.pages.every(v=>Array.isArray(v)&&v.length===4&&validHash(v[0])&&Number.isSafeInteger(v[1])&&v[1]>0&&validHash(v[2])&&Number.isSafeInteger(v[3])&&v[3]>0)||m.bytes!==m.pages.reduce((sum,r)=>sum+r[1]+r[3],0))throw Error('Unexpected edition or manifest');
      try{await cache.put(k,duplicate);}catch(e){}return m;
    })().catch(e=>{ready=null;throw e;});
  }
  async function bytes(cache,path,hash,length,signal){
    const k=url(path);assertActive(signal);
    const chk=async r=>{if(!r.ok)throw Error('Edition page unavailable');const v=await r.arrayBuffer();if(v.byteLength!==length||await h(v)!==hash)throw Error('Edition fingerprint mismatch');return v;};
    const cached=await cache.match(k);if(cached){try{return await chk(cached);}catch(e){await cache.delete(k);}}
    assertActive(signal);return chk(await fetch(k,{signal,cache:'no-store'}));
  }
  async function geometry(cache,p,row,signal){return bytes(cache,name(p,'json'),row[2],row[3],signal);}
  function unpackGeometry(g,p){
    const j=JSON.parse(new TextDecoder().decode(g)),numeric=a=>Array.isArray(a)&&a.every(Number.isFinite);
    if(j.p!==p||j.paper?.length!==2||!numeric(j.paper)||j.paper.some(v=>v<=0)||j.image?.length!==4||!numeric(j.image)||j.image[2]<=j.image[0]||j.image[3]<=j.image[1]||j.matrix?.length!==2||!j.matrix.every(r=>r.length===3&&numeric(r))||!j.paths?.length||!j.paths.every(([id,d])=>Number.isInteger(id)&&id>=1001&&id<=114006&&/^[MLZ\d\s.,-]+$/i.test(d)))throw Error('Edition geometry invalid');
    return j;
  }
  function transformed(j){
    const [[a,b,c],[d,e,f]]=j.matrix;
    return j.paths.map(([id,shape])=>{
      const tokens=shape.match(/[MLZ]|-?(?:\d+\.?\d*|\.\d+)/gi),out=[];
      for(let i=0;i<tokens.length;){const tok=tokens[i++];if(/[MLZ]/.test(tok)){out.push(tok);continue;}const x=+tok,y=+tokens[i++];if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('Bad verse coordinates');out.push((a*x+b*y+c).toFixed(3),(d*x+e*y+f).toFixed(3));}
      return `<path class="ayahPolygon" number="${String(id).padStart(6,'0')}" d="${out.join(' ')}"/>`;
    }).join('');
  }
  const dataUrl=blob=>new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>fail(r.error);r.readAsDataURL(blob);});
  async function obtain(p,{signal}={}){
    const [m,cache]=await Promise.all([manifest(),caches.open(CACHE)]),row=m.pages[p-1];if(!row)throw Error('Invalid edition page');
    const [png,geo]=await Promise.all([bytes(cache,name(p,'png'),row[0],row[1],signal),geometry(cache,p,row,signal)]);
    assertActive(signal);const j=unpackGeometry(geo,p),[w,hh]=j.paper,[x,y,r,b]=j.image;
    const top=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hh}" width="${w}" height="${hh}">`;
    const art=`${top}<rect width="100%" height="100%" fill="white"/><image x="${x}" y="${y}" width="${r-x}" height="${b-y}" href="${await dataUrl(new Blob([png],{type:'image/png'}))}" preserveAspectRatio="none"/></svg>`;
    return {bytes:png,svg:new Blob([art],{type:'image/svg+xml'}),source:top+transformed(j)+'</svg>',printed1441:true};
  }
  async function inventory(){const [m,c]=await Promise.all([manifest(),caches.open(CACHE)]),keys=new Set((await c.keys()).map(k=>k.url));const saved=[];let remaining=0;for(let p=1;p<=604;p++){const page=m.pages[p-1];if(keys.has(url(name(p,'png')))&&keys.has(url(name(p,'json'))))saved.push(p);else remaining+=(keys.has(url(name(p,'png')))?0:page[1])+(keys.has(url(name(p,'json')))?0:page[3]);}return {saved,remaining,total:m.bytes};}
  async function storagePlan(pages){
    const [m,c,storage]=await Promise.all([manifest(),caches.open(CACHE),navigator.storage?.estimate?.().catch(()=>null)]), keys=new Set((await c.keys()).map(k=>k.url));
    const need=pages.reduce((sum,p)=>{const v=m.pages[p-1];if(!v)throw Error('Invalid edition range');return sum+(keys.has(url(name(p,'png')))?0:v[1])+(keys.has(url(name(p,'json')))?0:v[3]);},0);
    // Where the browser does not report quota, allow one explicit page only, bounded by the pinned size.
    if(need&&!storage?.quota&&pages.length!==1)throw new DOMException('Storage estimate unavailable','NotSupportedError');
    const room=storage?Math.max(0,storage.quota-storage.usage):0;
    if(need&&storage?.quota&&room<need*1.12+2_000_000)throw new DOMException('Not enough storage','QuotaExceededError');
    return {need,m,c};
  }
  async function download(pages,onStep=()=>{}){
    if(pack)throw Error('Download already running');const operation=new AbortController();pack=operation;const signal=operation.signal;
    const run=async()=>{
      const {m,c}=await storagePlan(pages);const done=new Set((await inventory()).saved);onStep(done.size);
      for(const p of pages){assertActive(signal);if(done.has(p))continue;const r=m.pages[p-1];const [png,json]=await Promise.all([bytes(c,name(p,'png'),r[0],r[1],signal),geometry(c,p,r,signal)]);unpackGeometry(json,p);assertActive(signal);
        // A page is complete only if both components are stored and verified. Interrupted writes resume safely.
        await c.put(url(name(p,'json')),new Response(json,{headers:{'Content-Type':'application/json'}}));
        await c.put(url(name(p,'png')),new Response(png,{headers:{'Content-Type':'image/png'}}));
        done.add(p);onStep(done.size);}
    };
    try{if(navigator.locks?.request)await navigator.locks.request(CACHE,{ifAvailable:true},async lock=>{if(!lock)throw new DOMException('Download in another tab','InvalidStateError');return run();});else await run();}finally{if(pack===operation)pack=null;}
  }
  window.privatePrint1441=Object.freeze({obtain,manifest,inventory,download,stop,unpackGeometry,transformed,cacheName:CACHE});
})();
