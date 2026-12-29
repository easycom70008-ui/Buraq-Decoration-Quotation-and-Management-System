/* Receipt import: local staging, conservative suggestions, explicit financial confirmation. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const CACHE = 'buraq-shared-receipts-v1';
  const supported = ['application/pdf','image/jpeg','image/png','image/webp'];
  const digits = s => String(s||'').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=1776?1776:1632))).replace(/\u066b/g,'.').replace(/\u066c/g,',').replace(/[\u200e\u200f\u061c]/g,'');
  function parse(text) {
    const t=digits(text).replace(/\r/g,'');
    const lines=t.split('\n').map(s=>s.trim()).filter(Boolean);
    function values(label, value) {
      const out=[];
      for(let i=0;i<lines.length;i++){
        const m=lines[i].match(label); if(!m)continue;
        const rest=lines[i].slice(m[0].length).replace(/^\s*[:：-]?\s*/,'');
        const found=(rest || lines[i+1] || '').match(value);
        if(found)out.push(found[1]);
      }
      const unique=[...new Set(out)];return unique.length===1?unique[0]:'';
    }
    const amountRaw=values(/^(?:transfer amount|amount transferred|transaction amount|amount|المبلغ المحول|مبلغ التحويل|مبلغ العملية|المبلغ|رقم کی مقدار)\s*/i, /^(?:SAR\s*|ر\.?س\.?\s*)?([0-9]+(?:,[0-9]{3})*(?:\.\d{1,2})?)(?=\s|$|SAR|ريال|ر\.س)/i);
    const amount=Number(amountRaw.replace(/,/g,''));
    const ref=values(/^(?:transaction reference(?: number)?|reference(?: number| no\.)?|transaction id|رقم المرجع|الرقم المرجعي|رقم العملية|رقم الحوالة)\s*/i,/^([A-Z0-9][A-Z0-9-]{3,119})(?:\s|$)/i);
    const rawDate=values(/^(?:transfer date|transaction date|date|تاريخ التحويل|تاريخ العملية|التاريخ)\s*/i,/^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})(?:\s|$)/);
    let date='';
    if(rawDate){let a=rawDate.split(/[-/.]/);if(a[0].length===4)date=[a[0],a[1].padStart(2,'0'),a[2].padStart(2,'0')].join('-');else if(+a[0]>12)date=[a[2],a[1].padStart(2,'0'),a[0].padStart(2,'0')].join('-');else if(+a[1]>12)date=[a[2],a[0].padStart(2,'0'),a[1].padStart(2,'0')].join('-');
      if(date){const d=new Date(date+'T00:00:00Z');if(isNaN(d)||d.toISOString().slice(0,10)!==date||+date.slice(0,4)<2000)date='';}}
    const name=/^([^\d:][^:]{1,99})$/;
    return {amount:Number.isFinite(amount)&&amount>0?String(amount):'',date,ref,
      bank:values(/^(?:sender bank|sending bank|بنك المرسل|البنك المرسل|البنك المحول منه)\s*/i,name),
      sender:values(/^(?:sender(?: name)?|remitter(?: name)?|from name|اسم المرسل|اسم المحول|المرسل)\s*/i,name),
      receiver:values(/^(?:beneficiary(?: name)?|recipient(?: name)?|receiver(?: name)?|اسم المستفيد|اسم المستلم|المستفيد)\s*/i,name)};
  }
  // Export only pure parsing for regression tests.
  if(typeof module==='object'&&module.exports){module.exports={parse};return;}
  let file=null, key='', suggested={}, reading=false, cancelled=null, generation=0, recordChoices=[];
  const urlKey=id=>new URL('./.receipt-inbox/'+id,location.href).href;
  function frameMain(){
    let busy=false;
    const send=data=>parent.postMessage(data,'*');
    const load=src=>new Promise((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=fail;document.head.append(s);});
    async function ocr(image){
      const base='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/';
      if(!globalThis.Tesseract)await load(base+'tesseract.min.js');
      const worker=await Tesseract.createWorker('eng+ara',1,{workerPath:base+'worker.min.js',workerBlobURL:true,cacheMethod:'none'});
      try{const r=await worker.recognize(image);return r.data.text||'';}finally{await worker.terminate();}
    }
    addEventListener('message',async e=>{
      if(e.source!==parent||e.data?.task!=='receipt'||busy)return;busy=true;
      let text='',doc;
      try{
        const {bytes,type}=e.data;
        if(type==='application/pdf'){
          const base='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
          const pdf=await import(base+'pdf.mjs');
          pdf.GlobalWorkerOptions.workerSrc=base+'pdf.worker.mjs';
          doc=await pdf.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,disableFontFace:true,stopAtErrors:true}).promise;
          for(let i=1;i<=Math.min(doc.numPages,3);i++){
            const p=await doc.getPage(i), content=await p.getTextContent();
            let page=content.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join('');
            if(page.trim().length<30){
              const v=p.getViewport({scale:1}),viewport=p.getViewport({scale:Math.min(2,1800/Math.max(v.width,v.height))});
              const c=document.createElement('canvas');c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);
              await p.render({canvasContext:c.getContext('2d'),viewport}).promise;page=await ocr(c);
            }
            text+=page+'\n';
          }
        }else{text=await ocr(new Blob([bytes],{type}));}
        send({text:text.slice(0,24000)});
      }catch(_){send({error:true});}finally{if(doc)try{await doc.destroy();}catch(_){}busy=false;}
    });send({ready:true});
  }
  function stopRead(){generation++;if(cancelled)cancelled();reading=false;}
  async function read(){
    if(!file||reading)return;stopRead();const job=generation;reading=true;const source=file;
    el('bdSRRead').disabled=true;el('bdSRStatus').textContent='رسید پڑھ رہے ہیں… پہلی بار انٹرنیٹ درکار ہے۔';
    const iframe=document.createElement('iframe');iframe.hidden=true;iframe.sandbox='allow-scripts';iframe.title='Receipt OCR';
    iframe.srcdoc='<!doctype html><meta charset="utf-8"><script>('+frameMain.toString()+')();<\/script>';
    let timer;
    function finish(){clearTimeout(timer);window.removeEventListener('message',receive);iframe.remove();if(cancelled===finish)cancelled=null;if(job===generation){reading=false;el('bdSRRead').disabled=false;}}
    cancelled=finish;
    function receive(e){
      if(e.source!==iframe.contentWindow||job!==generation)return;
      if(e.data?.ready){source.arrayBuffer().then(bytes=>{if(job===generation)iframe.contentWindow.postMessage({task:'receipt',bytes,type:source.type},'*',[bytes]);}).catch(fail);return;}
      if(typeof e.data?.text==='string'){suggested=parse(e.data.text);el('bdSRText').textContent=e.data.text;el('bdSRDetails').hidden=!e.data.text;for(const k of ['amount','date','ref','bank','sender','receiver'])if(!el('bdSR_'+k).value)el('bdSR_'+k).value=suggested[k]||'';el('bdSRStatus').textContent='ممکنہ تفصیلات مل گئیں۔ اصل رسید سے ضرور ملائیں؛ خالی خانے خود لکھیں۔';finish();}
      else if(e.data?.error)fail();
    }
    function fail(){if(job!==generation)return;el('bdSRStatus').textContent='خودکار پڑھائی نہیں ہو سکی۔ رسید موجود ہے؛ تفصیلات خود لکھ سکتے ہیں۔';finish();}
    window.addEventListener('message',receive);timer=setTimeout(fail,180000);document.body.append(iframe);
  }
  const dialog=el('bdSharedReceiptDialog');
  function selectRows(){
    const kind=el('bdSRKind').value, target=el('bdSRTarget'), record=el('bdSRRecord');
    target.replaceChildren(new Option('منتخب کریں',''));record.replaceChildren(new Option('منتخب کریں',''));
    for(const p of kind==='owner'?db.projects:kind==='worker'?db.workers:[])target.add(new Option(kind==='owner'?(p.site||'پروجیکٹ')+' — '+(p.owner||''):p.name,String(p.id)));
    el('bdSRTargetLabel').hidden=!kind;el('bdSRRecordLabel').hidden=true;
  }
  function records(){
    const k=el('bdSRKind').value,id=el('bdSRTarget').value,r=el('bdSRRecord');
    r.replaceChildren(new Option('منتخب کریں',''),new Option('نیا مالی اندراج','new'));
    const list=k==='owner'?(db.projects.find(p=>String(p.id)===id)?.receiptLog||[]):bdWTPayments(id);recordChoices=list.slice();
    for(const [i,row] of list.entries())if(!bdOTFileValid(row.transferFile))r.add(new Option((row.date||'—')+' | '+(k==='owner'?row.amount:row.payment)+' ریال — صرف رسید منسلک کریں',String(i)));
    el('bdSRRecordLabel').hidden=!id;
  }
  function show(f,inbox,manualKind){
    stopRead();file=f;key=inbox||'';suggested={};for(const k of ['amount','date','ref','bank','sender','receiver'])el('bdSR_'+k).value='';
    el('bdSRName').textContent=f.name;el('bdSRStatus').textContent='اصل رسید کو دیکھ کر تفصیلات کی تصدیق کریں۔';el('bdSRDetails').hidden=true;el('bdSRText').textContent='';el('bdSRRead').disabled=false;
    el('bdSRKind').value=manualKind||'';selectRows();if(!dialog.open)dialog.showModal();read();
  }
  function pickFile(input,f){const dt=new DataTransfer();dt.items.add(f);input.files=dt.files;}
  function continueToForm(){
    const k=el('bdSRKind').value,id=el('bdSRTarget').value,record=el('bdSRRecord').value;
    if(!file||!id||!record||!['owner','worker'].includes(k)){alert('قسم، متعلقہ شخص اور نیا یا پرانا اندراج منتخب کریں۔');return;}
    if(!(k==='owner'?db.projects:db.workers).some(x=>String(x.id)===id)){alert('متعلقہ پروجیکٹ یا مزدور اب دستیاب نہیں۔');selectRows();return;}
    const p=k==='owner'?'bdOT':'bdWT';
    const data=Object.fromEntries(['amount','date','ref','bank','sender','receiver'].map(x=>[x,el('bdSR_'+x).value.trim()]));
    const list=k==='owner'?(db.projects.find(x=>String(x.id)===id)?.receiptLog||[]):bdWTPayments(id);
    const existing=record==='new'?null:recordChoices[Number(record)];
    if(record!=='new'&&(!existing||!list.includes(existing)||bdOTFileValid(existing.transferFile))){alert('ریکارڈ تبدیل ہو گیا؛ دوبارہ منتخب کریں۔');records();return;}
    if(existing&&((data.amount&&Number(data.amount)!==Number(k==='owner'?existing.amount:existing.payment))||(data.date&&data.date!==existing.date))&&!confirm('پڑھی گئی رقم یا تاریخ پرانے ریکارڈ سے مختلف ہے۔ اصل رسید اور ریکارڈ ملائیں۔ صرف رسید لگا کر پرانی رقم برقرار رکھنا چاہتے ہیں؟'))return;
    if((k==='owner'&&bdOTBusy)||(k==='worker'&&bdWTBusy)){alert('پہلے موجودہ اندراج مکمل کریں۔');return;}
    stopRead();dialog.close();
    if(k==='owner'){bdOwnerTransferOpen(id);if(existing)bdOTAttach(existing);else{el('bdOTMethod').value='bank';bdOwnerTransferFields();}}
    else{bdWorkerTransferOpen(id);if(existing)bdWTAttach(existing);}
    if(!existing){el(p+'Amount').value=data.amount;el(p+'Date').value=data.date&&bdOTDateValid(data.date)?data.date:'';}
    for(const [field,val] of [['Bank',data.bank],['Ref',data.ref],['Sender',data.sender],['Receiver',data.receiver]])if(val||!existing)el(p+field).value=val;
    pickFile(el(p+'File'),file);el(p+'Status').textContent='شیئر شدہ رسید منسلک ہے۔ رقم، تاریخ، نام اور ریفرنس اصل رسید سے ملائیں؛ ابھی حساب محفوظ نہیں ہوا۔';
    const assigned=el(p+'File').files[0];if(key){pendingFiles.set(assigned,key);pendingAttachment={input:el(p+'File'),file:assigned,key};}
  }
  const pendingFiles=new WeakMap();let pendingAttachment=null;
  async function clearInbox(inbox){
    if(!inbox)return;try{await (await caches.open(CACHE)).delete(urlKey(inbox));}catch(_){}
    const url=new URL(location.href);if(url.searchParams.get('sharedReceipt')===inbox){url.searchParams.delete('sharedReceipt');history.replaceState(null,'',url);}
  }
  window.bdReceiptSaved=f=>{const inbox=f&&(pendingFiles.get(f)||(pendingAttachment?.input.files[0]===f&&pendingAttachment.file===f?pendingAttachment.key:''));if(inbox){pendingAttachment=null;void clearInbox(inbox);}};
  el('bdSRPreview').onclick=()=>{if(!file)return;const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);};
  el('bdSRKind').onchange=selectRows;el('bdSRTarget').onchange=records;el('bdSRRead').onclick=read;el('bdSRContinue').onclick=continueToForm;
  el('bdSRDiscard').onclick=()=>{if(!confirm('صرف غیر محفوظ شیئر شدہ رسید ہٹائیں؟'))return;stopRead();void clearInbox(key);file=null;key='';dialog.close();};
  dialog.addEventListener('cancel',e=>{e.preventDefault();el('bdSRDiscard').click();});
  async function receive(){
    const params=new URLSearchParams(location.search),id=params.get('sharedReceipt'),err=params.get('receiptError');
    if(err){alert(err==='one'?'ایک وقت میں صرف ایک رسید شیئر کریں۔':err==='format'?'JPG، PNG، WEBP یا 400 KB تک PDF منتخب کریں۔':'رسید وصول نہیں ہو سکی؛ دوبارہ شیئر کریں۔');const u=new URL(location.href);u.searchParams.delete('receiptError');history.replaceState(null,'',u);}
    try{const cache=await caches.open(CACHE);for(const req of await cache.keys()){const resp=await cache.match(req);if(Date.now()-Number(resp?.headers.get('X-Receipt-Created')||0)>86400000)await cache.delete(req);}}catch(_){}
    if(!id||!/^[a-f0-9-]{36}$/i.test(id))return;
    try{const cache=await caches.open(CACHE),resp=await cache.match(urlKey(id));if(!resp||Date.now()-Number(resp.headers.get('X-Receipt-Created')||0)>86400000)throw Error();const blob=await resp.blob();if(!supported.includes(blob.type))throw Error();show(new File([blob],decodeURIComponent(resp.headers.get('X-Receipt-Name')||'receipt'),{type:blob.type}),id);}
    catch(_){alert('شیئر شدہ رسید دستیاب نہیں؛ دوبارہ شیئر کریں۔');await clearInbox(id);}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',receive,{once:true});else receive();
})();
