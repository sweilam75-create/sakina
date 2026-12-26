// Installed home revision: 9ba5fe4ea22ca20cb10e7efb4ebd0719919d963a831e81ad7d1bbb2fe3d43767
const SHELL='sakina-shell-1441-center-v5';
const HOME_UPDATE=['./','index.html','art/mumtaza-kfgqpc.svg','art/waqf-signs.svg','styles.css?v=1441-center5','app.js?v=1441-back4','print-view.js?v=1441-back4','print-edition-1441.js?v=1441-header3','printed-study.js?v=1441-back4','print-audio.mjs','verse-audio-source.mjs','learn/mushaf-bridge.js?v=1441-back4','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/maskable-192.png','icons/maskable-512.png','icons/apple-touch-icon.png','icons/favicon-32.png','icons/favicon-64.png'];
const FONTS='sakina-fonts-v1';
const AUDIO='tilawa-audio-v1';
const PRECACHE=[
  './','index.html','art/mumtaza-kfgqpc.svg','art/waqf-signs.svg','art/ayah-medallion.svg','art/page-frame-sakina.svg','fonts/AmiriQuran-Regular.ttf','fonts/AmiriQuran-OFL.txt','styles.css?v=1441-center5','app.js?v=1441-back4','print-view.js?v=1441-back4','print-edition-1441.js?v=1441-header3','printed-study.js?v=1441-back4','print-audio.mjs','verse-audio-source.mjs','learn/mushaf-bridge.js?v=1441-back4','recitation-pilot/range-sizes.json','data/print/hafs-v1_1_1/ayah-metadata.json.gz','data/print/hafs-v1_1_1/NOTICE.md','data/print/hafs-v1_1_1/SAKINA-SOURCES.md','data/print/hafs-v1_1_1/LICENSE-QURAN-WS.txt','data/study/v1/manifest.json','data/print/hafs-v1_1_1/manifest.json','manifest.webmanifest',
  'data/quran.json','data/reciters.json','data/adhkar.json','data/pages.json','data/hizb-starts.json',
  'icons/icon-192.png','icons/icon-512.png','icons/maskable-192.png','icons/maskable-512.png','icons/apple-touch-icon.png','icons/favicon-32.png','icons/favicon-64.png'
];

// --- resilient, resumable precache (atomic addAll killed installs on any single failure) ---
let precaching=null;
async function ensureCache(report){
  if(precaching)return precaching;
  precaching=(async()=>{
    const c=await caches.open(SHELL);
    let done=0;
    for(const p of PRECACHE){
      if(await c.match(p)){done++;continue;}
      let ok=false;
      for(let attempt=0;attempt<3&&!ok;attempt++){
        try{const r=await fetch(p,{cache:'no-store'});if(r&&r.ok){await c.put(p,r);ok=true;}}
        catch(e){await new Promise(r=>setTimeout(r,800*(attempt+1)));}
      }
      done++;
      if(report)report(done,PRECACHE.length);
    }
    const missing=[];
    for(const p of PRECACHE){if(!(await c.match(p)))missing.push(p);}
    precaching=null;
    return missing;
  })();
  return precaching;
}
async function broadcast(msg){
  const cs=await self.clients.matchAll();
  cs.forEach(c=>c.postMessage(msg));
}

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(SHELL).then(c=>c.addAll(HOME_UPDATE.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))).then(()=>ensureCache()).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(
    self.clients.claim()
      .then(async()=>{
        const missing=await ensureCache();
        broadcast({type:missing.length?'CACHE_INCOMPLETE':'SW_READY',missing});
      })
  );
});

self.addEventListener('message',e=>{
  if(e.data?.type==='ENSURE_CACHE'&&e.source?.id){
    e.waitUntil(ensureCache((d,t)=>e.source.postMessage({type:'CACHE_PROGRESS',done:d,total:t}))
      .then(missing=>e.source.postMessage({type:missing.length?'CACHE_INCOMPLETE':'SW_READY',missing})));
  }
});

async function networkFirst(req){
  try{
    const r=await fetch(req,{cache:'no-cache'});
    if(r&&r.ok){const c=await caches.open(SHELL);c.put(req,r.clone());}
    return r;
  }catch(e){
    const hit=await(await caches.open(SHELL)).match(req,{ignoreSearch:true})||await caches.match(req,{ignoreSearch:true});
    if(hit)return hit;
    return new Response('offline',{status:503,statusText:'Offline'});
  }
}
async function cacheFirst(req){
  const hit=await caches.match(req,{ignoreSearch:true});
  if(hit)return hit;
  const r=await fetch(req);
  if(r&&r.ok){const c=await caches.open(SHELL);c.put(req,r.clone());}
  return r;
}

self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);

  // The recitation route has its own scoped worker and opt-in storage.
  if(url.origin===location.origin&&url.pathname.startsWith(new URL('recitation-pilot/',self.registration.scope).pathname)&&!url.pathname.endsWith('/range-sizes.json'))return;

  // Separate learning scope: never send the Mushaf index as an offline hub response.
  if(url.origin===location.origin&&url.pathname.startsWith(new URL('learn/',self.registration.scope).pathname)&&!url.pathname.endsWith('/mushaf-bridge.js')){
    e.respondWith((async()=>{
      try{return await fetch(e.request,{cache:'no-cache'});}catch{}
      const learning=await caches.open('sakina-learning-shell-v1');
      return (await learning.match(e.request,{ignoreSearch:true}))||new Response('offline',{status:503});
    })());
    return;
  }

  if(e.request.mode==='navigate'){
    e.respondWith((async()=>{
      try{
        const r=await fetch(e.request,{cache:'no-cache'});
        if(r&&r.ok){
          const p=new URL(e.request.url).pathname;
          if(p.endsWith('/')||p.endsWith('/index.html')){const copy=r.clone();caches.open(SHELL).then(c=>c.put('index.html',copy));}
        }
        return r;
      }catch(err){/* fall through to cache */}
      const own=await caches.open(SHELL);return (await own.match('index.html'))||(await own.match('./'))||new Response('offline',{status:503});
    })());
    return;
  }

  if(url.origin===location.origin){
    if(/\/edition\/hafs39-1441\//.test(url.pathname))return;
    // Printed pages are cached only after the reader explicitly downloads them.
    if(/\/data\/print\/hafs-v1_1_1\/\d{3}\.svg\.gz$/.test(url.pathname)){
      e.respondWith(fetch(e.request));return;
    }
    if(/\/data\/study\/v1\/[^/]+\.json\.gz$/.test(url.pathname)){
      e.respondWith(fetch(e.request));return;
    }
    // Optional books are stored only after an explicit download.
    if(url.pathname.includes('/data/tafsir/')&&url.pathname.endsWith('.json.gz')){
      e.respondWith(fetch(e.request));return;
    }
    if(/\.(m?js|css|webmanifest)$/.test(url.pathname)){
      e.respondWith(networkFirst(e.request));
    }else{
      e.respondWith(cacheFirst(e.request));
    }
    return;
  }

  if(url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com'){
    e.respondWith(caches.open(FONTS).then(async c=>{
      const hit=await c.match(e.request);
      if(hit)return hit;
      try{const r=await fetch(e.request);c.put(e.request,r.clone());return r;}
      catch(err){return new Response('offline',{status:503});}
    }));
    return;
  }

  if(url.hostname==='cdn.mp3quran.net'){
    e.respondWith(caches.open(AUDIO).then(async c=>{
      const hit=await c.match(e.request);
      if(hit)return hit;
      return fetch(e.request);
    }));
  }
});

// Refreshed app icon asset revision: 81775373228d
