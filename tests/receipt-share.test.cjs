const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {parse,needsPdfOCR,readPdfReceipt,pdfSuggestions}=require('../receipt-share.js');
const text='Transfer amount: SAR 1,200.50\nTransaction date: 2026-12-29\nReference number: ABC123456\nSender bank: Al Rajhi\nSender name: Ali Ahmad\nBeneficiary name: Omar Saleh';
assert.deepEqual(parse(text),{amount:'1200.5',date:'2026-12-29',ref:'ABC123456',currency:'sar',bank:'Al Rajhi',sender:'Ali Ahmad',receiver:'Omar Saleh'});
const ar=parse('مبلغ التحويل: ١٬٢٠٠٫٥٠ ريال سعودي\nتاريخ التحويل: ٢٩/١٢/٢٠٢٦\nرقم المرجع: ABCD123\nبنك المرسل: الراجحي\nاسم المرسل: أحمد\nاسم المستفيد: محمد');
assert.equal(ar.amount,'1200.5');assert.equal(ar.currency,'sar');assert.equal(ar.date,'2026-12-29');assert.equal(ar.sender,'أحمد');assert.equal(ar.receiver,'محمد');
assert.equal(parse('Amount: 100 SAR\nAmount: 200 SAR').amount,'');
assert.equal(parse('Date: 04/05/2026').date,''); // ambiguous day/month, never guess
assert.equal(parse('Date: 31/02/2026').date,'');
assert.equal(parse('Fee: 10 SAR\nBalance: 5000 SAR').amount,'');
assert.equal(parse('Beneficiary bank: Al Rajhi').bank,'');
console.log('PASS: Arabic/English parser, ambiguous amount/date, fee/balance and receiver bank excluded');
// Explicit foreign currencies (prefix/suffix, symbols, Arabic, separate or wrapped currency)
for(const t of ['Amount: 100 USD','Amount: USD 100','Amount: $100','Amount: 100 AED','Amount: 100 EUR','Amount: 100 QAR','Amount: 100 PKR','المبلغ: ١٠٠ دولار','مبلغ التحويل: ١٠٠ ريال قطري','Amount: 100\nCurrency: USD','Amount: 100 SAR\nCurrency: USD','Amount: 100 SAR\nAmount: 100 AED','Amount:\n100\nUSD','Amount: USD 100.123']){
 const r=parse(t);assert.equal(r.amount,'',t);assert.equal(r.currency,'foreign',t);
}
for(const t of ['Amount: 100','Amount: 100 ريال','Amount: 100 riyal','Amount: 100\nCurrency: ريال']){
 const r=parse(t);assert.equal(r.amount,'',t);assert.equal(r.currency,'unknown',t);
}
for(const t of ['Amount: 100 SAR','Amount: SAR 100','Amount: 100 ر.س','مبلغ التحويل: ١٠٠ ريال سعودي','Amount: 100\nCurrency: Saudi Riyal (SAR)','Amount: 100\nSAR','Amount: 100 SAR\nFee: 10 USD','Amount: 100 SAR\nAmount: 100.00 SAR']){
 const r=parse(t);assert.equal(r.amount,'100',t);assert.equal(r.currency,'sar',t);
}
assert.equal(parse('Amount: -100 SAR').amount,'');
assert.equal(parse('Reference: ABCD 1234').ref,'ABCD 1234');
assert.equal(parse('رقم المرجع: ١٢٣-٤٥٦').ref,'123-456');
console.log('PASS: explicit foreign currency blocked; unknown currency not guessed; valid SAR prefix/suffix/Arabic/wrapped amounts');
// Regression: bank fields, account-holder fields and financial fields are distinct.
const parties=[
 ['Sender bank\nAl Rajhi',{bank:'Al Rajhi',sender:'',receiver:''}],
 ['Sender Bank Al Rajhi',{bank:'Al Rajhi',sender:'',receiver:''}],
 ['Beneficiary bank\nSNB',{bank:'',sender:'',receiver:''}],
 ['Receiver bank: Riyad Bank',{bank:'',sender:'',receiver:''}],
 ['بنك المرسل\nالراجحي\nبنك المستفيد\nالبنك الأهلي',{bank:'الراجحي',sender:'',receiver:''}],
 ['المرسل\nبنك المرسل\nالراجحي\nالمستفيد\nبنك المستفيد\nالأهلي',{bank:'الراجحي',sender:'',receiver:''}],
 ['Sender bank\nSender name: Ahmed Test\nBeneficiary name: Omar Test',{bank:'',sender:'Ahmed Test',receiver:'Omar Test'}],
 ['Sender bank: Al Rajhi\nSender account holder name: Ahmed Test\nBeneficiary bank: SNB\nBeneficiary account name\nOmar Test',{bank:'Al Rajhi',sender:'Ahmed Test',receiver:'Omar Test'}],
 ['اسم بنك المرسل: مصرف الراجحي\nاسم صاحب حساب المرسل: أحمد علي\nاسم صاحب حساب المستفيد\nمحمد عمر',{bank:'مصرف الراجحي',sender:'أحمد علي',receiver:'محمد عمر'}],
 ['Sender account number: 123456\nBeneficiary IBAN: SA123456',{bank:'',sender:'',receiver:''}],
 ['Sender name\nSender IBAN\nSA123456\nBeneficiary name\nReference: REF1234',{bank:'',sender:'',receiver:''}],
 ['Sender name: Ahmed\nSender name: Omar',{bank:'',sender:'',receiver:''}],
 ['Sender-Ahmed Test\nBeneficiary-Omar Test',{bank:'',sender:'Ahmed Test',receiver:'Omar Test'}]
];
for(const [t,expected] of parties){
 const {bank,sender,receiver}=parse('Amount: 100 SAR\n'+t);
 assert.deepEqual({bank,sender,receiver},expected,t);
}
console.log('PASS: '+parties.length+' bank/account-holder separation cases (English/Arabic, wrapped, empty, ambiguous labels)');
// A currency-only continuation belongs to the amount even if the code is
// unsupported or conflicts with a different SAR field. Fees/balances don't.
const conflicts=[
 'Amount: 100\nCHF\nCurrency: SAR','Amount: 100\nchf\nCurrency: SAR',
 'Amount: 100 SAR\nCHF','Amount: 100\nSAR\nCHF','Amount: 100\nSAR\nSEK',
 'Amount: 100\nXYZ\nCurrency: SAR','Amount: 100\nCurrency: SAR\nCHF',
 'Amount: 100\nCHF/SAR','Amount: 100 SAR\nCHF 100','Amount: 100 SAR\n100 CHF',
 'Amount: 100\nSwiss Franc\nCurrency: SAR','المبلغ: ١٠٠\nفرنك سويسري\nالعملة: ريال سعودي',
 'Amount: CHF 100.123\nCurrency: SAR','Amount: 100 SEK\nCurrency: SAR',
 'Amount: 100\nCurrency: CHF','Amount: 100 SAR CHF','Amount: 100\nSAR\nAED'
];
for(const t of conflicts){const r=parse(t);assert.equal(r.amount,'',t);assert.equal(r.currency,'foreign',t);}
for(const t of [
 'Amount: 100 SAR\nSender bank\nAl Rajhi','Amount: 100\nSAR\nFee: 5 CHF',
 'Amount: 100\nCurrency: SAR\nBalance: 200 CHF','Amount: 100 SAR\nBeneficiary bank\nSNB',
 'Amount: 100\nSAR\nSender name: Ali','Amount: 100 SAR\nCurrency:',
 'Amount: 100 SAR\nDate: 2026-12-29'
]){const r=parse(t);assert.equal(r.amount,'100',t);assert.equal(r.currency,'sar',t);}
console.log('PASS: '+conflicts.length+' conflicting/unsupported currency cases blocked; 7 valid SAR cases retained');
const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest'));
assert.equal(manifest.share_target.action,'./share-receipt');assert.equal(manifest.share_target.method,'POST');
const stores=new Map(),listeners={};
const cacheMock=name=>{if(!stores.has(name))stores.set(name,new Map());const c=stores.get(name);const key=x=>String(x.url||x);return {keys:async()=>[...c.keys()],match:async k=>c.get(key(k))?.clone(),put:async(k,v)=>c.set(key(k),v.clone()),delete:async k=>c.delete(key(k))};};
const ctx=vm.createContext({URL,Request,Response,File,FormData,crypto:crypto.webcrypto,Date,console,caches:{open:async name=>cacheMock(name)},self:{location:new URL('https://example.test/buraq/sw.js'),addEventListener:(k,f)=>listeners[k]=f},fetch:()=>{throw Error('Network must not be used for POST');}});
vm.runInContext(fs.readFileSync('sw.js','utf8'),ctx);
async function share(files){
 const data=new FormData();for(const f of files)data.append('receipt',f);
 const req=new Request('https://example.test/buraq/share-receipt',{method:'POST',body:data});
 let response;listeners.fetch({request:req,respondWith:p=>response=p});return await response;
}
// Actual fallback coordinator: fake page text and recognizer isolate the logic
// without loading a production account, remote OCR libraries or real receipts.
async function checkPdfFallback(){
 const goodArabic='مبلغ التحويل: ١٢٥٫٥٠ ريال سعودي\nتاريخ التحويل: ٢٩/١٢/٢٠٢٦\nرقم المرجع: TEST-123456\nبنك المرسل: مصرف الراجحي\nاسم المرسل: أحمد علي\nاسم المستفيد: محمد عمر';
 const reverse='يدوعس لاير ١٢٥٫٥٠ :ليوحتلا غلبم\nيحجارلا فرصم :لسرملا كنب\nيلع دمحأ :لسرملا مسا\nرمع دمحم :ديفتسملا مسا';
 const broken='ل: \u0004 ي حو \b ت ال غ ل \u000f ب م ١٢٥٫٥٠ \u0004 ي ال سعود \u0004 ي ر';
 const fragmented='مبلغ التحویل: 125.50 SAR\nم ب ل غ ا ل ت ح و ي ل\nر ق م ا ل م ر ج ع';
 const partial='مبلغ التحويل: ١٢٥٫٥٠ ريال سعودي\nتاريخ التحويل: ٢٩/١٢/٢٠٢٦\nمصرف الراجحي';
 const cleanEnglish='Amount: 125.50 SAR\nDate: 2026-12-29\nReference: TEST-123456\nSender bank: Al Rajhi\nSender name: Ahmed Test\nBeneficiary name: Omar Test';
 for(const x of [reverse,broken,fragmented,partial,'','scanned image','Long unreadable text with no meaningful receipt fields whatsoever'])assert.ok(needsPdfOCR(x,parse),x);
 for(const x of [goodArabic,cleanEnglish])assert.equal(needsPdfOCR(x,parse),false,x);
 function fakeDoc(pages){return {numPages:pages.length,getPage:async i=>{
   const v=pages[i-1];if(v==='PAGE_ERROR')throw Error('page missing');
   return {index:i,getTextContent:async()=>{if(v==='TEXT_ERROR')throw Error('bad text layer');return {items:v.split('\n').map(str=>({str,hasEOL:true}))};}};
 }};}
 for(const x of [reverse,broken,fragmented,'','TEXT_ERROR']){
  let calls=0;const r=await readPdfReceipt(fakeDoc([x]),async()=>{calls++;return goodArabic;},parse,needsPdfOCR);
  assert.equal(calls,1,x);assert.equal(r.ocrPages,1);assert.equal(r.incomplete,false);
  assert.deepEqual(pdfSuggestions(r,parse).data,parse(goodArabic));
 }
 let calls=0;const r=await readPdfReceipt(fakeDoc([goodArabic,cleanEnglish]),async()=>{calls++;throw Error('unexpected');},parse,needsPdfOCR);
 assert.equal(calls,0);assert.equal(r.ocrPages,0);
 const failed=await readPdfReceipt(fakeDoc([cleanEnglish,reverse]),async()=>{throw Error('OCR unavailable');},parse,needsPdfOCR);
 assert.equal(failed.incomplete,true);assert.equal(pdfSuggestions(failed,parse).data.amount,'');
 const gibberish=await readPdfReceipt(fakeDoc([reverse]),async()=> 'unreadable picture with no receipt labels',parse,needsPdfOCR);
 assert.equal(gibberish.incomplete,true);assert.equal(pdfSuggestions(gibberish,parse).data.amount,'');
 let alerts=0;
 const rawForeign=await readPdfReceipt(fakeDoc(['مبلغ التحويل: ١٢٥٫٥٠ ريال قطري\n'+reverse]),async()=>goodArabic,parse,needsPdfOCR,()=>alerts++);
 assert.equal(alerts,1);assert.equal(pdfSuggestions(rawForeign,parse).data.currency,'foreign');assert.equal(pdfSuggestions(rawForeign,parse).data.amount,'');
 const ocrForeign=await readPdfReceipt(fakeDoc([reverse]),async()=> 'مبلغ التحويل: ١٢٥٫٥٠ ريال قطري\nرقم المرجع: TEST-123456',parse,needsPdfOCR);
 assert.equal(pdfSuggestions(ocrForeign,parse).data.currency,'foreign');
 const rawForeignFailed=await readPdfReceipt(fakeDoc(['مبلغ التحويل: ١٢٥٫٥٠ ريال قطري\n'+reverse]),async()=>{throw Error('OCR failed');},parse,needsPdfOCR);
 assert.equal(pdfSuggestions(rawForeignFailed,parse).data.currency,'foreign');
 const discrepant=await readPdfReceipt(fakeDoc([partial]),async()=>goodArabic.replace('١٢٥٫٥٠','١٥٠٫٥٠'),parse,needsPdfOCR);
 const resolved=pdfSuggestions(discrepant,parse);assert.ok(resolved.conflicts.includes('amount'));assert.equal(resolved.data.amount,'');assert.equal(resolved.data.currency,'unknown');
 const missingPage=await readPdfReceipt(fakeDoc([cleanEnglish,'PAGE_ERROR']),async()=>goodArabic,parse,needsPdfOCR);
 assert.equal(missingPage.incomplete,true);assert.equal(pdfSuggestions(missingPage,parse).data.amount,'');
 let limit=0;const four=await readPdfReceipt(fakeDoc(['','','','']),async()=>{limit++;return goodArabic;},parse,needsPdfOCR);
 assert.equal(limit,3);assert.equal(four.incomplete,true);assert.equal(pdfSuggestions(four,parse).data.amount,'');
 console.log('PASS: PDF fallback detection, page OCR routing, clean-text bypass, scan/error/unknown fallback, preserved foreign evidence, conflicts, 3-page safety cap');
}
// Run the real browser-side receipt script with a simulated DOM/cache and OCR
// messages. Verify that a foreign result cannot be bypassed by editing the
// amount or rereading, and neither financial form opens.
async function checkManualShare(){
 const id='12345678-1234-1234-1234-123456789012',elements=new Map(),opened=[],alerts=[];
 const elem=id=>{if(!elements.has(id))elements.set(id,{value:'',open:false,disabled:false,hidden:false,files:[],textContent:'',replaceChildren(){this.value='';},add(){},addEventListener(){},showModal(){this.open=true;},close(){this.open=false;}});return elements.get(id);};
 const response=new Response(new Blob(['test photo'],{type:'image/png'}),{headers:{'Content-Type':'image/png','X-Receipt-Created':String(Date.now()),'X-Receipt-Name':'test.png'}});
 const owner={id:'owner',receiptLog:[{date:'2026-12-01',amount:100}]},worker={id:'worker'},payment={date:'2026-12-01',payment:100};
 const context=vm.createContext({window:{},URL,URLSearchParams,File,Blob,Response,Date,console,location:new URL('https://test.invalid/index.html?sharedReceipt='+id),
 caches:{open:async()=>({keys:async()=>[],match:async()=>response.clone()})},
 document:{readyState:'complete',getElementById:elem,createElement:()=>{throw Error('OCR or extra frame must not be created');}},
 db:{projects:[owner],workers:[worker]},bdWTPayments:()=>[payment],bdOTFileValid:()=>false,bdOTBusy:false,bdWTBusy:false,
 Option:function(){},alert:x=>alerts.push(x),confirm:()=>true,
 DataTransfer:class{constructor(){this.files=[];this.items={add:f=>this.files.push(f)};}},
 bdOwnerTransferOpen:x=>opened.push(['owner',x]),bdOwnerTransferFields(){},bdOTAttach:r=>opened.push(['owner-old',r]),
 bdWorkerTransferOpen:x=>opened.push(['worker',x]),bdWTAttach:r=>opened.push(['worker-old',r])});
 vm.runInContext(fs.readFileSync('receipt-share.js','utf8'),context);
 for(let i=0;i<20&&!elem('bdSharedReceiptDialog').open;i++)await new Promise(r=>setImmediate(r));
 assert.equal(elem('bdSharedReceiptDialog').open,true);
 for(const [kind,record] of [['owner','new'],['worker','0']]){
  elem('bdSRKind').value=kind;elem('bdSRKind').onchange();elem('bdSRTarget').value=kind;elem('bdSRTarget').onchange();elem('bdSRRecord').value=record;
  elem('bdSRContinue').onclick();assert.equal(elem((kind==='owner'?'bdOT':'bdWT')+'File').files[0].name,'test.png');
 }
 assert.deepEqual(opened,[['owner','owner'],['worker','worker'],['worker-old',payment]]);assert.equal(alerts.length,0);
 console.log('PASS: shared receipt routes to new owner and existing worker without OCR, reference or auto-filled amount');
}
async function main(){
 await checkPdfFallback();
 await checkManualShare();
 for(const [name,type,body] of [['receipt.pdf','application/pdf','%PDF-1.4 test'],['receipt.png','image/png','fake-image-bytes']]){
  const r=await share([new File([body],name,{type})]);assert.equal(r.status,303);
  const url=new URL(r.headers.get('location'));assert.equal(url.pathname,'/buraq/index.html');
  const id=url.searchParams.get('sharedReceipt');assert.ok(id);
  const key='https://example.test/buraq/.receipt-inbox/'+id,c=await cacheMock('buraq-shared-receipts-v1'),proof=await c.match(key);
  assert.equal(await proof.text(),body);assert.equal(proof.headers.get('content-type'),type);
  let resp;listeners.fetch({request:new Request(key),respondWith:x=>resp=x});assert.equal((await resp).status,404);
 }
 for(const [files,error] of [[[],'one'],[[new File(['a'],'a.pdf',{type:'application/pdf'}),new File(['b'],'b.pdf',{type:'application/pdf'})],'one'],[[new File(['a'],'a.exe',{type:'application/octet-stream'})],'format'],[[new File([new Uint8Array(400*1024+1)],'a.pdf',{type:'application/pdf'})],'format']]){
  const r=await share(files);assert.equal(new URL(r.headers.get('location')).searchParams.get('receiptError'),error);
 }
 console.log('PASS: service worker POST, PDF/image local staging, private inbox URL, rejection of multi-file/unsupported/large PDF');
 // Evaluate the exact ledger commit functions in isolated fixture DB, without real account or Firebase.
 const html=fs.readFileSync('index.html','utf8');
 const totals=html.slice(html.indexOf('function bdFinalMoney'),html.indexOf('function bdFinalAmounts'));
 const s=html.slice(html.indexOf('function bdOTNorm'),html.indexOf('function bdOwnerTransferFields'));
 const w=html.slice(html.indexOf('function bdWTCommit'),html.indexOf('function bdWTWorker'));
 const notices=[];let approved=true;const ledger=vm.createContext({bdFinalRound:n=>Math.round(n*100)/100,console,alert:x=>notices.push(x),confirm:()=>approved});
 vm.runInContext(totals+s+w,ledger);
 const p={received:100,receiptLog:[{id:'old',date:'2026-12-01',amount:100}]};
 const old=p.receiptLog[0],proof={transferFile:{data:'mock-receipt'},transferSender:'Sender'};
 ledger.bdOTCommit(p,{...proof,method:'bank',amount:100,date:old.date},old,()=>{});
 assert.equal(p.received,100);assert.equal(p.receiptLog.length,1);assert.equal(p.receiptLog[0].transferSender,'Sender');
 ledger.bdOTCommit(p,{amount:75,date:'2026-12-29'},null,()=>{});assert.equal(p.received,175);
 assert.throws(()=>ledger.bdOTCommit(p,{amount:50},null,()=>{throw Error('quota')}));assert.equal(p.received,175);assert.equal(p.receiptLog.length,2);
 const worker={attendance:[{id:'old-w',payment:50,workerId:'w',date:'2026-12-01'}]};
 const existing=worker.attendance[0];ledger.bdWTCommit(worker,{...proof,bank:'bank',transferRef:'ref'},existing,()=>{});
 assert.equal(worker.attendance.length,1);assert.equal(worker.attendance[0].payment,50);assert.equal(worker.attendance[0].transferSender,'Sender');
 ledger.bdWTCommit(worker,{payment:75},null,()=>{});assert.equal(worker.attendance.reduce((a,x)=>a+x.payment,0),125);
 assert.throws(()=>ledger.bdWTCommit(worker,{payment:20},null,()=>{throw Error('quota')}));assert.equal(worker.attendance.length,2);
 assert.ok(ledger.bdWTDuplicate({projects:[p],attendance:worker.attendance},proof,null));
 // Duplicate detection is independent of the displayed bank language and applies across both ledgers.
 const original={transferRef:'ABC-١٢٣٤',bank:'Al Rajhi',transferFile:{data:'old-pdf',sha256:'digest-one'}};
 const financial={projects:[{receiptLog:[original]}],attendance:[{transferRef:'WD-7777',bank:'SNB',transferFile:{data:'old-image'}}]};
 for(const bank of ['Al Rajhi','مصرف الراجحي','الراجحی','ALRAJHI','Different bank','']){
  assert.ok(ledger.bdWTDuplicate(financial,{transferRef:'abc 1234',bank,transferFile:{data:'different-image'}},null),bank);
 }
 assert.ok(ledger.bdWTDuplicate(financial,{transferRef:'wd٧٧٧٧',bank:'البنك الأهلي السعودي'},null));
 assert.ok(ledger.bdWTDuplicate(financial,{transferRef:'NEW123',transferFile:{data:'other-compression',sha256:'digest-one'}},null));
 assert.ok(ledger.bdWTDuplicate(financial,{transferRef:'OTHER',transferFile:{data:'old-image'}},null));
 assert.ok(!ledger.bdWTDuplicate(financial,{transferRef:'OTHER',bank:'Al Rajhi',transferFile:{data:'unique',sha256:'unique'}},null));
 assert.ok(!ledger.bdWTDuplicate(financial,original,original));
 assert.equal(original.bank,'Al Rajhi');assert.equal(original.transferRef,'ABC-١٢٣٤');
 assert.match(html,/id="bdOTRef" type="hidden"|type="hidden" id="bdOTRef"/);
 assert.match(html,/type="hidden" id="bdWTRef"/);
 assert.ok(!html.includes('bdOTConfirmReceipt('));
 assert.ok(!ledger.bdWTDuplicate(financial,{transferRef:'',transferFile:{data:'unique-image'}},null));
 console.log('PASS: optional references, cross-ledger legacy reference and file duplicate detection');
 assert.match(html,/bdWTDuplicate\(db,row,existing\)/);
 console.log('PASS: existing owner and worker attachments preserve amounts, new entries, duplicate detection, rollback on storage failure');
 // Syntax check every inline classic script (modules are excluded).
 let n=0;for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){if(/\btype\s*=\s*["']module["']/i.test(m[1])||!m[2].trim())continue;new vm.Script(m[2]);n++;}
 console.log('PASS: '+n+' inline scripts compile');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
