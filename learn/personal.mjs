export const LEARN_KEY='sakina-learn-v1';
export const LEGACY_KEYS=Object.freeze(['sakinaPrintMarks','sakinaLastPrintedPage','sakinaPrintAutoPaused','adhkar-morning','adhkar-evening','adhkar-sleep','wbDismissed','sakinaReadingAppearance','marks','lastPage','lastShortSurah','tafsirBook','tajOn']);
export const THEME_KEY='sakina-app-theme-v1';
export const AUDIO_KEY='sakina-learn-audio-v1';
const goodId=x=>typeof x==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(x);
const validTime=x=>Number.isSafeInteger(x)&&x>0&&x<9e12;
const clean=(x,max)=>typeof x==='string'?x.trim().slice(0,max):'';
export const empty=()=>({version:1,rev:0,notes:[],opened:[],pinned:[],studied:[],words:[],attempts:[],goals:{verses:0,pages:0,reflections:0},readPages:[],audio:{favorites:[],last:null},theme:'system'});
const uniq=(items,key)=>[...new Map(items.map(x=>[key(x),x])).values()];
function filterIds(xs,index,max){return Array.isArray(xs)?[...new Set(xs.filter(n=>index.byId.has(n)))].slice(-max):[];}
export const GOAL_LIMITS=Object.freeze({verses:6236,pages:604,reflections:700});
const counted=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max?x:0;
function readingPages(a){return Array.isArray(a)?[...new Set(a.filter(x=>counted(x,604)>0))]:[];}
export function goalProgress(d){return {verses:d.studied.length,pages:d.readPages.length,reflections:d.notes.filter(n=>n.kind==='تدبر').length};}
function trackableAudio(x,index){return x&&['husary','minshawi'].includes(x.reciter)&&index.byId.has(x.from)&&index.byId.has(x.to)&&Math.floor(x.from/1000)===Math.floor(x.to/1000)&&x.to>=x.from&&x.to-x.from<=29;}
export function validate(raw,index){
 if(!raw||typeof raw!=='object'||raw.version!==1||!Array.isArray(raw.notes)||!Array.isArray(raw.opened)||!Array.isArray(raw.studied)||!Array.isArray(raw.words)||!Array.isArray(raw.attempts)||!Array.isArray(raw.audio?.favorites)||!raw.goals)throw Error('format');
 const d=empty();d.rev=Number.isSafeInteger(raw.rev)&&raw.rev>=0?raw.rev:0;
 if(raw.notes.length>700||raw.attempts.length>800||raw.words.length>2500||raw.audio.favorites.length>350)throw Error('limit');
 d.notes=uniq(raw.notes.map(n=>{if(!goodId(n?.id)||!validTime(n?.updated)||typeof n.body!=='string'||!n.body.trim()||n.body.length>3000||!['فائدة','تدبر','سؤال'].includes(n.kind)||n.ayah!==null&&!index.byId.has(n.ayah)||n.surah!=null&&(!index.surahs.has(n.surah)||n.ayah!==null))throw Error('note');return {id:n.id,body:clean(n.body,3000),kind:n.kind,ayah:n.ayah,surah:n.surah??null,updated:n.updated};}),x=>x.id);
 d.opened=filterIds(raw.opened,index,6236);d.pinned=filterIds(raw.pinned,index,6236);d.studied=filterIds(raw.studied,index,6236);
 d.words=uniq(raw.words.map(x=>{if(!index.byId.has(x?.id)||typeof x?.word!=='string'||!x.word.trim()||x.word.length>120)throw Error('word');return {id:x.id,word:x.word};}),x=>`${x.id}:${x.word}`);
 d.attempts=uniq(raw.attempts.map(x=>{if(!goodId(x?.id)||!goodId(x.quiz)||!validTime(x.ts)||typeof x.correct!=='boolean')throw Error('quiz');return {id:x.id,quiz:x.quiz,ts:x.ts,correct:x.correct};}),x=>x.id);
 for(const [key,max] of Object.entries(GOAL_LIMITS))d.goals[key]=counted(raw.goals[key],max);
 d.readPages=readingPages(raw.readPages);
 d.audio.favorites=uniq(raw.audio.favorites.filter(x=>trackableAudio(x,index)).map(x=>({reciter:x.reciter,from:x.from,to:x.to})),x=>`${x.reciter}:${x.from}:${x.to}`).slice(-350);
 const t=raw.audio.last;if(t&&trackableAudio(t,index)&&index.byId.has(t.ayah)&&t.ayah>=t.from&&t.ayah<=t.to&&Number.isFinite(t.seconds)&&t.seconds>=0&&t.seconds<=1800)d.audio.last={reciter:t.reciter,from:t.from,to:t.to,ayah:t.ayah,seconds:t.seconds,...(t.completed===true?{completed:true}:{})};
 d.theme=['light','dark','system'].includes(raw.theme)?raw.theme:'system';return d;
}
export function store(storage,index){
 function read(){const raw=storage.getItem(LEARN_KEY);return raw===null?empty():validate(JSON.parse(raw),index);}
 function change(fn){const data=read();const next=fn(data)??data;next.rev=data.rev+1;const result=validate(next,index),serial=JSON.stringify(result);if(serial.length>3100000)throw Error('limit');storage.setItem(LEARN_KEY,serial);return result;}
 return {read,change};
}
export function portable(storage,index){const legacy={};for(const k of LEGACY_KEYS){const v=storage.getItem(k);if(v!==null&&v.length<500000)legacy[k]=v;}return {schema:'sakina-local-1',exported:new Date().toISOString(),baseline:'hafs-v1_1_1',legacy,learn:store(storage,index).read()};}
export function backupInput(text,index){if(typeof text!=='string'||text.length>3800000)throw Error('limit');const o=JSON.parse(text);if(o?.schema!=='sakina-local-1'||o.baseline!=='hafs-v1_1_1')throw Error('format');return validate(o.learn,index);}
// This import never writes or erases any pre-existing Sakina localStorage key.
export function merge(current,incoming){const map=new Map(current.notes.map(x=>[x.id,x]));let conflicts=0,added=0;
 for(const x of incoming.notes){if(map.has(x.id)){const y=map.get(x.id);if(x.body!==y.body||x.kind!==y.kind||x.ayah!==y.ayah||x.surah!==y.surah)conflicts++;continue;}map.set(x.id,x);added++;}
 const d={...current,notes:[...map.values()],opened:[...new Set([...current.opened,...incoming.opened])],pinned:[...new Set([...current.pinned,...incoming.pinned])],studied:[...new Set([...current.studied,...incoming.studied])],readPages:readingPages([...current.readPages,...incoming.readPages]),words:uniq([...incoming.words,...current.words],x=>`${x.id}:${x.word}`),attempts:uniq([...incoming.attempts,...current.attempts],x=>x.id),audio:{...current.audio,favorites:uniq([...incoming.audio.favorites,...current.audio.favorites],x=>`${x.reciter}:${x.from}:${x.to}`)}};
 return {data:d,added,conflicts};
}
