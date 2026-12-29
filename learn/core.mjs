export const BOOKS=Object.freeze([
 ['m','التفسير الميسر','نخبة من العلماء','مركز تفسير للدراسات القرآنية'],
 ['k','تفسير ابن كثير','إسماعيل بن عمر بن كثير','مركز تفسير للدراسات القرآنية'],
 ['t','جامع البيان','محمد بن جرير الطبري','مركز تفسير للدراسات القرآنية'],
 ['b','معالم التنزيل','الحسين بن مسعود البغوي','مركز تفسير للدراسات القرآنية'],
 ['s','تيسير الكريم الرحمن','عبد الرحمن السعدي','مركز تفسير للدراسات القرآنية']
]);
export const TAFSIR_SOURCE='https://huggingface.co/datasets/tafsircenter/tafsir-mcp-data';
export const WORD_SOURCE='https://quranpedia.net/book/327';
export const LICENSE='https://creativecommons.org/licenses/by/4.0/';
export const ar=n=>Number(n).toLocaleString('ar-SA',{useGrouping:false});
export function digits(s){return String(s).replace(/[٠-٩۰-۹]/g,x=>String(x.charCodeAt(0)-(x>='۰'?0x06f0:0x0660)));}
// Search folding is never used to display or replace the original ayah string.
export function fold(s){return digits(s).normalize('NFC').replace(/و\u0670/g,'ا').replace(/[\p{M}\u0640\u06dd-\u06df\u06e5\u06e6\u06e9]/gu,'').replace(/[أإآٱ]/g,'ا').replace(/[ىی]/g,'ي').replace(/ة/g,'ه').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');}
const foldAlt=s=>fold(String(s).normalize('NFC').replace(/و\u0670/g,'ا').replace(/([ىی])\u0670/g,'$1').replace(/\u0670/g,'ا'));
export const verseId=(s,a)=>s*1000+a;
export const parts=id=>[Math.floor(id/1000),id%1000];
export function parseRef(s){const x=digits(String(s).trim()).match(/^(\d{1,3})\s*[:：\/]\s*(\d{1,3})$/);return x?verseId(+x[1],+x[2]):null;}
export function createIndex(chapters,starts){
 if(chapters.length!==114||starts.length!==604||starts[0]!==1001)throw Error('index');
 const verses=[],byId=new Map(),surahs=new Map();
 for(let i=0;i<114;i++){const c=chapters[i]; if(c.n!==i+1||!Array.isArray(c.ayahs))throw Error('surah');const chapter={...c,key:fold(c.name)};surahs.set(c.n,chapter);for(const [j,text] of c.ayahs.entries()){const id=verseId(c.n,j+1),row={id,s:c.n,a:j+1,text,key:fold(text),alt:foldAlt(text)};verses.push(row);byId.set(id,row);}}
 if(verses.length!==6236||!starts.every((n,i)=>byId.has(n)&&(!i||n>starts[i-1])))throw Error('verse-index');
 return {verses,byId,surahs,page(id){if(!byId.has(id))return null;let a=0,b=starts.length;while(a+1<b){const m=(a+b)>>1;if(starts[m]<=id)a=m;else b=m;}return a+1;}};
}
const phrase=(hay,q)=>` ${hay} `.includes(` ${q} `);
export function searchVerses(index,query,s=0,{exact=false,limit=60}={}){
 const ref=parseRef(query),q=fold(query),qa=foldAlt(query),chapter=Number(s)||0;
 if(ref){const hit=index.byId.get(ref);return {total:hit&&(!chapter||hit.s===chapter)?1:0,rows:hit&&(!chapter||hit.s===chapter)?[hit]:[]};}
 if(q.length<2)return {total:0,rows:[]};
 const rows=[];let total=0;
 for(const row of index.verses)if((!chapter||row.s===chapter)&&[row.key,row.alt].some(h=>[q,qa].some(term=>exact?phrase(h,term):h.includes(term)))){total++;if(rows.length<limit)rows.push(row);}
 return {total,rows};
}
export function searchChapter(index,query){const q=fold(query);if(!q)return [];return [...index.surahs.values()].filter(s=>String(s.n)===q||s.key.includes(q));}
export function tafsirAt(data,key,a){const rows=data?.[key],offset=a-1;if(!Array.isArray(rows)||offset<0||offset>=rows.length)return null;let p=offset;const seen=new Set;while(Number.isInteger(rows[p])&&!seen.has(p)){seen.add(p);p=rows[p];if(p<0||p>=rows.length)return null;}return typeof rows[p]==='string'&&rows[p].trim()?{text:rows[p],shared:p!==offset,sourceAyah:p+1}:null;}
const byteCap=4200000;
export function studyStore(base='../data/study/v1/'){
 const mUrl=new URL(base+'manifest.json',location.href), getUrl=n=>new URL(n,mUrl).href;let manifest,cachePromise;const memo=new Map();
 async function getManifest(){if(!manifest)manifest=fetch(mUrl).then(async r=>{if(!r.ok)throw Error('manifest');const m=await r.json(), entries=Object.entries(m.files||{});if(m.version!==1||entries.length!==115||!m.files['words.json.gz']||!entries.every(([n,x])=>/^(?:\d{3}|words)\.json\.gz$/.test(n)&&Number.isInteger(x[0])&&x[0]>0&&x[0]<byteCap&&/^[a-f0-9]{64}$/.test(x[1])))throw Error('manifest');return m;}).catch(e=>{manifest=null;throw e;});return manifest;}
 async function verify(r,sig){if(!r?.ok)throw Error('asset');const a=await r.arrayBuffer();if(a.byteLength!==sig[0])throw Error('size');const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',a))].map(x=>x.toString(16).padStart(2,'0')).join('');if(digest!==sig[1])throw Error('digest');return a;}
 async function storage(){return cachePromise??=(typeof caches==='object'?caches.open('sakina-study-v1').catch(()=>null):Promise.resolve(null));}
 async function load(name,cachedOnly=false){
  if(cachedOnly){const m=await getManifest(),sig=m.files[name],existing=await(await storage())?.match(getUrl(name));if(!sig||!existing)return null;const bytes=await verify(existing,sig);return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();}
  if(memo.has(name))return memo.get(name);
  while(memo.size>=3)memo.delete(memo.keys().next().value);
  const request=(async()=>{const m=await getManifest(),sig=m.files[name];if(!sig)throw Error('asset');const url=getUrl(name),cache=await storage(),hit=await cache?.match(url);let bytes;
   if(hit)try{bytes=await verify(hit,sig);}catch{} // do not delete an existing cache entry in this feature
   if(!bytes){bytes=await verify(await fetch(url,{cache:'no-store',credentials:'omit'}),sig);
    // Keep what the reader has already opened so the same surah stays readable offline.
    try{await cache?.put(url,new Response(bytes.slice(0),{headers:{'Content-Type':'application/gzip'}}));}catch{}}
   return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  })().catch(e=>{if(memo.get(name)===request)memo.delete(name);throw e;});
  memo.set(name,request);return request;
 }
 const chapterName=s=>String(s).padStart(3,'0')+'.json.gz';
 return {load,chapter:s=>load(chapterName(s)),cachedChapter:s=>load(chapterName(s),true),words:()=>load('words.json.gz')};
}
export function searchWords(rows,query,index,{surah=0,mode='contains',limit=50}={}){
 const q=fold(query);if(q.length<2)return {rows:[],total:0};const found=[];
 for(const [id,word,meaning] of rows){const row=index.byId.get(id),key=fold(word);if(!row||surah&&row.s!==surah)continue;const rank=key===q?3:phrase(key,q)?2:key.includes(q)?1:0;if(rank&&(mode==='exact'?rank===3:mode==='token'?rank>=2:true))found.push({id,word,meaning,rank,row});}
 found.sort((a,b)=>b.rank-a.rank||a.id-b.id);return {rows:found.slice(0,limit),total:found.length};
}
export function searchBook(data,key,q,s,index,limit=35){q=fold(q);if(q.length<3)return {rows:[],total:0};const c=index.surahs.get(s),rows=[];let total=0;
 for(let a=1;a<=c.ayahs.length;a++){const hit=tafsirAt(data,key,a);if(hit&&fold(hit.text).includes(q)){total++;if(rows.length<limit)rows.push({row:index.byId.get(verseId(s,a)),...hit});}}return {rows,total};
}
const stopwords=new Set('ما ماذا لماذا كيف معني معاني شرح تفسير اشرح الايه ايه هذه يقول عن هل علي من في الي هو هي سبب نزول سياق وما'.split(' '));
export function retrieve(data,key,input,selected,words,index){
 const ref=parseRef(input)||selected, row=index.byId.get(ref);if(!row)return null;
 const text=fold(input);const lexical=/كلم|لفظ|مفرد/.test(text);
 if(/سبب.{0,4}نزول/.test(text)){const rows=data.asbab?.[row.a];return Array.isArray(rows)&&rows.length?{row,kind:'asbab',quotes:rows}:null;}
 if(lexical){const terms=text.split(' ').filter(t=>t.length>2&&!stopwords.has(t)&&!/كلم|لفظ|مفرد/.test(t));const matches=words.filter(([id,w])=>id===ref&&(!terms.length||terms.some(t=>fold(w).includes(t))));return matches.length?{row,kind:'words',words:matches}:null;}
 const tafsir=tafsirAt(data,key,row.a);if(!tafsir)return null;
 const generic=/^(معني|معاني|شرح|تفسير|اشرح|سياق)( (هده|هذه|الايه|الايه المحدده|الايه الحاليه))*$/.test(text)||text===''||!!parseRef(input);
 const terms=text.split(' ').filter(t=>t.length>2&&!stopwords.has(t));
 if(generic)return {row,kind:'tafsir',tafsir};
 // A topical question is only linked to this source when it has relevant passage evidence.
 const hay=fold(`${row.text} ${tafsir.text}`),coverage=terms.filter(term=>phrase(hay,term));
 if(!coverage.length||coverage.length<Math.ceil(terms.length*.55))return null;
 return {row,kind:'evidence',tafsir,terms:coverage};
}
