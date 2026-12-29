/* Receipt import: local staging, conservative suggestions, explicit financial confirmation. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const CACHE = 'buraq-shared-receipts-v1';
  const supported = ['application/pdf','image/jpeg','image/png','image/webp'];
  const digits = s => String(s||'').normalize('NFKC').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=1776?1776:1632))).replace(/\u066b/g,'.').replace(/\u066c/g,',').replace(/[\u200e\u200f\u061c]/g,'');
  function parse(text) {
    const t=digits(text).replace(/\r/g,'');
    const lines=t.split('\n').map(s=>s.trim()).filter(Boolean);
    // Match complete field labels before reading values. In particular, “Sender bank”
    // and “Beneficiary bank” are not person names, even without punctuation.
    const label = words => new RegExp('^(?:'+words+')(?=\\s|[:：-]|$)\\s*','i');
    const bankLabel=label('sender bank(?: name)?|sending bank(?: name)?|remitter bank(?: name)?|from bank|بنك المرسل|اسم بنك المرسل|البنك المرسل|البنك المحول منه|بنك المحول');
    const receiverBankLabel=label('beneficiary bank(?: name)?|recipient bank(?: name)?|receiver bank(?: name)?|receiving bank(?: name)?|to bank|بنك المستفيد|اسم بنك المستفيد|بنك المستلم|البنك المستفيد|البنك المحول إليه');
    const senderLabel=label('sender account holder(?: name)?|sender account name|sender name|remitter name|from name|sender|remitter|اسم صاحب حساب المرسل|اسم صاحب الحساب المرسل|اسم حساب المرسل|اسم المرسل|اسم المحول|المرسل|المحول');
    const receiverLabel=label('beneficiary account holder(?: name)?|recipient account holder(?: name)?|receiver account holder(?: name)?|beneficiary account name|recipient account name|receiver account name|beneficiary name|recipient name|receiver name|beneficiary|recipient|receiver|اسم صاحب حساب المستفيد|اسم صاحب حساب المستلم|اسم حساب المستفيد|اسم المستفيد|اسم المستلم|المستفيد|المستلم');
    const amountLabel=label('transfer amount|amount transferred|transaction amount|amount|المبلغ المحول|مبلغ التحويل|مبلغ العملية|المبلغ|رقم کی مقدار');
    const currencyLabel=label('transfer currency|transaction currency|currency|عملة التحويل|عملة العملية|العملة|کرنسی');
    const refLabel=label('transaction reference(?: number)?|reference(?: number| no\\.)?|transaction id|رقم المرجع|الرقم المرجعي|رقم العملية|رقم الحوالة');
    const dateLabel=label('transfer date|transaction date|date|تاريخ التحويل|تاريخ العملية|التاريخ');
    const otherLabel=label('(?:sender|remitter|beneficiary|recipient|receiver|receiving|from|to) (?:bank|account(?: number| no\\.| no| iban)?|iban|swift|bic|address|phone|id|country)|(?:bank|account)(?: name| number| no\\.| no| holder(?: name)?)?|iban|swift|bic|fee(?:s)?|transfer fee|balance|available balance|total|exchange rate|status|purpose|description|time|رقم حساب(?: المرسل| المستفيد| المستلم)?|حساب المرسل|حساب المستفيد|حساب المستلم|رقم الآيبان|الآيبان|ايبان|رقم الحساب|اسم البنك|البنك|اسم صاحب الحساب|الرسوم|رسوم التحويل|الرصيد|الإجمالي|سعر الصرف|الحالة|الغرض|الوقت');
    function field(line){
      // Explicit labels precede broad person labels, and unrelated fields never
      // become the value of an empty name, date, reference or amount field.
      for(const re of [bankLabel,receiverBankLabel,amountLabel,currencyLabel,refLabel,dateLabel]){
        const m=line.match(re);if(m)return {re,match:m[0]};
      }
      // A specific account-holder/name label must win over the generic account
      // label; an account number/IBAN must win over the bare person label.
      for(const re of [senderLabel,receiverLabel]){
        const m=line.match(re);
        if(m && !/^(?:sender|remitter|beneficiary|recipient|receiver|المرسل|المحول|المستفيد|المستلم)$/i.test(m[0].trim()))return {re,match:m[0]};
      }
      for(const re of [otherLabel,senderLabel,receiverLabel]){
        const m=line.match(re);if(m)return {re,match:m[0]};
      }
      return null;
    }
    function entries(re){
      return lines.flatMap((line,i)=>{
        const f=field(line);if(f?.re!==re)return [];
        const inline=line.slice(f.match.length).replace(/^\s*[:：]?\s*/,'').replace(re===amountLabel?/^[-–—]\s+/:/^[-–—]\s*/,'').trim();
        const next=lines[i+1]||'';
        const raw=inline||(!field(next)?next:'');
        const nextIndex=i+(inline||!raw?1:2);
        return [{raw, nextIndex}];
      });
    }
    function values(re,value){
      const out=entries(re).map(({raw})=>raw.match(value)?.[1]).filter(Boolean);
      const unique=[...new Set(out)];return unique.length===1?unique[0]:'';
    }
    function currencyOf(token){
      const v=String(token||'').normalize('NFKC').toLowerCase().replace(/[\u0640\u064b-\u065f\u200e\u200f\u061c]/g,'').trim().replace(/[\s.]+/g,'');
      if(!v||/^(?:ريال|ریال|riyal|rial|riyals|rials)$/.test(v))return 'unknown';
      if(/^(?:sar|(?:saudiriyals?|saudirials?|رس|ريالسعودي|ريالسعودية|الريالسعودي|الريالالسعودي|ریالسعودی|سعودیریال)(?:\(sar\))?)$/.test(v))return 'sar';
      return 'foreign'; // an explicit non-SAR token is never converted.
    }
    // Treat any isolated three-letter code after an amount as a currency marker,
    // including unsupported codes (CHF, SEK, XYZ, etc.). Do not rely on a short
    // hard-coded currency list, or interpret other labelled fields as currency.
    const foreignWord=/(?:\b(?:dollars?|euros?|pounds?|dirhams?|dinars?|rupees?|francs?|yen|yuan|krona|kronor|krone|baht|ringgit|rupiah|peso(?:s)?|lira|ruble(?:s)?|rands?)\b|دولار|درهم|دينار|جنيه|روبيه|روبية|فرنك|يورو|ليرة|ين ياباني|ريال\s+(?:قطري|عماني|يمني|إيراني)|[\p{Sc}])/iu;
    function adjacentCurrency(line){
      if(!line||field(line))return null;
      const c=currencyOf(line);
      if(c==='sar'||c==='unknown')return c;
      if(foreignWord.test(line))return 'foreign';
      // Also recognize adjacent code pairs or code+amount lines, such as
      // 'CHF/SAR', 'CHF 100' and '100 CHF'. A different labelled field
      // or an unrelated prose line terminates this currency context.
      const codes=line.match(/(?<![A-Za-z])[A-Za-z]{3}(?![A-Za-z])/g)||[];
      if(codes.length&&/^[\s\d.,:/()+\-A-Za-z]+$/.test(line)&&!/[A-Za-z]{4,}/.test(line)){
        if(codes.some(code=>code.toLowerCase()!=='sar'))return 'foreign';
        // A second numeric SAR amount is not proof of the first amount's currency.
        return /\d/.test(line)?null:'sar';
      }
      return null;
    }
    function followingCurrencies(start){
      const out=[];
      for(let i=start;i<lines.length;i++){
        const c=adjacentCurrency(lines[i]);if(c===null)break;out.push(c);
      }
      return out;
    }
    const currencies=entries(currencyLabel).flatMap(({raw,nextIndex})=>[currencyOf(raw),...followingCurrencies(nextIndex)]);
    const amounts=entries(amountLabel).map(({raw,nextIndex})=>{
      const following=followingCurrencies(nextIndex);
      // Match the full amount field including both sides, including negative
      // or malformed values; never drop a foreign code to recover a bare number.
      const m=raw.match(/^([^0-9]*?)([0-9]+(?:,[0-9]{3})*(?:\.\d{1,2})?)\s*([^0-9]*)$/);
      if(!m){
        const tokens=raw.match(/(?<![A-Za-z])[A-Za-z]{3}(?![A-Za-z])/g)||[];
        const hasForeign=foreignWord.test(raw)||tokens.some(c=>c.toLowerCase()!=='sar');
        return {currency:hasForeign||following.includes('foreign')?'foreign':'unknown',amount:''};
      }
      const markers=[currencyOf(m[1]),currencyOf(m[3]),...following];
      const currency=markers.includes('foreign')?'foreign':markers.includes('sar')||currencies.includes('sar')?'sar':'unknown';
      const n=Number(m[2].replace(/,/g,''));
      return {currency,amount:Number.isFinite(n)&&n>0&&n*100<=Number.MAX_SAFE_INTEGER?String(n):''};
    });
    const foreign=currencies.includes('foreign')||amounts.some(x=>x.currency==='foreign');
    const uniqueAmounts=[...new Set(amounts.map(x=>x.amount).filter(Boolean))];
    const currency=foreign?'foreign':amounts.length&&amounts.every(x=>x.currency==='sar')?'sar':'unknown';
    const amount=currency==='sar'&&uniqueAmounts.length===1&&amounts.every(x=>x.amount)?uniqueAmounts[0]:'';
    const ref=values(refLabel,/^([\p{L}\p{N}][\p{L}\p{N}\p{Dash_Punctuation} ]{3,119})$/iu);
    const rawDate=values(dateLabel,/^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})(?:\s|$)/);
    let date='';
    if(rawDate){let a=rawDate.split(/[-/.]/);if(a[0].length===4)date=[a[0],a[1].padStart(2,'0'),a[2].padStart(2,'0')].join('-');else if(+a[0]>12)date=[a[2],a[1].padStart(2,'0'),a[0].padStart(2,'0')].join('-');else if(+a[1]>12)date=[a[2],a[0].padStart(2,'0'),a[1].padStart(2,'0')].join('-');
      if(date){const d=new Date(date+'T00:00:00Z');if(isNaN(d)||d.toISOString().slice(0,10)!==date||+date.slice(0,4)<2000)date='';}}
    const name=/^([^\d:][^:]{1,99})$/;
    const person=/^([^\d:][^\d:]{1,99})$/;
    return {amount,date,ref,currency,
      bank:values(bankLabel,name),
      sender:values(senderLabel,person),
      receiver:values(receiverLabel,person)};
  }
  // PDF.js can return a long, visually ordered or damaged Arabic text layer.
  // Detect it without reversing digits, dates, references or person names.
  function needsPdfOCR(text,parseText){
    const t=String(text||'').normalize('NFKC').trim();
    if(t.length<30||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffd]/.test(t))return true;
    const data=parseText(t),arabic=/\p{Script=Arabic}/u.test(t);
    const fields=['amount','date','ref','bank','sender','receiver'];
    if(!fields.some(k=>data[k])&&data.currency==='unknown')return true;
    if(!arabic)return false;
    const reversed=['مبلغ التحويل','مبلغ العملية','تاريخ التحويل','رقم المرجع','بنك المرسل','اسم المرسل','اسم المستفيد','العملة','ريال سعودي'];
    if(reversed.some(x=>t.includes([...x].reverse().join(''))))return true;
    const words=(t.match(/\p{Script=Arabic}+/gu)||[]).filter(x=>/\p{L}/u.test(x));
    if(words.length>=6&&words.filter(x=>x.length===1).length/words.length>=0.35)return true;
    // A partial Arabic text layer can still contain a valid number while its
    // labels, currency, reference or parties are missing. Try visual OCR.
    return data.currency!=='sar'||fields.some(k=>!data[k]);
  }
  async function readPdfReceipt(doc,ocrPage,parseText,needsOCR,onForeign=()=>{}){
    const native=[],selected=[];
    let incomplete=doc.numPages>3,ocrPages=0,foreign=false;
    const check=text=>{
      if(!foreign&&text&&parseText(text).currency==='foreign'){foreign=true;onForeign();}
    };
    for(let i=1;i<=Math.min(doc.numPages,3);i++){
      let p,raw='';
      try{p=await doc.getPage(i);}catch(_){incomplete=true;continue;}
      try{
        const content=await p.getTextContent();
        raw=content.items.map(x=>typeof x.str==='string'?x.str+(x.hasEOL?'\n':' '):'').join('');
      }catch(_){/* A corrupt/missing text layer must not prevent visual OCR. */}
      native.push(raw);
      check(raw);check(native.join('\n'));
      if(!needsOCR(raw,parseText)){selected.push(raw);check(selected.join('\n'));continue;}
      ocrPages++;
      try{
        const scanned=String(await ocrPage(p)||'').trim();
        check(scanned);
        const recognized=parseText(scanned);
        if(!['amount','date','ref','bank','sender','receiver'].some(k=>recognized[k])&&recognized.currency==='unknown')throw Error('No readable receipt fields');
        if(!scanned||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffd]/.test(scanned))throw Error('Unreadable OCR');
        selected.push(scanned);check(scanned);check(selected.join('\n'));
      }catch(_){
        // Never use the rejected native text for automatic field suggestions.
        // Retain it separately only to preserve any known foreign currency.
        incomplete=true;
      }
    }
    return {text:selected.join('\n'),nativeText:native.join('\n'),incomplete,ocrPages,foreign};
  }
  function pdfSuggestions(result,parseText){
    const data=parseText(result.text),raw=parseText(result.nativeText||'');
    const conflicts=[];
    for(const k of ['amount','date','ref','bank','sender','receiver']){
      if(data[k]&&raw[k]&&data[k]!==raw[k]){conflicts.push(k);data[k]='';}
      if(result.incomplete)data[k]='';
    }
    if(result.foreign||raw.currency==='foreign'||data.currency==='foreign'){
      data.currency='foreign';data.amount='';
    }else if(result.incomplete||conflicts.includes('amount')){
      data.currency='unknown';data.amount='';
    }
    return {data,conflicts};
  }
  // The same helper functions are serialized into the isolated OCR frame and
  // exported here so tests run the actual fallback and reconciliation code.
  if(typeof module==='object'&&module.exports){module.exports={parse,needsPdfOCR,readPdfReceipt,pdfSuggestions};return;}
  let file=null, key='', suggested={}, foreignDetected=false, reading=false, cancelled=null, generation=0, recordChoices=[];
  const urlKey=id=>new URL('./.receipt-inbox/'+id,location.href).href;
  function frameMain(digits,parse,needsPdfOCR,readPdfReceipt){
    let busy=false;
    const send=data=>parent.postMessage(data,'*');
    const load=src=>new Promise((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=fail;document.head.append(s);});
    addEventListener('message',async e=>{
      if(e.source!==parent||e.data?.task!=='receipt'||busy)return;busy=true;
      let doc,worker;
      const ocr=async image=>{
        if(!worker){
          const base='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/';
          if(!globalThis.Tesseract)await load(base+'tesseract.min.js');
          worker=await Tesseract.createWorker('eng+ara',1,{workerPath:base+'worker.min.js',workerBlobURL:true,cacheMethod:'none'});
        }
        const r=await worker.recognize(image);return r.data.text||'';
      };
      try{
        const {bytes,type}=e.data;
        if(type==='application/pdf'){
          const base='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
          const pdf=await import(base+'pdf.mjs');
          pdf.GlobalWorkerOptions.workerSrc=base+'pdf.worker.mjs';
          doc=await pdf.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,disableFontFace:true,stopAtErrors:true}).promise;
          const result=await readPdfReceipt(doc,async p=>{
            const v=p.getViewport({scale:1}),viewport=p.getViewport({scale:Math.min(2,1800/Math.max(v.width,v.height))});
            const c=document.createElement('canvas');c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);
            await p.render({canvasContext:c.getContext('2d'),viewport}).promise;
            try{return await ocr(c);}finally{c.width=0;c.height=0;}
          },parse,needsPdfOCR,()=>send({foreign:true}));
          // Keep the existing size cap for returned receipt text, including
          // native evidence. Never auto-fill from a truncated extraction.
          const truncated=result.text.length>24000||result.nativeText.length>24000;
          send({...result,pdf:true,text:result.text.slice(0,24000),nativeText:result.nativeText.slice(0,24000),incomplete:result.incomplete||truncated});
        }else{const text=await ocr(new Blob([bytes],{type}));send({text:text.slice(0,24000)});}
      }catch(_){send({error:true});}finally{
        if(worker)try{await worker.terminate();}catch(_){}
        if(doc)try{await doc.destroy();}catch(_){}
        busy=false;
      }
    });send({ready:true});
  }
  function stopRead(){generation++;if(cancelled)cancelled();reading=false;}
  async function read(){
    if(!file||reading)return;stopRead();const job=generation;reading=true;const source=file;
    el('bdSRRead').disabled=true;el('bdSRStatus').textContent='رسید پڑھ رہے ہیں… پہلی بار انٹرنیٹ درکار ہے۔';
    const iframe=document.createElement('iframe');iframe.hidden=true;iframe.sandbox='allow-scripts';iframe.title='Receipt OCR';
    iframe.srcdoc='<!doctype html><meta charset="utf-8"><script>('+frameMain.toString()+')('+[digits,parse,needsPdfOCR,readPdfReceipt].map(fn=>'('+fn.toString()+')').join(',')+');<\/script>';
    let timer;
    function finish(){clearTimeout(timer);window.removeEventListener('message',receive);iframe.remove();if(cancelled===finish)cancelled=null;if(job===generation){reading=false;el('bdSRRead').disabled=false;}}
    cancelled=finish;
    function receive(e){
      if(e.source!==iframe.contentWindow||job!==generation)return;
      if(e.data?.ready){source.arrayBuffer().then(bytes=>{if(job===generation)iframe.contentWindow.postMessage({task:'receipt',bytes,type:source.type},'*',[bytes]);}).catch(fail);return;}
      if(e.data?.foreign===true){
        foreignDetected=true;el('bdSR_amount').value='';
        el('bdSRStatus').textContent='رسید میں غیر سعودی یا غیر منظور شدہ کرنسی ملی ہے۔ پڑھائی مکمل ہونے کا انتظار کریں۔';
      }
      if(typeof e.data?.text==='string'){
        const previous=suggested,result=e.data;
        const resolved=result.pdf?pdfSuggestions(result,parse):{data:parse(result.text),conflicts:[]};
        suggested=resolved.data;
        foreignDetected=foreignDetected||suggested.currency==='foreign';
        el('bdSRText').textContent=result.text;el('bdSRDetails').hidden=!result.text;
        for(const k of ['amount','date','ref','bank','sender','receiver']){
          const input=el('bdSR_'+k);
          if(resolved.conflicts.includes(k)){input.value='';continue;}
          // Replace only our previous automatic suggestion on a reread, not
          // a user's independent edit. Incomplete OCR cannot supply new data.
          if(!input.value||input.value===previous[k])input.value=suggested[k]||'';
        }
        if(foreignDetected){
          el('bdSR_amount').value='';el('bdSRStatus').textContent='رسید میں غیر سعودی یا غیر منظور شدہ کرنسی ہے؛ رقم محفوظ نہیں کی جا سکتی۔ درست سعودی ریال والی رسید شیئر کریں۔';
        }else if(result.pdf&&result.incomplete){
          el('bdSRStatus').textContent='PDF کی تصویری پڑھائی مکمل نہیں ہو سکی۔ خودکار تفصیلات محفوظ نہیں کی گئیں؛ اصل رسید سے خود تصدیق کریں۔';
        }else if(resolved.conflicts.length){
          el('bdSRStatus').textContent='PDF کی عبارت اور تصویری پڑھائی میں فرق ہے۔ مختلف خانے خالی کر دیے گئے ہیں؛ اصل رسید سے تصدیق کریں۔';
        }else if(suggested.currency!=='sar'){
          el('bdSRStatus').textContent='سعودی ریال کی کرنسی واضح نہیں۔ اصل رسید کی تصدیق کریں؛ صرف سعودی ریال کی رقم خود لکھیں۔';
        }else{
          el('bdSRStatus').textContent=result.pdf&&result.ocrPages?'PDF کی تصویری پڑھائی سے ممکنہ تفصیلات مل گئیں۔ اصل رسید سے ضرور ملائیں۔':'ممکنہ تفصیلات مل گئیں۔ اصل رسید سے ضرور ملائیں؛ خالی خانے خود لکھیں۔';
        }
        finish();
      }
      else if(e.data?.error)fail();
    }
    function fail(){if(job!==generation)return;for(const k of ['amount','date','ref','bank','sender','receiver']){const input=el('bdSR_'+k);if(input.value===suggested[k])input.value='';}suggested={};if(foreignDetected)el('bdSR_amount').value='';el('bdSRStatus').textContent=foreignDetected?'غیر سعودی یا غیر منظور شدہ کرنسی کی رسید محفوظ نہیں کی جا سکتی۔':'خودکار پڑھائی نہیں ہو سکی۔ رسید موجود ہے؛ تفصیلات خود لکھ سکتے ہیں۔';finish();}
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
    stopRead();file=f;key=inbox||'';suggested={};foreignDetected=false;for(const k of ['amount','date','ref','bank','sender','receiver'])el('bdSR_'+k).value='';
    el('bdSRName').textContent=f.name;el('bdSRStatus').textContent='اصل رسید کو دیکھ کر تفصیلات کی تصدیق کریں۔';el('bdSRDetails').hidden=true;el('bdSRText').textContent='';el('bdSRRead').disabled=false;
    el('bdSRKind').value=manualKind||'';selectRows();if(!dialog.open)dialog.showModal();read();
  }
  function pickFile(input,f){const dt=new DataTransfer();dt.items.add(f);input.files=dt.files;}
  function continueToForm(){
    if(reading){alert('رسید کی پڑھائی مکمل ہونے کا انتظار کریں۔');return;}
    if(foreignDetected){alert('غیر سعودی یا غیر منظور شدہ کرنسی کی رسید کو ریال کے طور پر محفوظ نہیں کیا جا سکتا۔');return;}
    const k=el('bdSRKind').value,id=el('bdSRTarget').value,record=el('bdSRRecord').value;
    if(!file||!id||!record||!['owner','worker'].includes(k)){alert('قسم، متعلقہ شخص اور نیا یا پرانا اندراج منتخب کریں۔');return;}
    if(!(k==='owner'?db.projects:db.workers).some(x=>String(x.id)===id)){alert('متعلقہ پروجیکٹ یا مزدور اب دستیاب نہیں۔');selectRows();return;}
    const p=k==='owner'?'bdOT':'bdWT';
    const data=Object.fromEntries(['amount','date','ref','bank','sender','receiver'].map(x=>[x,el('bdSR_'+x).value.trim()]));
    if(!bdOTRefValid(data.ref)){alert('اصل ٹرانزیکشن ریفرنس درج کریں؛ فرضی ریفرنس استعمال نہ کریں۔');return;}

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
