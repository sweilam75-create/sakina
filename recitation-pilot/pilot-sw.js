// Installed recorder UI revision: 79049961749264ed05908af1af37b75defeb91c7a78087a1687f931c4a644ac3
const SHELL='sakina-tilawa-pilot-shell-v4', MODEL='sakina-tilawa-pilot-model-v1';
const shell=['pilot.html','recitation.html','section.css','section.js?v=3','section.js?v=4','range-sizes.json','range-engine.js?v=3','range-engine.js?v=4','../data/quran.json','../fonts/AmiriQuran-Regular.ttf','../icons/favicon-32.png?v=81775373228d'];
const url=p=>new URL(p,self.registration.scope).href;
const core=new Set(shell.map(url)), model=new Set(["vendor/tilawa/v3/models/tilawa-v3-lite-c16-l256-int8/1/model.onnx","vendor/tilawa/v3/models/tilawa-v3-lite-c16-l256-int8/1/manifest.json","vendor/tilawa/v3/reference/ref-v3.json","vendor/tilawa/v3/runtime/ort/1.30.0/ort-wasm-simd-threaded.jsep.mjs","vendor/tilawa/v3/runtime/ort/1.30.0/ort-wasm-simd-threaded.jsep.wasm","vendor/tilawa/v3/models/tilawa-v3-full-c16-l256-int8/1/model.onnx","vendor/tilawa/v3/models/tilawa-v3-full-c16-l256-int8/1/manifest.json"].map(url));
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(shell.map(p=>new Request(url(p),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);if(u.origin!==location.origin)return;const pages=new Set([url('pilot.html'),url('pilot-v3.html')].map(p=>new URL(p).pathname));const key=r.mode==='navigate'?(pages.has(u.pathname)?url('pilot.html'):u.pathname===new URL(url('recitation.html')).pathname?url('recitation.html'):u.href):u.href;
if(model.has(key)){e.respondWith((async()=>{const c=await caches.open(MODEL);const hit=await c.match(key);return hit||(r.cache==='no-store'?fetch(r):new Response('Package not ready',{status:503}));})());return;}
if(core.has(key)){e.respondWith((async()=>{const c=await caches.open(SHELL);return (await c.match(key))||fetch(r);})());}
});