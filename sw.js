const SHELL='tilawa-shell-v1';
const FONTS='tilawa-fonts-v1';
const PRECACHE=[
  './','index.html','styles.css','app.js','manifest.webmanifest',
  'data/quran.json','data/reciters.json','data/adhkar.json',
  'icons/icon-192.png','icons/icon-512.png'
];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(SHELL).then(c=>c.addAll(PRECACHE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(k=>![SHELL,FONTS,'tilawa-audio-v1'].includes(k)).map(k=>caches.delete(k))
  )).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(url.origin===location.origin){
    e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request)));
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
    e.respondWith(caches.open('tilawa-audio-v1').then(async c=>{
      const hit=await c.match(e.request);
      return hit||fetch(e.request);
    }));
  }
});
