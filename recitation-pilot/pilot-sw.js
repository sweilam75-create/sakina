const SHELL='sakina-tilawa-pilot-shell-v2', MODEL='sakina-tilawa-pilot-model-v1';
const shell=['pilot.html','section.css','section.js?v=2','range-sizes.json','range-engine.js','../data/quran.json','../fonts/AmiriQuran-Regular.ttf'];
const url=p=>new URL(p,self.registration.scope).href;
const core=new Set(shell.map(url)), model=new Set(["vendor/tilawa/v3/models/tilawa-v3-lite-c16-l256-int8/1/model.onnx","vendor/tilawa/v3/models/tilawa-v3-lite-c16-l256-int8/1/manifest.json","vendor/tilawa/v3/reference/ref-v3.json","vendor/tilawa/v3/runtime/ort/1.30.0/ort-wasm-simd-threaded.jsep.mjs","vendor/tilawa/v3/runtime/ort/1.30.0/ort-wasm-simd-threaded.jsep.wasm","vendor/tilawa/v3/models/tilawa-v3-full-c16-l256-int8/1/model.onnx","vendor/tilawa/v3/models/tilawa-v3-full-c16-l256-int8/1/manifest.json"].map(url));
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(shell.map(p=>new Request(url(p),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.delete('sakina-tilawa-pilot-shell-v1').then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);if(u.origin!==location.origin)return;const key=r.mode==='navigate'&&u.pathname===new URL(url('pilot.html')).pathname?url('pilot.html'):u.href;
if(model.has(key)){e.respondWith((async()=>{const c=await caches.open(MODEL);const hit=await c.match(key);return hit||(r.cache==='no-store'?fetch(r):new Response('Package not ready',{status:503}));})());return;}
if(core.has(key)){e.respondWith((async()=>{const c=await caches.open(SHELL);return (await c.match(key))||fetch(r);})());}
});