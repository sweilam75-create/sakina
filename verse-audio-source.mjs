/* Shared original Hafs verse recordings and existing offline cache. */
const AUDIO_KEY='sakina-learn-audio-v1';
const dirs={husary:'Husary_128kbps',minshawi:'Minshawy_Murattal_128kbps'};
export const names={husary:'محمود خليل الحصري',minshawi:'محمد صديق المنشاوي'};
const pad=n=>String(n).padStart(3,'0');
const urlFor=(voice,row)=>`https://cdn.mp3quran.net/verse/data/${dirs[voice]}/${pad(row.s)}${pad(row.a)}.mp3`;
const oldAudio='sakina-tilawa-pilot-audio-v1';
let catalog;
const loadCatalog=()=>catalog||=(fetch(new URL('recitation-pilot/range-sizes.json', import.meta.url),{credentials:'omit'}).then(r=>{if(!r.ok)throw Error('catalog');return r.json();}).catch(e=>{catalog=null;throw e;}));
export async function verseBytes(voice,row,{signal,save=false,progress}={}){
 const sizes=await loadCatalog(),length=sizes[voice]?.[pad(row.s)]?.[pad(row.a)],url=urlFor(voice,row);
 if(!Number.isSafeInteger(length)||length<200||length>11000000)throw Error('ref');
 async function checked(res){if(!res?.ok||!res.headers.get('content-type')?.includes('audio/mpeg'))return null;const a=await res.arrayBuffer();return a.byteLength===length?a:null;}
 const local=await caches.open(AUDIO_KEY).catch(()=>null),prior=await caches.keys().then(keys=>keys.includes(oldAudio)?caches.open(oldAudio):null).catch(()=>null);
 const ours=await checked(await local?.match(url));if(ours)return ours;
 const old=await checked(await prior?.match(url));
 if(save){if(!local)throw Error('cache');const existing=(await local.keys()).length;if(existing>=200)throw Error('limit');const q=await navigator.storage?.estimate?.().catch(()=>null);if(q?.quota&&q.quota-q.usage<length*1.2)throw Error('quota');}
 const bytes=old||await checked(await fetch(url,{method:'GET',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal}));if(!bytes)throw Error('network');
 if(save){signal?.throwIfAborted();await local.put(url,new Response(bytes,{headers:{'Content-Type':'audio/mpeg'}}));progress?.();}
 return bytes;
}
