// Installed module revision: 8b5e2c4a9d1f7b3e6c0a8d5f2b9e7c4a1d6f3b8e5c2a9d7f4b1e8c6a3d0f5b2e
// Map bundle revision: fc6ae279d6781079d4d0ccc9365b17f17f2dc83531245bc78b54036e575b37b7
const LEARNING='sakina-learning-shell-v1';
const scope=self.registration.scope;
const paths=['hub.html','learn.css','app.mjs','core.mjs','data.mjs','phase2-content.mjs','phase3-content.mjs','morph.mjs','words.mjs','morph-v1.json.gz','MAQAM-NOTICE.md','personal.mjs','audio.mjs','../verse-audio-source.mjs','mushaf-bridge.js','../data/quran.json','../data/print/hafs-v1_1_1/manifest.json','../data/study/v1/manifest.json','../recitation-pilot/range-sizes.json','../fonts/AmiriQuran-Regular.ttf','../icons/favicon-32.png?v=81775373228d'];
const shell=new Map(paths.map(p=>{const u=new URL(p,scope);return [u.pathname,u.href];}));
self.addEventListener('install',e=>e.waitUntil(caches.open(LEARNING).then(c=>c.addAll([...shell.values()].map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url),key=shell.get(u.pathname);if(u.origin!==location.origin||!key)return;e.respondWith((async()=>{const c=await caches.open(LEARNING);return await c.match(key)||await fetch(e.request);})());});
