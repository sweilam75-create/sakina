const SHELL='sakina-shell-v34';
const FONTS='sakina-fonts-v1';
const AUDIO='tilawa-audio-v1';
const PRECACHE=[
  './','index.html','art/ayah-medallion.svg','art/page-frame-sakina.svg','fonts/AmiriQuran-Regular.ttf','fonts/AmiriQuran-OFL.txt','styles.css','app.js','print-view.js','printed-study.js','data/study/v1/manifest.json','data/print/hafs-v1_1_1/manifest.json','manifest.webmanifest',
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
  e.waitUntil(ensureCache().then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(k=>k.startsWith('sakina-shell-')&&k!==SHELL).map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
      .then(async()=>{
        const missing=await ensureCache();
        broadcast({type:missing.length?'CACHE_INCOMPLETE':'SW_READY',missing});
      })
  );
});

// --- test hook: client-scoped simulated offline, auto-resets (never persists for real use) ---
const simOffline=new Map();
self.addEventListener('message',e=>{
  const src=e.source&&e.source.id;
  if(e.data&&e.data.type==='SIMULATE_OFFLINE'&&src){
    if(e.data.on){simOffline.set(src,Date.now());setTimeout(()=>simOffline.delete(src),45000);}
    else simOffline.delete(src);
    e.source.postMessage({type:'SIMULATE_OFFLINE_ACK',on:simOffline.has(src)});
    return;
  }
  if(e.data&&e.data.type==='ENSURE_CACHE'&&src){
    ensureCache((d,t)=>e.source.postMessage({type:'CACHE_PROGRESS',done:d,total:t}))
      .then(missing=>e.source.postMessage({type:missing.length?'CACHE_INCOMPLETE':'SW_READY',missing}));
  }
});
function isSimOff(){ // any client asked; self-expiring
  const now=Date.now();
  for(const [k,t] of simOffline){ if(now-t>45000)simOffline.delete(k); }
  return simOffline.size>0;
}

async function networkFirst(req){
  try{
    if(isSimOff())throw new Error('simulated offline');
    const r=await fetch(req,{cache:'no-cache'});
    if(r&&r.ok){const c=await caches.open(SHELL);c.put(req,r.clone());}
    return r;
  }catch(e){
    const hit=await caches.match(req,{ignoreSearch:true});
    if(hit)return hit;
    return new Response('offline',{status:503,statusText:'Offline'});
  }
}
async function cacheFirst(req){
  const hit=await caches.match(req,{ignoreSearch:true});
  if(hit)return hit;
  if(isSimOff())return new Response('offline',{status:503,statusText:'Offline'});
  const r=await fetch(req);
  if(r&&r.ok){const c=await caches.open(SHELL);c.put(req,r.clone());}
  return r;
}

self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);

  // The recitation route has its own scoped worker and opt-in storage.
  if(url.origin===location.origin&&url.pathname.startsWith(new URL('recitation-pilot/',self.registration.scope).pathname))return;

  if(e.request.mode==='navigate'){
    e.respondWith((async()=>{
      if(!isSimOff()){
        try{
          const r=await fetch(e.request,{cache:'no-cache'});
          if(r&&r.ok){
            const p=new URL(e.request.url).pathname;
            if(p.endsWith('/')||p.endsWith('/index.html')){const copy=r.clone();caches.open(SHELL).then(c=>c.put('index.html',copy));}
          }
          return r;
        }catch(err){/* fall through to cache */}
      }
      return (await caches.match('index.html'))||(await caches.match('./'))||new Response('offline',{status:503});
    })());
    return;
  }

  if(url.origin===location.origin){
    // Printed pages are cached only after the reader explicitly downloads them.
    if(/\/data\/print\/hafs-v1_1_1\/\d{3}\.svg\.gz$/.test(url.pathname)){
      e.respondWith(isSimOff()?Promise.resolve(new Response('offline',{status:503})):fetch(e.request));return;
    }
    if(/\/data\/study\/v1\/[^/]+\.json\.gz$/.test(url.pathname)){
      e.respondWith(isSimOff()?Promise.resolve(new Response('offline',{status:503})):fetch(e.request));return;
    }
    // Optional books are stored only after an explicit download.
    if(url.pathname.includes('/data/tafsir/')&&url.pathname.endsWith('.json.gz')){
      e.respondWith(isSimOff()?Promise.resolve(new Response('offline',{status:503})):fetch(e.request));return;
    }
    if(/\.(js|css|webmanifest)$/.test(url.pathname)){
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
      if(isSimOff())return new Response('offline',{status:503});
      try{const r=await fetch(e.request);c.put(e.request,r.clone());return r;}
      catch(err){return new Response('offline',{status:503});}
    }));
    return;
  }

  if(url.hostname==='cdn.mp3quran.net'){
    e.respondWith(caches.open(AUDIO).then(async c=>{
      const hit=await c.match(e.request);
      if(hit)return hit;
      if(isSimOff())return new Response('offline',{status:503});
      return fetch(e.request);
    }));
  }
});
