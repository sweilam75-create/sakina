// UI helpers for licensed lexical evidence. No guessed lemma-to-gloss mapping.
import {fold} from './core.mjs';
const alpha=(a,b)=>a.localeCompare(b,'ar');
const location=(a,b)=>a.row.id-b.row.id||(a.position||0)-(b.position||0);
export function orderWordRows(rows,order='match'){
 const sort={match:(a,b)=>(b.rank||0)-(a.rank||0)||location(a,b),mushaf:location,reverse:(a,b)=>location(b,a),alphabetic:(a,b)=>alpha(a.word||a.form||a.row.text,b.word||b.form||b.row.text)||location(a,b)}[order]||location;
 return [...rows].sort(sort);
}
export function derivationGroups(items,surah=0,order='count'){
 const groups=new Map();
 for(const x of items){if(surah&&x.row.s!==surah)continue;const g=groups.get(x.lemma)||{lemma:x.lemma,items:[],forms:new Set()};g.items.push(x);g.forms.add(x.form);groups.set(x.lemma,g);}
 return [...groups.values()].sort((a,b)=>order==='alphabetic'?alpha(a.lemma,b.lemma):order==='mushaf'?a.items[0].row.id-b.items[0].row.id||a.items[0].position-b.items[0].position:b.items.length-a.items.length||alpha(a.lemma,b.lemma));
}
function strictWord(s){return String(s).normalize('NFC').replace(/\u0640/gu,'').replace(/\p{M}/gu,'').replace(/[ۥۦۨۧ]/gu,'').replaceAll('ٱ','ا');}
export function wordEvidence(entries,row,token){
 // Ibn al-Ha'im entries point to an ayah, not to individual word offsets. An automatic link is allowed
 // only for an exact single headword that occurs once in that same ayah. No whole-phrase/fuzzy inference.
 if(!row||!token)return null;const key=strictWord(token);if(!/^[\p{L}]+$/u.test(key))return null;
 const words=row.text.trim().split(/\s+/u).map(strictWord);
 if(words.filter(w=>w===key).length!==1)return null;
 const match=entries.filter(([id,w])=>id===row.id&&strictWord(w)===key);
 return match.length===1?match[0]:null;
}
const reviewedUmm={root:'أ.م.م',overview:[2128,7],samples:[[2134,2],[11008,6]]};
export function semanticExample(entries,morph){
 const items=morph.byRoot.get(reviewedUmm.root)||[];
 const at=([id,p])=>items.find(x=>x.row.id===id&&x.position===p);
 const overview=at(reviewedUmm.overview),contexts=reviewedUmm.samples.map(at);
 if(!overview||contexts.some(x=>!x||x.lemma!==overview.lemma))return null;
 const refs=[overview,...contexts].map(x=>{
  const key=fold(x.lemma),matches=entries.filter(([id,w,meaning])=>id===x.row.id&&fold(w).split(' ').includes(key)&&typeof meaning==='string'&&meaning.trim());
  return matches.length===1?matches[0]:null;
 });
 if(refs.some(x=>!x))return null;
 return {overview:{...overview,root:reviewedUmm.root,entry:refs[0]},contexts:contexts.map((x,i)=>({...x,root:reviewedUmm.root,entry:refs[i+1]}))};
}
export function pickContext(items,chosen){
 const same=items.find(x=>x.row.id===chosen.row.id);
 if(same?.key===chosen.key)return items.filter(x=>x!==same);
 if(same)return items.map(x=>x===same?chosen:x);
 return [...items.slice(-1),chosen];
}
