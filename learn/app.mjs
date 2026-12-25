import {orderWordRows,derivationGroups,wordEvidence,semanticExample,pickContext} from './words.mjs';
import {loadMorph,rootsFor,verseTokenSpan,MAQAM} from './morph.mjs';
import {BOOKS,TAFSIR_SOURCE,WORD_SOURCE,LICENSE,ar,digits,fold,parts,verseId,parseRef,createIndex,searchVerses,searchChapter,tafsirAt,studyStore,searchWords,searchBook,retrieve} from './core.mjs';
import {MAPS} from './data.mjs';
import {store,portable,backupInput,merge,LEARN_KEY,THEME_KEY,GOAL_LIMITS,goalProgress} from './personal.mjs';
import {renderAudio} from './audio.mjs';
const $=s=>document.querySelector(s), screen=$('#screen'), message=$('#message');
const sections={search:['بحث الآيات','ابحث في نص القرآن أو اذهب إلى سورة وآية بالرقم.'],map:['خريطة السور','تتبّع مقاطع السورة، وافتح المصحف أو تفسير المقطع.'],words:['كنوز الكلمات','قارن معاني الألفاظ في مصادرها، واعرض مواضعها والجذور الموثقة في الفهرس اللغوي.'],library:['مكتبة التفسير','ابحث في التفاسير الخمسة المرتبطة بالآيات.'],teacher:['المعلم القرآني','خطوات فهم الآية واسترجاع نصوص موثقة دون إنشاء تفسير جديد.'],notes:['دفتر التدبر','ملاحظاتك الخاصة، مرتبطة بالآية ومحفوظة على هذا المتصفح.'],journey:['رحلتي مع القرآن','تابع ما فتحته أو سجلته بنفسك، وضع هدفًا يناسبك.'],audio:['استماع الآيات','استمع لآية أو نطاق صغير بصوت الحصري أو المنشاوي.']};
let ix, personal, data=studyStore(), view=0, cleanUp=()=>{}, lastError='';
function text(t){return document.createTextNode(String(t));}
function el(tag,props={},...kids){const n=document.createElement(tag);for(const [k,v] of Object.entries(props))if(v!==null&&v!==undefined){if(k==='class')n.className=v;else if(k.startsWith('on')&&typeof v==='function')n.addEventListener(k.slice(2),v);else n.setAttribute(k,String(v));}for(const child of kids.flat(Infinity))if(child!==null&&child!==undefined)n.append(child instanceof Node?child:text(child));return n;}
const btn=(name,click,main=false)=>el('button',{type:'button',class:main?'primary':null,onclick:click},name);
const link=(name,href,styled=true)=>el('a',{href,class:styled?'btn':null},name);
const paragraph=(s,cls)=>el('p',{class:cls},s);
const action=(...items)=>el('div',{class:'actions'},items);
const panel=(...items)=>el('div',{class:'panel'},items);
const quote=s=>el('blockquote',{class:'quote'},s);
const card=(...items)=>el('article',{class:'card'},items);
const grid=(...items)=>el('div',{class:'grid'},items);
const quran=s=>paragraph(s,'quran');
const status=(s='')=>{message.textContent=s;};
const warn=s=>el('div',{class:'panel warn',role:'status'},paragraph(s));
let fieldId=0;
function field(label,element){const id='learn-field-'+(++fieldId);element.id=id;return el('div',{class:'field'},el('label',{for:id},label),element);}
function select(rows,value){const n=el('select');for(const [v,label] of rows)n.append(el('option',{value:v},label));n.value=String(value);return n;}
function external(name,url){return el('a',{href:url,target:'_blank',rel:'noopener noreferrer'},name);}
const input=(props={})=>el('input',props);
const ref=(row)=>`${ix.surahs.get(row.s).name} · الآية ${ar(row.a)}`;
const reader=(row,mode='')=>`../?ayah=${row.s}:${row.a}${mode?'&view='+mode:''}`;
const routeTo=(name,row)=>`#${name}?ayah=${row.s}:${row.a}`;
const surahOpts=(includeAll=false)=>[...(includeAll?[[0,'كل السور']]:[]),...[...ix.surahs].map(([v,o])=>[v,`${ar(v)} · ${o.name}`])];
const books=(id='m')=>select(BOOKS.map(([key,title,author])=>[key,`${title} · ${author}`]),id);
function sourceLine(id,row){const [_,title,author,source]=BOOKS.find(x=>x[0]===id);return paragraph([`${title} · ${author} · ${ref(row)} · `,external(source,TAFSIR_SOURCE),' · ',external('الرخصة CC BY 4.0',LICENSE),' · الجزء والصفحة غير واردين في هذه النسخة.'],'quiet');}
function rowBy(params,fallback=1001){const from=parseRef(params.get('ayah')||'');return ix.byId.get(from)||ix.byId.get(fallback);}
function controls(row,value){const s=select(surahOpts(),row.s),a=select([],row.a);const fill=(n=1)=>{a.replaceChildren(...ix.surahs.get(+s.value).ayahs.map((x,i)=>el('option',{value:i+1},ar(i+1))));a.value=String(n);};fill(row.a);s.addEventListener('change',()=>{fill();value?.(get());});a.addEventListener('change',()=>value?.(get()));const get=()=>ix.byId.get(verseId(+s.value,+a.value));return {s,a,get,node:grid(field('السورة',s),field('الآية',a))};}
function handleForm(container,handler){const form=el('form',{onsubmit:e=>{e.preventDefault();void handler();}},container);return form;}
const submit=label=>el('button',{type:'submit',class:'primary'},label);
function setPage(key){const [title,intro]=sections[key]||['التعلّم في سكينة','ابحث واقرأ وتعلّم بالرجوع إلى الآية والمصدر. يبقى المصحف والتلاوات المعتادة متاحين من التطبيق الرئيسي.'];screen.append(el('h1',{tabindex:'-1'},title),paragraph(intro,'intro'));}
const id=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
function write(fn,note){try{const d=personal.change(fn);if(note)status(note);return d;}catch{status('تعذّر الحفظ. لم يمسح سكينة بياناتك القديمة. تحقّق من توفر مساحة الحفظ.');return null;}}
function read(){try{return personal.read();}catch{status('تعذّر قراءة بيانات التعلّم. لن يكتب سكينة فوق الملف غير القابل للقراءة.');return null;}}
function oldPage(){try{return Number(localStorage.getItem('sakinaLastPrintedPage'));}catch{return 0;}}
function home(){
 const p=oldPage();
 screen.append(action(link(Number.isInteger(p)&&p>0&&p<=604?`متابعة المصحف · صفحة ${ar(p)}`:'ابدأ القراءة','../?mushaf=resume'),link('فهرس المصحف','../?mushaf=index')),
 el('div',{class:'tiles'},Object.entries(sections).map(([k,[heading,desc]])=>el('a',{href:'#'+k,class:'card'},el('strong',{},heading),paragraph(desc,'quiet')))),
 panel(paragraph('هذه الأدوات لا تحتاج حسابًا. البحث والمحتوى المخزَّن يستمران دون إنترنت بعد فتح قسم التعلّم أونلاين أول مرة. قد يحتاج تفسير جديد أو تسجيل شيخ لم يُحفظ إلى اتصال. لا توجد خدمة ذكاء توليدي ولا مزامنة في هذه النسخة.')));
}
function resultCard(row,body=null){const d=read(),pin=btn(d?.pinned.includes(row.id)?'أزل من آياتي':'احفظ في آياتي',()=>{const next=write(x=>{x.pinned=x.pinned.includes(row.id)?x.pinned.filter(v=>v!==row.id):[...x.pinned,row.id];});if(next){pin.textContent=next.pinned.includes(row.id)?'أزل من آياتي':'احفظ في آياتي';status(next.pinned.includes(row.id)?'حُفظت الآية في رحلتك.':'أُزيلت الآية من آياتي.');}});return card(el('h2',{},ref(row)),quran(row.text),body,action(link(`افتح صفحة ${ar(ix.page(row.id))}`,reader(row)),link('التفسير من المصحف',reader(row,'study')),link('تعلّم الآية',routeTo('teacher',row)),link('استمع',routeTo('audio',row)),pin));}
function search(params){
 const q=input({type:'search',placeholder:'مثال: رب العالمين أو ١١٢:١',maxlength:100,value:params.get('q')||''});const s=select(surahOpts(true),0);const mode=select([['partial','يشمل هذا النص'],['exact','عبارة كما هي بعد تجاهل التشكيل']], 'partial');const out=el('section',{'aria-label':'نتائج البحث','aria-live':'polite'});
 const run=()=>{const query=q.value.trim();out.replaceChildren();if(!query){out.append(panel(paragraph('اكتب اسم سورة، أو جزءًا من نص آية، أو مرجعًا مثل ١١٢:١.')));return;}
 const titles=+s.value?[]:searchChapter(ix,query);if(titles.length)out.append(card(el('h2',{},'السور المطابقة'),action(titles.slice(0,12).map(c=>link(c.name,reader(ix.byId.get(verseId(c.n,1))))))));
 const {rows,total}=searchVerses(ix,query,+s.value,{exact:mode.value==='exact'});out.append(paragraph(total?`الآيات المطابقة: ${ar(total)}${total>rows.length?' · تُعرض أول '+ar(rows.length):''}`:'لا توجد آية مطابقة؛ غيّر النص أو نطاق السورة.','tag'),...rows.map(row=>resultCard(row)));
 };
 screen.append(card(handleForm(grid(field('اسم سورة أو نص أو مرجع',q),field('السورة',s),field('المطابقة',mode),submit('ابحث')),run)),out);run();
}
function mapView(params){const s=select(surahOpts(),rowBy(params).s),out=el('section');function run(){
 const chapter=ix.surahs.get(+s.value),m=MAPS[chapter.n],windows=m?.sections??Array.from({length:Math.ceil(chapter.ayahs.length/10)},(_,i)=>[i*10+1,Math.min(i*10+10,chapter.ayahs.length),`نطاق ${ar(i+1)}`,'']);
 const first=ix.byId.get(verseId(chapter.n,1));
 const mapURL=routeTo('map',first); if(location.hash!==mapURL)history.replaceState(null,'',mapURL);
 out.replaceChildren(card(el('h2',{},chapter.name),paragraph(`${ar(chapter.ayahs.length)} آية · يبدأ من صفحة ${ar(ix.page(first.id))}`,'tag'),paragraph(m?.kind||'هذه السورة متاحة بخريطة تنقّل مرقّمة. لا يوجد لها تقسيم موضوعي مراجع في النسخة التجريبية؛ النطاقات التالية للتنقّل فقط.'),m?external('مصدر الاسترشاد: التفسير الميسر، نخبة من العلماء',TAFSIR_SOURCE):null));
 if(m)out.append(el('ol',{class:'map-outline','aria-label':'تسلسل مقاطع السورة'},windows.map(([from,to,title])=>el('li',{},btn(`${title} · ${ar(from)} إلى ${ar(to)}`,()=>{const target=document.getElementById(`map-${chapter.n}-${from}`);target?.focus({preventScroll:true});target?.scrollIntoView({block:'start'});})))));
 for(const [from,to,title,note] of windows){const row=ix.byId.get(verseId(chapter.n,from)),last=ix.byId.get(verseId(chapter.n,to));const audio=Array.from({length:Math.ceil((last.a-row.a+1)/30)},(_,i)=>{const start=row.a+i*30,end=Math.min(start+29,last.a);return link(last.a-row.a<30?'استمع للنطاق':`استمع · الآيات ${ar(start)}–${ar(end)}`,`#audio?ayah=${row.s}:${start}&to=${end}`);});
 const d=el('details',{},el('summary',{},'اعرض آيات المقطع'));
 function expand(){if(!d.open)return;d.removeEventListener('toggle',expand);for(const [i,a] of chapter.ayahs.slice(from-1,to).entries()){const r=ix.byId.get(verseId(chapter.n,from+i));d.append(el('div',{class:'line'},quran(a),action(link(`آية ${ar(from+i)}`,reader(r)),link('تفسيرها',reader(r,'study')),link('درس الآية ومعاني ألفاظها',routeTo('teacher',r)))));}}
 d.addEventListener('toggle',expand);
 out.append(card(el('h3',{id:`map-${chapter.n}-${from}`,tabindex:'-1'},title),paragraph(`الآيات ${ar(from)} إلى ${ar(to)}`,'tag'),note?paragraph(note):null,d,action(link('افتح بداية المقطع',reader(row)),link('تفسير بداية المقطع',reader(row,'study')),m?link('مرجع المقطع في المكتبة',routeTo('library',row)):null,...audio)));}
 }
 s.addEventListener('change',run);screen.append(card(field('اختر سورة',s),paragraph(`خرائط تعليمية متاحة لـ ${ar(Object.keys(MAPS).length)} سورة.${Object.keys(MAPS).length<ix.surahs.size?' لبقية السور نطاقات للتنقّل.':''}`,'quiet')),out);run();}
function wordsView(params){
 const q=input({type:'search',placeholder:'مثال: الصراط',maxlength:90,value:params.get('q')||''}),s=select(surahOpts(true),0),mode=select([['contains','أي تطابق'],['token','كلمة مطابقة داخل العبارة'],['exact','اللفظ كاملًا']],'contains');
 const order=select([['match','الأقرب إلى اللفظ'],['mushaf','ترتيب المصحف'],['reverse','ترتيب المصحف عكسيًا'],['alphabetic','أبجديًا في المعجم']],'match');
 const out=el('section',{'aria-label':'نتائج اللفظ'}),mq=input({type:'search',maxlength:60,placeholder:'مثال: الرحمة أو ر ح م',value:params.get('root')||''});
 const ms=select(surahOpts(true),params.has('ayah')?rowBy(params).s:0),mo=select([['count','الأكثر ورودًا'],['alphabetic','أبجديًا'],['mushaf','ترتيب أول ورود']],'count'),mout=el('section',{'aria-label':'نتائج الجذور'});
 let job=0,mt=0,ct=0,selected=[],glossaryPromise,submitted=false,mSubmitted=false,semanticNote=null;
 const dictionary=()=>glossaryPromise??=(data.words().catch(e=>{glossaryPromise=null;throw e;}));
 const bookLicense='https://quranpedia.net/dumps/LICENSE.md',audioSource='https://mp3quran.net/ar';
 const maqam=()=>external('مصدر الجذر والصيغة: MAQAM',MAQAM.revision);
 const tanzil=()=>external('مصدر نص الآية: Tanzil',MAQAM.tanzil);
 const wordSource=()=>[external('التبيان في تفسير غريب القرآن، ابن الهائم',WORD_SOURCE),' · ',external('الموسوعة القرآنية (رخصة البيانات)',bookLicense),' · نسخة 2026-12-16'];
 const sound=row=>link('استمع إلى الآية',routeTo('audio',row));
 const cites=()=>paragraph([tanzil(),' · ',external('مصدر التلاوة: المكتبة الصوتية للقرآن الكريم',audioSource)],'quiet');
 const headline=el('h2',{id:'wordCompareTitle',tabindex:'-1'},'مقارنة السياقات'),comparison=el('div',{'aria-live':'polite'}),compare=card(headline,comparison);
 function marked(row,position){const span=verseTokenSpan(row.text,position);return span?el('p',{class:'quran'},row.text.slice(0,span[0]),el('mark',{},row.text.slice(...span)),row.text.slice(span[1])):quran(row.text);}
 const key=x=>`${x.row.id}:${x.position||0}:${x.word||x.lemma||''}`;
 function updateButtons(){out.parentElement?.querySelectorAll('[data-word-compare]').forEach(b=>b.setAttribute('aria-pressed',String(selected.some(x=>x.key===b.dataset.wordCompare))));}
 function jumpToCompare(){headline.focus({preventScroll:true});headline.scrollIntoView({block:'start'});}
 function pickButton(x){const b=btn('قارن هذا الموضع',()=>{semanticNote=null;selected=pickContext(selected,{...x,key:key(x)});status(selected.length===1?'أضيف موضع. اختر موضعًا من آية أخرى للمقارنة.':selected.length===2?'أضيف الموضع الثاني للمقارنة.':'أُزيل الموضع من المقارنة.');void renderCompare();if(selected.length===2)jumpToCompare();});b.dataset.wordCompare=key(x);b.setAttribute('aria-pressed',String(selected.some(v=>v.key===b.dataset.wordCompare)));return b;}
 function entryQuote(entry){return el('div',{},paragraph(`مدخل المصدر: ${entry[1]}`,'tag'),quote(entry[2]),paragraph(wordSource(),'quiet'));}
 function comparisonItem(x,glossary,sourceFailed){
  const raw=x.entry||wordEvidence(glossary,x.row,x.form||x.word),prev=ix.byId.get(x.row.id-1),next=ix.byId.get(x.row.id+1);
  return el('article',{class:'word-context','data-word-context':x.row.id},el('h3',{},ref(x.row)),x.form||x.word?paragraph(x.form||x.word,x.form?'tag word-form':'tag'):null,marked(x.row,x.position),
   x.root?paragraph([`الجذر ${x.root.split('.').join(' · ')} · الصيغة ${x.lemma} · `,maqam()],'quiet'):null,
   raw?entryQuote(raw):paragraph(sourceFailed?'تعذّر فتح المعجم الآن. نزّل حزمة الدراسة لقراءة النقل دون إنترنت.':'لا يتوفر في الحزمة شرح موثّق مطابق لهذا اللفظ بعينه في هذا الموضع؛ راجع تفسير الآية.','quiet'),
   action(link('افتح الآية في المصحف',reader(x.row)),link('تفسير الآية',reader(x.row,'study')),sound(x.row),btn('أزل من المقارنة',()=>{semanticNote=null;selected=selected.filter(y=>y.key!==x.key);void renderCompare();headline.focus({preventScroll:true});})),
   prev||next?el('details',{},el('summary',{},'انتقل إلى السياق المجاور'),action(prev?link('الآية السابقة',reader(prev)):null,next?link('الآية التالية',reader(next)):null)):null,cites());
 }
 async function renderCompare(){
  const ticket=++ct,items=selected.slice(),note=semanticNote;updateButtons();
  if(!items.length){comparison.replaceChildren(paragraph('اختر «قارن هذا الموضع» من آيتين. النصوص والشروح ستُعرض كما وردت. لا يعني اشتراك الكلمات في جذر واحد أنها تحمل المعنى نفسه.'));return;}
  comparison.replaceChildren(paragraph('جارٍ فتح الشروح المتاحة…','loading'));
  let glossary=[],failed=false;try{if(items.some(x=>!x.entry))glossary=await dictionary();}catch{failed=true;}
  if(ticket!==ct||!compare.isConnected)return;
  comparison.replaceChildren(paragraph(items.length===1?'اختر موضعًا من آية أخرى للمقارنة.':'قارن لفظ كل آية بسياقها. ما يلي نقل موثّق عند توفره، وليس حكمًا على معاني الألفاظ.'),el('div',{class:'word-compare-grid'},items.map(x=>comparisonItem(x,glossary,failed))),items.length===2?action(btn('بدّل الموضعين',()=>{selected.reverse();void renderCompare();headline.focus({preventScroll:true});}),btn('امسح المقارنة',()=>{semanticNote=null;selected=[];void renderCompare();headline.focus({preventScroll:true});})):null);
  if(note){const details=el('details',{class:'word-semantic',open:''},el('summary',{},'نقل موثّق عن تعدد الدلالة'),paragraph('هذا نص المؤلف في تعدد أوجه اللفظ. الشرحان المقابلان من مدخلين مستقلين للفظ نفسه؛ لا يعمّم سكينة هذه المقارنة على بقية المواضع.'),entryQuote(note.entry),action(link(ref(note.row),reader(note.row)),sound(note.row)));comparison.append(details);}
 }
 const exampleStatus=el('p',{class:'quiet',role:'status'});
 compare.insertBefore(action(btn('افتح المثال الموثّق: أُمّة',showExample)),comparison);compare.insertBefore(exampleStatus,comparison);
 async function showExample(){const t=++ct;exampleStatus.textContent='جارٍ التحقق من مدخلات المثال…';try{
  const [gloss,morph]=await Promise.all([dictionary(),loadMorph(ix)]);if(t!==ct||!compare.isConnected)return;const evidence=semanticExample(gloss,morph);if(!evidence)throw Error('Missing source entry');
  semanticNote=evidence.overview;selected=evidence.contexts.map(x=>({...x,key:key(x)}));exampleStatus.textContent='عُرض المثال من كتاب التبيان.';void renderCompare();jumpToCompare();
 }catch{if(t===ct&&compare.isConnected)exampleStatus.textContent='المثال غير متاح دون مادته الأصلية. نزّل حزمة الدراسة ثم أعد المحاولة.';}}
 async function run(){
  submitted=true;const ticket=++job,query=q.value.trim(),scope=+s.value,sort=order.value;out.replaceChildren();if(fold(query).length<2){out.append(panel(paragraph('أدخل حرفين على الأقل. نتائج النص مستقلة عن المعجم وفهرس الجذور.')));return;}
  const hits=searchVerses(ix,query,scope,{exact:mode.value!=='contains',limit:ix.verses.length}),textRows=orderWordRows(hits.rows.map(row=>({row})),sort==='alphabetic'?'mushaf':sort);
  const textCard=card(el('h2',{},'مواضع في نص القرآن'),paragraph(`${ar(hits.total)} آية مطابقة.`, 'tag'),cites());
  function list(container,rows,render,step=10){const target=el('div'),more=btn('اعرض مزيدًا من النتائج',append);let shown=0;function append(){target.append(...rows.slice(shown,shown+=step).map(render));more.hidden=shown>=rows.length;}container.append(target,more);append();}
  list(textCard,textRows,x=>el('div',{class:'line'},quran(x.row.text),action(link(ref(x.row),reader(x.row)),sound(x.row),pickButton({...x,word:query}))));
  const results=card(el('h2',{},'من التبيان لابن الهائم'),paragraph('جارٍ تحميل المواد اللغوية…','loading'));out.append(results,textCard);
  try{const entries=await dictionary();if(ticket!==job||!results.isConnected)return;
   const {rows,total}=searchWords(entries,query,ix,{surah:scope,mode:mode.value,limit:entries.length}),ordered=orderWordRows(rows,sort);
   results.replaceChildren(el('h2',{},'من التبيان لابن الهائم'),paragraph(wordSource(),'quiet'),paragraph(total?`${ar(total)} نتيجة في النطاق المحدد.`:'لا توجد مادة معجمية مطابقة في الحزمة الحالية.','tag'));
   list(results,ordered,({word,meaning,row})=>el('div',{class:'line','data-gloss-ref':row.id},el('h3',{},word),quote(meaning),paragraph(wordSource(),'quiet'),action(link(ref(row),reader(row)),sound(row),pickButton({row,word,entry:[row.id,word,meaning]}),btn('حفظ ضمن كلماتي',()=>write(d=>{if(!d.words.some(x=>x.id===row.id&&x.word===word))d.words.push({id:row.id,word});},'حُفظ اللفظ في رحلتك.')))));
  }catch{if(ticket===job&&results.isConnected)results.replaceChildren(el('h2',{},'من التبيان لابن الهائم'),warn('هذه المادة لم تُحمّل. اتصل بالإنترنت أو نزّل حزمة الدراسة من التطبيق الرئيسي.'));}
 }
 function crossref(x,root){
  const meaning=el('div',{'aria-live':'polite'}),open=btn('معنى اللفظ في موضعه',async()=>{open.disabled=true;meaning.replaceChildren(paragraph('جارٍ البحث في المعجم…','loading'));try{const e=wordEvidence(await dictionary(),x.row,x.form);if(meaning.isConnected)meaning.replaceChildren(e?entryQuote(e):paragraph('لا يتوفر نقل مطابق للفظ نفسه هنا. افتح تفسير الآية لقراءة شرح سياقها.','quiet'));}catch{if(meaning.isConnected){meaning.replaceChildren(warn('تعذّر فتح المعجم؛ نزّل حزمة الدراسة للعمل دون إنترنت.'));open.disabled=false;}}});
  return el('div',{class:'line','data-root-ref':x.row.id},el('h4',{class:'word-form'},x.form),paragraph([`الصيغة المعجمية: ${x.lemma} · ${ref(x.row)} · `,maqam()],'quiet'),marked(x.row,x.position),action(link('افتح الآية في المصحف',reader(x.row)),link('تعلّم الآية',routeTo('teacher',x.row)),sound(x.row),pickButton({...x,root}),open),meaning,cites());
 }
 function group(records,root,scope){
  const groups=derivationGroups(records.byRoot.get(root),scope,mo.value),filter=select([['','كل الصيغ'],...groups.map(g=>[g.lemma,`${g.lemma} (${ar(g.items.length)})`])],''),groupList=el('div'),sort=select([['mushaf','ترتيب المصحف'],['reverse','ترتيب المصحف عكسيًا']],'mushaf');
  function draw(){groupList.replaceChildren(...groups.filter(g=>!filter.value||g.lemma===filter.value).map(g=>{
   const formLabel=[...g.forms].slice(0,6).join(' · '),block=el('details',{class:'word-derivation'},el('summary',{},`${g.lemma} · ${ar(g.items.length)} موضع كلمة`));
   block.addEventListener('toggle',()=>{if(block.open&&block.childElementCount===1){let shown=0;const target=el('div'),items=orderWordRows(g.items,sort.value),more=btn('اعرض مواضع أخرى',append);function append(){target.append(...items.slice(shown,shown+=8).map(x=>crossref(x,root)));more.hidden=shown>=items.length;}
    block.append(paragraph([`أمثلة مما ورد: ${formLabel} · `,maqam()],'quiet'),target,more);append();}});return block;
  }));if(filter.value){const b=groupList.querySelector('details');if(b)b.open=true;}}
  filter.addEventListener('change',draw);sort.addEventListener('change',draw);draw();
  return card(el('h3',{},`الجذر ${root.split('.').join(' · ')}`),paragraph(`${ar(groups.reduce((n,g)=>n+g.items.length,0))} موضع كلمة · ${ar(groups.length)} صيغة معجمية في النطاق.`,'tag'),el('h4',{},'الاشتقاقات والصيغ الواردة'),paragraph([maqam(),' · مجموعات بحسب اللفظ المعجمي في المصدر، لا أحكام في المعنى.'],'quiet'),grid(field('تصفية بحسب الصيغة',filter),field('ترتيب مواضع الاشتقاق',sort)),groupList);
 }
 async function morphology(){mSubmitted=true;const t=++mt,query=mq.value.trim(),scope=+ms.value;mout.replaceChildren();if(!/^(?:[\p{L}\p{M}]{2,}|(?:\p{L}[ .·-]+){1,4}\p{L})$/u.test(query)){mout.append(warn('اكتب لفظًا واحدًا أو حروف الجذر مثل ر ح م.'));return;}mout.append(paragraph('جارٍ تحميل فهرس الجذور…','loading'));
  try{const records=await loadMorph(ix);if(t!==mt||!mout.isConnected)return;const roots=rootsFor(records,query,scope);mout.replaceChildren(paragraph(roots.length?`الجذور المطابقة: ${ar(roots.length)}${roots.length>12?' · تُعرض أول '+ar(12):''}.`:'لا يوجد جذر مطابق في الجزء المفهرس من هذا النطاق. عدم ظهور نتيجة لا يعني انتفاء الجذر.','tag'),...roots.slice(0,12).map(r=>group(records,r,scope)));}catch{if(t===mt&&mout.isConnected)mout.replaceChildren(warn('تعذّر تحميل فهرس الجذور. افتح قسم التعلّم مرة عبر الإنترنت ثم حاول مجددًا في متصفح حديث.'));}}
 const origin=el('details',{},el('summary',{},'المصادر والتغطية'),paragraph([external('بيانات MAQAM',MAQAM.source),' · جامعة نيويورك أبوظبي (٢٠٢٦) · ',external('الدراسة',MAQAM.paper),' · ',external('CC BY 4.0',LICENSE),' · ',tanzil(),' · ',link('بيان النسبة والتعديلات','./MAQAM-NOTICE.md',false)]),paragraph('فهرس MAQAM في سكينة يعرض جذورًا من ٥٬٩٤٠ آية بعد المطابقة مع النص الموجود في التطبيق، لا كل كلمة في المصحف. المعجم مستقل ويرتبط بموضعه في الآية. لا نُنسب شرح عبارة كاملة إلى كل لفظ فيها. حزمة الدراسة تتيح الشروح المحفوظة دون اتصال.','quiet'));
 screen.append(card(el('h2',{},'ابحث عن اللفظ ومعناه'),handleForm(grid(field('اللفظ',q),field('السورة',s),field('المطابقة',mode),field('ترتيب نتائج اللفظ',order),submit('ابحث')),run)),
 compare, out,
 card(el('h2',{},'الجذور والصيغ المعجمية'),paragraph('ابحث بلفظ أو حروف جذر، ثم استكشف ما اشتُق منه في الفهرس.'),handleForm(grid(field('كلمة أو جذر',mq),field('نطاق فهرس الجذور',ms),field('ترتيب الصيغ',mo),submit('ابحث في الجذور')),morphology),origin),mout);
 for(const c of [s,mode,order])c.addEventListener('change',()=>{if(submitted)void run();});
 for(const c of [ms,mo])c.addEventListener('change',()=>{if(mSubmitted)void morphology();});
 void renderCompare();if(q.value)void run();if(mq.value)void morphology();
}
function library(params){const c=controls(rowBy(params)),b=books(),kind=select([['verse','تفسير الآية المحددة'],['text','بحث نصي داخل تفسير السورة'],['all','بحث في كل السور المحفوظة']],'verse'),q=input({type:'search',placeholder:'اكتب جزءًا من نص التفسير',maxlength:90}),out=el('section');let job=0;
 function entry(x,key){return resultCard(x.row,el('div',{},quote(x.text),x.shared?paragraph(`النص مشترك ويبدأ عند الآية ${ar(x.sourceAyah)}.`,'quiet'):null,sourceLine(key,x.row)));}
 async function run(){const ticket=++job,row=c.get(),key=b.value,query=q.value,mode=kind.value,still=()=>ticket===job&&out.isConnected;
  if(mode!=='verse'&&fold(query).length<3){out.replaceChildren(warn('اكتب ثلاثة أحرف على الأقل لبحث التفسير.'));return;}
  const summary=paragraph('جارٍ فتح مصدر التفسير…','loading');out.replaceChildren(summary);
  try{
   if(mode==='all'){
    let checked=0,total=0;const hits=[];
    out.append(action(btn('أوقف البحث',()=>{if(still()){job++;out.replaceChildren(warn('توقف البحث قبل اكتماله. لم يُحذف شيء.'));}})));
    for(const s of ix.surahs.keys()){
     if(!still())return;
     const chapter=await data.cachedChapter(s).catch(()=>null);if(chapter){checked++;const found=searchBook(chapter,key,query,s,ix,Math.max(0,40-hits.length));total+=found.total;hits.push(...found.rows);}
     if(s%8===0){summary.textContent=`فُحصت ${ar(s)} من ${ar(114)} سورة. جارٍ البحث في المصادر الموجودة على هذا الجهاز…`;await new Promise(r=>setTimeout(r,0));}
    }
    if(!still())return;
    out.replaceChildren(paragraph(`بحث هذا الكتاب شمل ${ar(checked)} من ${ar(114)} سورة محفوظة. مواضع التطابق: ${ar(total)}.${total>hits.length?' تُعرض أول '+ar(hits.length)+' نتيجة.':''}`,'tag'));
    if(checked<114)out.append(warn('التغطية غير كاملة. نزّل حزمة الدراسة من الصفحة الرئيسية للبحث في السور الأخرى. لا ينزّل هذا البحث مواد دون طلبك.'));
    for(const x of hits)out.append(entry(x,key));return;
   }
   const chapter=await data.chapter(row.s);if(!still())return;out.replaceChildren();
   if(mode==='verse'){const hit=tafsirAt(chapter,key,row.a);out.append(hit?entry({...hit,row},key):resultCard(row,warn('لا يوجد نص تفسير مستقل لهذه الآية في المصدر المختار.')));return;}
   const found=searchBook(chapter,key,query,row.s,ix);out.append(paragraph(found.total?`${ar(found.total)} موضع آية مطابق في هذا الكتاب وهذه السورة.`:'لم أجد تطابقًا في هذا التفسير ضمن السورة المختارة.','tag'));
   for(const x of found.rows)out.append(entry(x,key));
  }catch{if(still())out.replaceChildren(warn('التفسير غير متاح الآن. نزّل الدراسة من الصفحة الرئيسية أو أعد المحاولة عند الاتصال.'));}}
 screen.append(card(handleForm(el('div',{class:'stack'},c.node,grid(field('الكتاب والمؤلف',b),field('طريقة البحث',kind),field('نص التفسير (للبحث)',q),submit('اعرض'))),run)),out);if(params.has('ayah'))void run();}
function teacher(params){const c=controls(rowBy(params)),b=books(),q=input({type:'search',placeholder:'مثال: تفسير الآية، كلمة الصراط، سبب النزول',maxlength:160}),out=el('section');let job=0;
 function steps(row,chapter,gloss,key){const tafsir=tafsirAt(chapter,key,row.a),words=gloss.filter(g=>g[0]===row.id),prev=ix.byId.get(row.id-1),after=ix.byId.get(row.id+1);return card(
 el('h2',{},ref(row)),quran(row.text),
 el('h3',{},'١. اقرأ الآية'),action(link('فتح صفحة المصحف',reader(row)),link('الاستماع للآية',routeTo('audio',row))),
 el('h3',{},'٢. تعرّف على الكلمات'),words.length?el('div',{},...words.map(([,w,g])=>paragraph(`${w}: ${g}`)),external('المصدر: التبيان لابن الهائم',WORD_SOURCE)):paragraph('ليس لهذه الآية شرح لفظي في مواد ابن الهائم المتاحة.','quiet'),
 el('h3',{},'٣. افهم المعنى الإجمالي'),tafsir?paragraph('استعن بنص التفسير المنقول في الخطوة الخامسة؛ لا تُنشئ هذه النسخة شرحًا جديدًا.','quiet'):paragraph('لا يتوفر نص مستقل في المصدر المختار. جرّب تفسيرًا آخر.','quiet'),
 el('h3',{},'٤. تعرّف على السياق المباشر'),paragraph('آيات مجاورة في السورة نفسها، وليست ادعاءً بسبب النزول.','quiet'),action(prev?.s===row.s?link(ref(prev),routeTo('teacher',prev)):null,after?.s===row.s?link(ref(after),routeTo('teacher',after)):null),
 el('h3',{},'٥. اطّلع على التفسير والمصادر'),tafsir?el('div',{},quote(tafsir.text),tafsir.shared?paragraph(`نص مشترك يبدأ عند الآية ${ar(tafsir.sourceAyah)}.`,'quiet'):null,sourceLine(key,row)):paragraph('لا يوجد نص مستقل في هذا المصدر.','quiet'),
 el('h3',{},'٦. تأمل ودوّن'),paragraph('إن رغبت، دوّن فائدة أو سؤالًا خاصًا بك. ملاحظتك ليست تفسيرًا معتمدًا.'),action(link('افتح دفتر التدبر',routeTo('notes',row)),btn('سجّل هذه الآية ضمن دراستي',()=>write(d=>{if(!d.studied.includes(row.id))d.studied.push(row.id);},'سُجّلت الآية في رحلتك.'))));
 }
 async function run(ask=false){const ticket=++job,key=b.value,question=q.value.trim(),explicit=ask?parseRef(question):null,row=explicit?ix.byId.get(explicit):c.get();out.replaceChildren(paragraph('جارٍ استرجاع المصدر…','loading'));
 if(!row){out.replaceChildren(warn('المرجع غير صحيح. أدخل رقم سورة وآية موجودة.'));return;}
 try{const [chapter,gloss]=await Promise.all([data.chapter(row.s),data.words().catch(()=>[])]);if(ticket!==job||!out.isConnected)return;out.replaceChildren();
 if(ask){const hit=retrieve(chapter,key,question,row.id,gloss,ix);if(!hit)out.append(warn('لم أجد في هذه المصادر مادة موثقة تجيب عن السؤال في هذا الموضع. جرّب تحديد آية أو لفظ أو اختيار كتاب آخر. لا أقدّم فتوى.'));
 else if(hit.kind==='words')out.append(card(el('h2',{},'مواد لغوية من المصدر'),...hit.words.map(([,w,g])=>el('div',{class:'line'},el('h3',{},w),quote(g))),external('التبيان لابن الهائم',WORD_SOURCE)));
 else if(hit.kind==='asbab')out.append(card(el('h2',{},'نقل من كتاب أسباب النزول للواحدي'),paragraph('عرض الرواية لا يعني الحكم بصحتها.','quiet'),...hit.quotes.map(quote),external('صفحة الكتاب في الموسوعة القرآنية','https://quranpedia.net/book/2919')));
 else out.append(card(el('h2',{},hit.kind==='tafsir'?'نص التفسير المنقول':'مادة ذات صلة من المصدر، وليست جوابًا مولّدًا'),quote(hit.tafsir.text),sourceLine(key,row)));}
 out.append(steps(row,chapter,gloss,key));
 }catch{if(ticket===job&&out.isConnected)out.replaceChildren(warn('لم يفتح مصدر الآية. قد تحتاج تنزيل حزمة الدراسة أولًا.'));}}
 screen.append(panel(paragraph('هذه نسخة استرجاع محلي من مصادر محددة، لا نموذج محادثة حر. اختر مرجع السؤال؛ لا تُرسل أسئلتك إلى خادم خارجي.')),card(c.node,grid(field('المصدر',b),btn('علّمني هذه الآية',()=>void run(false),true)),handleForm(grid(field('سؤال عن الآية أو مرجع الآية',q),submit('استرجع من المصادر')),()=>run(true))),out);if(params.has('ayah'))void run();}
function notes(params){
 const given=rowBy(params), bind=select([['none','بدون ارتباط'],['ayah','آية محددة'],['surah','سورة كاملة']],params.has('ayah')?'ayah':'none');const refFields=controls(given);const kind=select(['تدبر','فائدة','سؤال'].map(x=>[x,x]),'تدبر'),body=el('textarea',{required:'',maxlength:3000,placeholder:'اكتب تأملك أو فائدتك أو سؤالًا تود مراجعته'}),save=submit('احفظ الملاحظة'),reset=btn('إلغاء التعديل',()=>clear()),q=input({type:'search',placeholder:'ابحث في نص ملاحظاتك',maxlength:120}),filter=select([[0,'كل التصنيفات'],...['تدبر','فائدة','سؤال'].map(x=>[x,x])],0),out=el('section',{'aria-live':'polite'});let edit=null;
 function clear(){edit=null;save.textContent='احفظ الملاحظة';reset.hidden=true;body.value='';kind.value='تدبر';bind.value=params.has('ayah')?'ayah':'none';refFields.s.value=String(given.s);refFields.s.dispatchEvent(new Event('change'));refFields.a.value=String(given.a);refFields.node.hidden=bind.value==='none';refFields.a.closest('.field').hidden=bind.value==='surah';}
 function list(){out.replaceChildren();const d=read();if(!d)return;const query=fold(q.value),type=filter.value;const rows=[...d.notes].filter(n=>(type==='0'||n.kind===type)&&(!query||fold(n.body).includes(query))).sort((a,b)=>b.updated-a.updated);if(!rows.length)out.append(panel(paragraph('لا توجد ملاحظات مطابقة.')));
 for(const note of rows){const row=note.ayah?ix.byId.get(note.ayah):null;const date=new Intl.DateTimeFormat('ar-SA',{calendar:'gregory',dateStyle:'medium'}).format(note.updated);const a=el('div',{class:'actions'});const confirm=el('div',{class:'actions',hidden:''},paragraph('حذف هذه الملاحظة من دفتر هذا الجهاز؟'),btn('نعم، احذفها',()=>{if(write(d=>{d.notes=d.notes.filter(n=>n.id!==note.id);},'حُذفت الملاحظة.')){if(edit===note.id)clear();list();}}),btn('إبقاء الملاحظة',()=>{confirm.hidden=true;}));
 a.append(row?link(ref(row),reader(row)):note.surah?link(ix.surahs.get(note.surah).name,reader(ix.byId.get(verseId(note.surah,1)))):text('بدون ارتباط'),btn('عدّل',()=>{edit=note.id;body.value=note.body;kind.value=note.kind;bind.value=row?'ayah':note.surah?'surah':'none';refFields.node.hidden=bind.value==='none';refFields.a.closest('.field').hidden=bind.value==='surah';if(row||note.surah){refFields.s.value=String(row?.s??note.surah);refFields.s.dispatchEvent(new Event('change'));if(row)refFields.a.value=String(row.a);}save.textContent='احفظ التعديل';reset.hidden=false;body.focus();}),btn('احذف',()=>{confirm.hidden=false;confirm.querySelector('button').focus();}));out.append(card(el('h3',{},note.kind),paragraph(date,'quiet'),paragraph(note.body,'note-text'),a,confirm));}}
 screen.append(panel(paragraph('الملاحظات لا تُرسل إلى أي خادم. يستطيع من يستخدم ملف المتصفح نفسه فتحها. احتفظ بها على جهازك ولا تمسح بيانات الموقع قبل التصدير.')),
 card(handleForm(el('div',{class:'stack'},grid(field('التصنيف',kind),field('اربط الملاحظة',bind)) ,refFields.node,field('نص الملاحظة الخاصة',body),action(save,reset)),()=>{const content=body.value.trim();if(!content){status('اكتب ملاحظة أولًا.');return;}const key=edit??id(),note={id:key,body:content,kind:kind.value,ayah:bind.value==='ayah'?refFields.get().id:null,surah:bind.value==='surah'?+refFields.s.value:null,updated:Date.now()};if(write(d=>{if(edit&&!d.notes.some(n=>n.id===key))throw Error('record');d.notes=[...d.notes.filter(n=>n.id!==key),note];},edit?'حُفظ التعديل.':'حُفظت الملاحظة.')){clear();list();}})),
 card(grid(field('البحث في ملاحظاتي',q),field('التصنيف',filter),link('تصدير دفتر التدبر وبياناتي','#journey'))),out);
 bind.addEventListener('change',()=>{refFields.node.hidden=bind.value==='none';refFields.a.closest('.field').hidden=bind.value==='surah';});q.addEventListener('input',list);filter.addEventListener('change',list);clear();list();}
function journey(){const d=read();if(!d)return;const page=oldPage(),havePage=Number.isInteger(page)&&page>=1&&page<=604,out=el('div',{'aria-live':'polite'}),f=input({type:'file',accept:'.json,application/json'});
 const m=(n,s)=>el('div',{class:'metric'},el('strong',{},ar(n)),s);
 function saveExport(){try{const backup=portable(localStorage,ix),file=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}),url=URL.createObjectURL(file);const a=el('a',{href:url,download:`sakina-local-${new Date().toISOString().slice(0,10)}.json`});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);status('جُهّز ملف التصدير. احتفظ به في مكان خاص.');}catch{status('تعذّر تصدير هذا الملف من المتصفح.');}}
 f.addEventListener('change',async()=>{const file=f.files?.[0];out.replaceChildren();if(!file)return;try{if(file.size>4500000)throw Error('size');const incoming=backupInput(await file.text(),ix), current=read();if(!current)throw Error('read');const before=merge(current,incoming);out.append(panel(el('h3',{},'معاينة الاستيراد'),paragraph(`ملاحظات جديدة: ${ar(before.added)}. تعارضات ستبقى فيها نسختك المحلية: ${ar(before.conflicts)}.`),paragraph('يُدمج محتوى التعلّم والصفحات التي سجّلت قراءتها، وتبقى أهدافك الحالية. لا يكتب هذا الإجراء أي مفتاح قديم ولا يغير موضع القراءة أو علامات المصحف الحالية. احتفظ بنسخة حالية أولًا.'),action(btn('صدّر نسخة الحالة الحالية',saveExport),btn('ادمج محتوى التعلّم',()=>{if(write(d=>merge(d,incoming).data,'تم دمج بيانات التعلّم دون تغيير المفاتيح القديمة.'))void navigate(false);},true))));}catch{out.append(warn('الملف غير صالح أو غير متوافق. لم تُكتب أي بيانات.'));}});
 const studied=[...new Set(d.studied.map(v=>ix.byId.get(v)?.s).filter(Boolean))], counts=goalProgress(d);
 const defs={pages:['القراءة','هدفي: عدد الصفحات التي أقرأها'],verses:['التعلّم','هدفي: عدد الآيات التي أدرسها'],reflections:['التدبر','هدفي: عدد ملاحظات التدبر']};
 const goals=Object.fromEntries(Object.keys(defs).map(k=>[k,input({type:'number',min:0,max:GOAL_LIMITS[k],step:1,value:d.goals[k]||''})]));
 const report=input({type:'text',inputmode:'numeric',maxlength:3,value:havePage?ar(page):''});
 const readPage=()=>{const v=Number(digits(report.value.trim()));if(!/^\d{1,3}$/.test(digits(report.value.trim()))||v<1||v>604){status('اكتب رقم صفحة من ١ إلى ٦٠٤.');return;}if(read()?.readPages.includes(v)){status('هذه الصفحة مسجّلة ضمن قراءتك بالفعل.');return;}if(write(x=>{if(!x.readPages.includes(v))x.readPages.push(v);},'سُجّلت الصفحة ضمن قراءتك.')){void navigate(false);status('سُجّلت الصفحة ضمن قراءتك.');$('#readingProgress').focus({preventScroll:true});}};
 const goalCard=key=>{const [title,label]=defs[key],done=counts[key],total=d.goals[key];return el('div',{class:'goal-card'},el('h3',{},title),field(label,goals[key]),total?paragraph(`المسجّل: ${ar(done)} · الهدف: ${ar(total)}`):paragraph(`المسجّل: ${ar(done)}. لم تضبط هدفًا.`,'quiet'),total?el('progress',{max:total,value:Math.min(total,done),'aria-label':`تقدم هدف ${title}`}):null);};
 const saveGoals=()=>{const next=Object.fromEntries(Object.entries(goals).map(([k,x])=>[k,Number(x.value||0)]));if(Object.entries(next).some(([k,v])=>!Number.isInteger(v)||v<0||v>GOAL_LIMITS[k])){status('تحقق من الأعداد المدخلة.');return;}if(write(x=>{for(const k of Object.keys(next))x.goals[k]=next[k];},'حُفظت أهدافك.')){void navigate(false);status('حُفظت أهدافك.');$('#journeyGoals').focus({preventScroll:true});}};
 const topics=new Map();for(const id of d.studied){const row=ix.byId.get(id);const part=MAPS[row?.s]?.sections.find(([a,b])=>row.a>=a&&row.a<=b);if(part)topics.set(`${row.s}:${part[0]}`,[row.s,...part]);}
 screen.append(card(el('h2',{},'موضعك ونشاطك على هذا الجهاز'),el('div',{class:'metrics'},m(counts.pages,'صفحات أكّدت قراءتها'),m(d.studied.length,'آيات سجّلت دراستها'),m(d.notes.length,'ملاحظات خاصة'),m(d.words.length,'ألفاظ محفوظة')),
 havePage?paragraph(`آخر صفحة مصحف: ${ar(page)}.`):paragraph('لا يوجد موضع قراءة محفوظ على هذا المتصفح حتى الآن.'),action(link('تابع القراءة','../?mushaf=resume')),paragraph('فتح الصفحة لا يُسجّلها كمقروءة. تُسجَّل بعد تأكيدك، وتُحتسب كل صفحة مرة واحدة.','quiet'),el('p',{id:'readingProgress',tabindex:'-1'},`صفحات أكّدت قراءتها: ${ar(counts.pages)}`),handleForm(grid(field('رقم صفحة قرأتها',report),submit('سجّل هذه الصفحة كمقروءة')),readPage)),
 card(el('h2',{id:'journeyGoals',tabindex:'-1'},'أهدافي الشخصية'),paragraph('ضع ما يناسبك. اترك الخانة فارغة أو أدخل صفرًا إن لم ترغب في هدف. لا مواعيد إلزامية ولا منافسة.','quiet'),handleForm(el('div',{},el('div',{class:'goal-grid'},Object.keys(defs).map(goalCard)),action(submit('حفظ الهدف'))),saveGoals),paragraph('يُحسب التعلّم من الآيات التي سجّلت دراستها، والتدبر من ملاحظاتك المصنّفة «تدبر».','quiet'),action(link('افتح دفتر التدبر','#notes'))),
 ...(studied.length?[card(el('h2',{},'سور لها آيات سجّلت دراستها'),action(studied.map(s=>link(ix.surahs.get(s).name.replace(/[\u06d6-\u06ed]/gu,''),`#teacher?ayah=${s}:1`))),el('details',{},el('summary',{},'موضوعات مرتبطة بهذه الآيات'),paragraph('هذه موضوعات المقاطع التي تقع فيها الآيات المسجّلة، ولا تعني إكمال دراسة المقطع.','quiet'),el('ul',{},[...topics.values()].map(([s,from,,title])=>el('li',{},link(title,`#map?ayah=${s}:${from}`,false))))))]:[]),
 ...(d.pinned.length?[card(el('h2',{},'آياتي المحفوظة'),...d.pinned.map(n=>{const row=ix.byId.get(n);return paragraph(link(ref(row),reader(row),false));}))]:[]),
 ...(d.words.length?[card(el('h2',{},'كلماتي المحفوظة'),...d.words.map(w=>paragraph([w.word,' · ',link(ref(ix.byId.get(w.id)),reader(ix.byId.get(w.id)),false)])))]:[]),
 card(el('h2',{},'نسخة محلية من بياناتي'),paragraph('يحتوي التصدير على دفتر التدبر والتقدم وما يظهر من بيانات القراءة والتفضيلات القديمة. لا يضم ملفات الصوت أو المصحف أو الدراسة. الاستيراد الحالي يدمج بيانات التعلّم الجديدة فقط، ولا يكتب في مفاتيح سكينة القديمة.'),action(btn('تصدير ملف خاص',saveExport,true)),field('اختر ملف سكينة لمعاينة دمج التعلّم',f),out));}
function theme(d){let mode=d?.theme||'system';try{const x=localStorage.getItem(THEME_KEY);if(['dark','light','system'].includes(x))mode=x;}catch{}document.documentElement.dataset.theme=mode;$('#theme').textContent={dark:'داكن',light:'فاتح',system:'حسب الجهاز'}[mode];}
$('#theme').addEventListener('click',()=>{const next=({system:'light',light:'dark',dark:'system'})[document.documentElement.dataset.theme||'system'];try{localStorage.setItem(THEME_KEY,next);theme(read());}catch{status('تعذّر حفظ المظهر على هذا المتصفح.');}});
async function navigate(focus=true){
 if(!ix)return;cleanUp();cleanUp=()=>{};const epoch=++view,raw=location.hash.slice(1),sep=raw.indexOf('?'),route=sep<0?raw:raw.slice(0,sep),key=Object.hasOwn(sections,route)?route:'home',params=new URLSearchParams(sep<0?'':raw.slice(sep+1));
 for(const a of document.querySelectorAll('#sections a')){if(a.hash==='#'+key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
 screen.replaceChildren(); status();setPage(key);if(focus){window.scrollTo(0,0);screen.querySelector('h1').focus({preventScroll:true});}
 if(key==='home')home();else if(key==='search')search(params);else if(key==='map')mapView(params);else if(key==='words')await wordsView(params);else if(key==='library')library(params);else if(key==='teacher')teacher(params);else if(key==='notes')notes(params);else if(key==='journey')journey();else if(key==='audio'){const c=renderAudio({screen,params,ix,read,write,el,btn,link,paragraph,action,card,grid,select,field,ar,ref,reader,controls,rowBy,panel,warn});if(view===epoch)cleanUp=c;}
}
window.addEventListener('hashchange',()=>void navigate());window.addEventListener('storage',e=>{if(e.key===LEARN_KEY||e.key===THEME_KEY||e.key===null)theme(read());});window.addEventListener('pageshow',()=>{if(personal)theme(read());});
if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});
(async()=>{try{const urls=['../data/quran.json','../data/print/hafs-v1_1_1/manifest.json'];const [q,m]=await Promise.all(urls.map(async u=>{const r=await fetch(u,{credentials:'omit'});if(!r.ok)throw Error(u);return r.json();}));ix=createIndex(q,m.starts);personal=store(localStorage,ix);try{const v=JSON.parse(localStorage.getItem('sakina-learn-opened-v1')||'[]');const d=read();if(Array.isArray(v)&&d&&v.some(x=>ix.byId.has(x)&&!d.opened.includes(x)))write(x=>{x.opened=[...new Set([...x.opened,...v.filter(y=>ix.byId.has(y))])];});}catch{}theme(read());await navigate(false);}catch{status('تعذّر تحميل الفهرس. افتح سكينة من متصفح مستقل مع وجود اتصال أول مرة.');}})();
