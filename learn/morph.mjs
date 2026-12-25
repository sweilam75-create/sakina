// MAQAM annotations, © 2026 NYU Abu Dhabi, CC BY 4.0. See MAQAM-NOTICE.md.
const rootForm=/^[\u0621-\u064a](?:\.[\u0621-\u064a]){1,4}$/u;
const revision='2e52c1354a901e998a311c94f43d14c99f467f6f';
export const MAQAM={source:'https://github.com/CAMeL-Lab/MAQAM-Quranic-Corpus',paper:'https://aclanthology.org/2026.arabicnlp-main.11/',tanzil:'https://tanzil.net/docs/text_license',revision:`https://github.com/CAMeL-Lab/MAQAM-Quranic-Corpus/commit/${revision}`};
const token=s=>[...s.normalize('NFC')].filter(c=>/\p{L}/u.test(c)&&!'ـۥۦۨۧ'.includes(c)).join('').replaceAll('ٱ','ا');
const tokens=s=>s.split(/\s+/u).filter(token);
export function verseTokenSpan(text,position){
 if(!Number.isInteger(position)||position<1)return null;
 let i=0;for(const m of text.matchAll(/\S+/gu))if(token(m[0])&&++i===position)return [m.index,m.index+m[0].length];
 return null;
}
const queryKey=s=>token(s).replaceAll('أ','ا').replaceAll('إ','ا').replaceAll('آ','ا').replaceAll('ى','ي');
export function buildMorph(bundle,ix){
 if(bundle?.version!==1||bundle.sourceRevision!==revision||!Array.isArray(bundle.rows)||bundle.rows.length!==47659||!Array.isArray(bundle.omittedVerses)||bundle.omittedVerses.length!==276)throw Error('MAQAM format');
 const byRoot=new Map(), byText=new Map(), verses=new Map(), omitted=new Set(bundle.omittedVerses);let previous=0;
 for(const [id,n,root,lemma] of bundle.rows){
  const row=ix.byId.get(id);if(!row||omitted.has(id)||!Number.isInteger(n)||n<1||n>999||id*1000+n<=previous||!rootForm.test(root)||typeof lemma!=='string'||!lemma.trim())throw Error('MAQAM annotation');
  let words=verses.get(id);if(!words)verses.set(id,words=tokens(row.text));const form=words[n-1];if(!form)throw Error('MAQAM position');previous=id*1000+n;
  const items=byRoot.get(root)||[];items.push({row,position:n,form,lemma});byRoot.set(root,items);
  for(const key of new Set([root,form,lemma].map(queryKey))){const roots=byText.get(key)||new Set();roots.add(root);byText.set(key,roots);}
 }
 if(byRoot.size!==1713||verses.size!==5940||bundle.versesWithRoots!==verses.size||bundle.alignedVerses+omitted.size!==ix.byId.size||[...omitted].some(id=>!ix.byId.has(id)))throw Error('MAQAM coverage');
 return {byRoot,byText,verses,omitted,aligned:bundle.alignedVerses};
}
export function rootsFor(morph,query,s=0){
 const exact=query.trim().split(/[ .·\-]+/u).join('.');
 const roots=rootForm.test(exact)&&morph.byRoot.has(exact)?[exact]:[...(morph.byText.get(queryKey(query))||[])].sort((a,b)=>a.localeCompare(b,'ar'));
 return roots.filter(root=>!s||morph.byRoot.get(root).some(x=>x.row.s===s));
}
let cache;
export function loadMorph(ix){
 if(!cache)cache=(async()=>{const r=await fetch(new URL('./morph-v1.json.gz',import.meta.url));if(!r.ok||!r.body||!globalThis.DecompressionStream)throw Error('MAQAM file unavailable');
 const data=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();return buildMorph(data,ix);})().catch(e=>{cache=null;throw e;});
 return cache;
}
