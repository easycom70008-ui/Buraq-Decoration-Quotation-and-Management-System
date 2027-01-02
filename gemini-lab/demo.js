'use strict';
(()=>{
  const el=id=>document.getElementById(id),samples=globalThis.BuraqGeminiSamples;
  let selected='bill';
  function choose(id){
    selected=id;el('bill').setAttribute('aria-pressed',String(id==='bill'));
    el('receipt').setAttribute('aria-pressed',String(id==='receipt'));
    el('sample').src='data:image/png;base64,'+samples[id].png;
    el('result').hidden=true;el('status').textContent='ابھی AI سے رابطہ نہیں کیا گیا۔';
  }
  for(const id of ['bill','receipt'])el(id).addEventListener('click',()=>choose(id));
  el('preview').addEventListener('click',()=>{
    const s=samples[selected];for(const field of ['amount','currency','date','party'])el(field).textContent=s[field];
    el('result').hidden=false;el('status').textContent='فرضی نتیجہ دکھایا گیا ہے؛ کوئی API کال نہیں ہوئی۔';
  });
  el('reset').addEventListener('click',()=>{el('result').hidden=true;el('status').textContent='نمونہ بند کر دیا گیا۔';});
  choose(selected);
})();
