(()=>{
 'use strict';
 if(window.sakinaResumeNavigation)return;
 const params=new URLSearchParams(location.search), q=params.get('ayah')||'',m=q.match(/^(\d{1,3}):(\d{1,3})$/);if(!m)return;
 const s=Number(m[1]),a=Number(m[2]),id=s*1000+a;
 if(!s||s>114||!a)return;
 const limit=Date.now()+14000;
 function wait(){
  if(Date.now()>limit)return;
  if(typeof QURAN==='undefined'||!QURAN.length||typeof PRINT_STARTS==='undefined'||!PRINT_STARTS.length||typeof window.findPrintedPage!=='function'||typeof window.openPrintedPage!=='function'){setTimeout(wait,60);return;}
  if(!QURAN[s-1]?.ayahs[a-1])return;
  window.openPrintedPage(window.findPrintedPage(id));
  function opened(){
   const artwork=document.querySelector('#printArtwork');
   if(Date.now()>limit)return;
   if(!artwork||artwork.classList.contains('hidden')||!artwork.alt.startsWith('الصفحة '+AR(window.findPrintedPage(id))+' ')){setTimeout(opened,60);return;}
   try{const key='sakina-learn-opened-v1',stored=localStorage.getItem(key),v=stored===null?[]:JSON.parse(stored);if(Array.isArray(v)&&!v.includes(id))localStorage.setItem(key,JSON.stringify([...v.filter(Number.isInteger).slice(-6235),id]));}catch{}
   if(params.get('view')==='study'){
    document.querySelector('#printStudyList')?.click();
    const exact=`سورة ${QURAN[s-1].name} · الآية ${AR(a)}`;
    const match=[...document.querySelectorAll('#printStudyVerseChoices button')].find(b=>b.querySelector('small')?.textContent===exact);
    if(match)match.click();else document.querySelector('#printStudyPicker')?.close();
   }
  }
  setTimeout(opened,80);
 }
 window.addEventListener('DOMContentLoaded',wait,{once:true});
})();
