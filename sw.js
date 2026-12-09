const SHELL='sakina-shell-v3';
const FONTS='sakina-fonts-v1';
const AUDIO='tilawa-audio-v1';
const PRECACHE=[
  './','index.html','styles.css','app.js','manifest.webmanifest',
  'data/quran.json','data/reciters.json','data/adhkar.json',
  'icons/icon-192.png','icons/icon-512.png'
];

self.addEventListener('install',e=>{
  e.waitUntil(
    caches.open(SHELL)
      .then(c=>c.addAll(PRECACHE))
      .then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',e=>{
  e.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(k=>![SHELL,FONTS,AUDIO].includes(k)).map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
      .then(()=>self.clients.matchAll()).then(cs=>cs.forEach(c=>c.postMessage({type:'SW_READY'})))
  );
});

async function networkFirst(req){
  try{
    const r=await fetch(req);
    if(r&&r.ok){const c=await caches.open(SHELL);c.put(req,r.clone());}
    return r;
  }catch(e){
    const hit=await caches.match(req,{ignoreSearch:true});
    if(hit)return hit;
    throw e;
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

  // page navigations: network first, offline fallback to the cached app shell
  if(e.request.mode==='navigate'){
    e.respondWith(
      fetch(e.request).then(r=>{
        if(r&&r.ok){const copy=r.clone();caches.open(SHELL).then(c=>c.put('index.html',copy));}
        return r;
      }).catch(async()=>{
        return (await caches.match('index.html'))||(await caches.match('./'))||(await caches.match('/'));
      })
    );
    return;
  }

  if(url.origin===location.origin){
    // app code: fresh when online; data/icons: instant from cache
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
      const net=fetch(e.request).then(r=>{c.put(e.request,r.clone());return r;}).catch(()=>hit);
      return hit||net;
    }));
    return;
  }

  // audio: serve from cache if downloaded, else network (never auto-cache)
  if(url.hostname==='cdn.mp3quran.net'){
    e.respondWith(caches.open(AUDIO).then(async c=>{
      const hit=await c.match(e.request);
      return hit||fetch(e.request);
    }));
  }
});
