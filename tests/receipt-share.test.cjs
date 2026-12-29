const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {parse}=require('../receipt-share.js');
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
async function main(){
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
 const s=html.slice(html.indexOf('function bdOTNorm'),html.indexOf('function bdOwnerTransferFields'));
 const w=html.slice(html.indexOf('function bdWTCommit'),html.indexOf('function bdWTWorker'));
 const notices=[];let approved=true;const ledger=vm.createContext({bdFinalRound:n=>Math.round(n*100)/100,console,alert:x=>notices.push(x),confirm:()=>approved});
 vm.runInContext(s+w,ledger);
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
 assert.equal(ledger.bdOTConfirmReceipt({},' '),false);assert.equal(ledger.bdOTConfirmReceipt({},'---'),false);assert.equal(notices.length,2);
 approved=false;assert.equal(ledger.bdOTConfirmReceipt({},'REF123'),false);assert.equal(ledger.bdOTConfirmReceipt(null,''),true);
 approved=true;assert.equal(ledger.bdOTConfirmReceipt({},'REF123'),true);
 assert.match(html,/method==='bank'&&!bdOTConfirmReceipt\(file,transferRef\)/);
 assert.match(html,/if\(!bdOTConfirmReceipt\(file,transferRef\)\)return/);
 console.log('PASS: cross-ledger normalized references, Arabic/English bank names, raw hash and legacy file duplicate, required reference and SAR confirmation');
 assert.match(html,/bdWTDuplicate\(db,row,existing\)/);
 console.log('PASS: existing owner and worker attachments preserve amounts, new entries, duplicate detection, rollback on storage failure');
 // Syntax check every inline classic script (modules are excluded).
 let n=0;for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){if(/\btype\s*=\s*["']module["']/i.test(m[1])||!m[2].trim())continue;new vm.Script(m[2]);n++;}
 console.log('PASS: '+n+' inline scripts compile');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
