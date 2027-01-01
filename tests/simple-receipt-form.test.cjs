const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const html=fs.readFileSync('index.html','utf8');
const start=html.indexOf('<dialog id="bdOwnerTransferDialog"'),end=html.indexOf('<dialog id="bdSharedReceiptDialog"');
const scripts=[...html.slice(start,end).matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).join('\n');
const elements=new Map(),alerts=[],stores=new Map();
const $=id=>{if(!elements.has(id))elements.set(id,{value:'',files:[],dataset:{},style:{},hidden:false,disabled:false,open:false,textContent:'',addEventListener(){},replaceChildren(){},add(){},append(){},showModal(){this.open=true;},close(){this.open=false;}});return elements.get(id);};
const db={projects:[{id:'p',owner:'Owner',site:'Project',quote:1000,received:60,receiptLog:[{id:'old',date:'2026-12-01',amount:40,bank:'Old bank',transferRef:'OLD-REF'},{id:'pdf',date:'2026-12-02',amount:20,transferFile:{name:'old.pdf',data:'data:application/pdf;base64,JVBERi0='}}]}],workers:[{id:'w',name:'Worker',wage:80}],attendance:[{id:'old-w',workerId:'w',date:'2026-12-01',payMonth:'2026-12',payment:35,transferRef:'OLD-W',bank:'Old bank'}]};
let imageId='',failSave=false,approve=true;const buttons=[];
// Actual form and commit functions; fake DOM/canvas to isolate from real accounts and browser installation.
const context=vm.createContext({db,$,STORE:'test',window:{bdReceiptPreview:{saved(file){$('bdReceiptPhotoDialog').open=true;$('bdReceiptPhotoImg').src=file.data;}}},console,crypto:crypto.webcrypto,File,Blob,btoa,atob,Uint8Array,Date,URL:{createObjectURL:f=>(imageId=f.name,'blob:mock'),revokeObjectURL(){}},Image:class{width=100;height=100;set src(_){queueMicrotask(()=>this.onload());}},document:{createElementNS:()=>({setAttribute(){}}),createElement:tag=>tag==='canvas'?{getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,'+Buffer.from(imageId).toString('base64')}:{style:{},classList:{add(){}},setAttribute(){},append(child){if(child&&child.onclick)buttons.push(child);}}},Option:function(){},localStorage:{setItem:(k,v)=>{if(failSave)throw Error('quota');stores.set(k,v)}},alert:x=>alerts.push(x),confirm:()=>approve,
 todaySaudi:()=> '2026-12-30',money:String,bdFinalRound:n=>Math.round(n*100)/100,id:()=>crypto.randomUUID(),bdOrgProject:id=>db.projects.find(p=>p.id===id),bdFinalAmounts:p=>({received:p.received,balance:1000-p.received}),paymentMonth:r=>r.payMonth||r.date.slice(0,7),bdAttendanceMonth:r=>r.date.slice(0,7),workerTotals:()=>({paid:0,balance:0}),saudiStamp:()=>({time:'12:00'}),bdSimilarPayment:()=>false,bdConfirmRepeated:()=>true,renderManager(){},openWhatsApp(){}});
const sourceLines=html.split('\n');
function extract(name){const i=sourceLines.findIndex(x=>x.startsWith('function '+name+'('));assert.ok(i>=0,name);if(sourceLines[i].endsWith('}'))return sourceLines[i];const j=sourceLines.findIndex((x,n)=>n>i&&x==='}');assert.ok(j>i,name);return sourceLines.slice(i,j+1).join('\n');}
const accounting=['bdFinalMoney','bdFinalRound','bdOwnerReceiptSummary','bdOwnerCollectedTotal','bdOwnerDatedReceipts','bdFinalAmounts','bdCostDistinct','bdAttendanceRate','bdAttendanceAudit','bdAttendanceDays','bdAttendanceMonth','paymentMonth','workerTotals'].map(extract).join('\n');
vm.runInContext(accounting+'\n'+scripts,context);
const file=(prefix,name)=>{$(prefix+'File').files=name?[new File([name],name+'.png',{type:'image/png'})]:[];};
async function owner(amount,name){$('bdOTMethod').value='bank';$('bdOTAmount').value=String(amount);file('bdOT',name);await context.bdOwnerTransferSave(false);}
async function worker(amount,name){$('bdWTAmount').value=String(amount);file('bdWT',name);await context.bdWTSave(false);}
(async()=>{
 context.bdOwnerTransferOpen('p');await owner(100,'red');assert.equal(db.projects[0].received,160);assert.equal(db.projects[0].receiptLog.at(-1).transferRef,'');assert.match(db.projects[0].receiptLog.at(-1).transferFile.data,/^data:image\/jpeg/);
 await owner(10,null);assert.equal(db.projects[0].received,170);assert.equal(db.projects[0].receiptLog.at(-1).transferFile,undefined);
 context.bdOTAttach(db.projects[0].receiptLog[0]);file('bdOT','blue');await context.bdOwnerTransferSave(false);assert.equal(db.projects[0].received,170);assert.equal(db.projects[0].receiptLog.length,4);assert.equal(db.projects[0].receiptLog[0].transferRef,'OLD-REF');assert.equal(db.projects[0].receiptLog[0].bank,'Old bank');assert.equal(db.projects[0].receiptLog[1].transferFile.name,'old.pdf');
 context.bdOTView(db.projects[0].receiptLog[0].transferFile);assert.equal($('bdReceiptPhotoDialog').open,true);assert.match($('bdReceiptPhotoImg').src,/^data:image\/jpeg/);
 context.bdWorkerTransferOpen('w','2026-12');await worker(70,'green');assert.equal(db.attendance.length,2);assert.equal(db.attendance[1].transferRef,'');assert.ok(db.attendance[1].transferFile.sha256);
 await worker(15,null);assert.equal(db.attendance.length,3);assert.equal(db.attendance[2].transferFile,undefined);
 context.bdWTAttach(db.attendance[0]);file('bdWT','purple');await context.bdWTSave(false);assert.equal(db.attendance.length,3);assert.equal(db.attendance[0].payment,35);assert.equal(db.attendance[0].transferRef,'OLD-W');assert.equal(db.attendance[0].bank,'Old bank');
 await worker(21,'red');assert.equal(db.attendance.length,3);assert.match(alerts.at(-1),/پہلے ہی درج/);
 failSave=true;await worker(22,'orange');assert.equal(db.attendance.length,3);assert.match(alerts.at(-1),/محفوظ نہیں ہوا/);
 const saved=JSON.parse(stores.get('test'));assert.equal(saved.projects[0].received,170);assert.equal(saved.attendance.reduce((n,r)=>n+r.payment,0),120);assert.equal(saved.attendance[0].transferFile.name,'purple.jpg');
 failSave=false;const p=db.projects[0],w=db.workers[0];p.received=200; // 30 SAR historic unlogged total must survive.
 context.bdOwnerTransferOpen('p');const old=p.receiptLog[0],originalReceipt=old.transferFile,unrelated=p.receiptLog[1];
 assert.ok(buttons.some(b=>b.title==='مالی اندراج کی درستگی'));assert.ok(buttons.some(b=>b.title==='مالی اندراج حذف کریں'));assert.ok(buttons.some(b=>b.title==='صرف رسید کی تصویر حذف کریں'));
 context.bdLedgerOpen('owner',p,old,'edit');$('bdLedgerAmount').value='45';$('bdLedgerDate').value='2026-12-03';await context.bdLedgerSave();
 assert.equal(p.received,205);assert.equal(context.bdFinalAmounts(p).balance,795);assert.equal(p.receiptLog[0].amount,45);assert.equal(p.receiptLog[0].date,'2026-12-03');assert.equal(p.receiptLog[0].transferFile,originalReceipt);assert.equal(p.receiptLog[1],unrelated);
 context.bdLedgerOpen('owner',p,p.receiptLog[0],'photo');file('bdLedger','black');await context.bdLedgerSave();assert.equal(p.received,205);assert.equal(p.receiptLog[0].transferFile.name,'black.jpg');assert.equal(p.receiptLog[0].transferRef,'OLD-REF');
 approve=false;context.bdLedgerDelete('owner',p,p.receiptLog[0],true);assert.equal(p.receiptLog[0].transferFile.name,'black.jpg');approve=true;
 context.bdLedgerDelete('owner',p,p.receiptLog[0],true);assert.equal(p.received,205);assert.equal(p.receiptLog[0].transferFile,undefined);assert.equal(p.receiptLog[0].transferRef,'OLD-REF');
 const before=p.receiptLog;failSave=true;context.bdLedgerDelete('owner',p,p.receiptLog[0],false);assert.equal(p.received,205);assert.equal(p.receiptLog,before);failSave=false;
 context.bdLedgerDelete('owner',p,p.receiptLog[0],false);assert.equal(p.received,160);assert.equal(context.bdFinalAmounts(p).balance,840);assert.equal(p.receiptLog[0],unrelated);
 const incomplete={received:15,receiptLog:[{amount:20,date:'2026-12-01'}]};assert.equal(context.bdOwnerCollectedTotal(incomplete),20);assert.equal(incomplete.received,15);context.bdLedgerOwnerChange(incomplete,incomplete.receiptLog[0],'delete',{},()=>{});assert.equal(incomplete.received,0);
 // User-reported pattern: an existing dated receipt is present but historic aggregate is stale.
 const example={id:'example',quote:16000,received:0,receiptLog:[{date:'2026-12-28',amount:5000}]};
 const original=JSON.stringify(example);assert.equal(context.bdFinalAmounts(example).received,5000);assert.equal(context.bdFinalAmounts(example).balance,11000);assert.equal(JSON.stringify(example),original);
 example.received=5000;assert.equal(context.bdFinalAmounts(example).received,5000);example.received=7000;assert.equal(context.bdFinalAmounts(example).received,7000);assert.equal(context.bdFinalAmounts(example).balance,9000);
 example.received=0;const photo={data:'data:image/jpeg;base64,YQ=='};context.bdLedgerOwnerChange(example,example.receiptLog[0],'photo',{file:photo},()=>{});assert.equal(example.received,0);assert.equal(context.bdFinalAmounts(example).received,5000);
 context.bdLedgerOwnerChange(example,example.receiptLog[0],'removePhoto',{},()=>{});assert.equal(context.bdFinalAmounts(example).received,5000);assert.equal(example.received,0);
 context.bdOTCommit(example,{id:'new',date:'2026-12-29',amount:2000},null,()=>{});assert.equal(example.received,7000);assert.equal(context.bdFinalAmounts(example).balance,9000);
 context.bdLedgerOwnerChange(example,example.receiptLog[0],'edit',{amount:5500,date:'2026-12-28'},()=>{});assert.equal(example.received,7500);assert.equal(context.bdFinalAmounts(example).balance,8500);
 context.bdLedgerOwnerChange(example,example.receiptLog[0],'delete',{},()=>{});assert.equal(example.received,2000);assert.equal(context.bdFinalAmounts(example).balance,14000);
 const a1={id:'same',date:'2026-12-28',amount:5000},a2={...a1,transferFile:photo},dupP={quote:16000,received:0,receiptLog:[a1,a2]};assert.equal(context.bdOwnerCollectedTotal(dupP),5000);assert.equal(context.bdOwnerDatedReceipts(dupP).length,1);
 assert.throws(()=>context.bdLedgerOwnerChange(dupP,a1,'delete',{},()=>{}),/مشترک/);assert.equal(dupP.receiptLog.length,2);
 const conflictP={quote:16000,received:1000,receiptLog:[a1,{...a1,amount:6000}]};assert.equal(context.bdOwnerReceiptSummary(conflictP).conflict,true);assert.equal(context.bdOwnerCollectedTotal(conflictP),1000);assert.throws(()=>context.bdOTCommit(conflictP,{date:'2026-12-30',amount:500},null,()=>{}),/تصدیق/);assert.equal(conflictP.receiptLog.length,2);
 const rollback={received:0,receiptLog:[{date:'2026-12-28',amount:5000}]},rollbackJSON=JSON.stringify(rollback);assert.throws(()=>context.bdOTCommit(rollback,{date:'2026-12-30',amount:1000},null,()=>{throw Error('quota')}));assert.equal(JSON.stringify(rollback),rollbackJSON);
 const oldLegacy={received:0,receiptLog:[{date:'2026-12-28',amount:5000},{date:'2026-12-28',amount:5000}]};assert.equal(context.bdOwnerCollectedTotal(oldLegacy),10000); // separately logged no-ID transactions are not guessed to be duplicates.
 console.log('PASS: stale aggregate 0 + dated 5000 => received 5000 and balance 11000 (16000 contract); no double-count, legacy aggregate preservation, photo-only changes, new collection, edit, deletion, duplicate-ID/conflict guards, rollback.');

 context.bdWorkerTransferOpen('w','2026-12');let pure=db.attendance[1],pureReceipt=pure.transferFile;
 context.bdLedgerOpen('worker',w,pure,'edit');$('bdLedgerAmount').value='55';$('bdLedgerDate').value='2026-12-05';$('bdLedgerMonth').value='2026-11';$('bdLedgerNote').value='corrected';await context.bdLedgerSave();
 assert.equal(db.attendance[1].payment,55);assert.equal(db.attendance[1].payMonth,'2026-11');assert.equal(db.attendance[1].date,'2026-12-05');assert.equal(db.attendance[1].transferFile,pureReceipt);assert.equal(db.attendance[1].id,pure.id);assert.equal(context.workerTotals(w,'2026-11').paid,55);assert.equal(context.workerTotals(w,'2026-12').paid,50);
 context.bdLedgerOpen('worker',w,db.attendance[1],'photo');file('bdLedger','silver');await context.bdLedgerSave();assert.equal(db.attendance[1].transferFile.name,'silver.jpg');assert.equal(db.attendance[1].payment,55);
 context.bdLedgerDelete('worker',w,db.attendance[1],true);assert.equal(db.attendance[1].payment,55);assert.equal(db.attendance[1].transferFile,undefined);
 const untouched=db.attendance[2];context.bdLedgerDelete('worker',w,db.attendance[1],false);assert.equal(db.attendance.length,2);assert.equal(db.attendance[1],untouched);
 // Old combined attendance + payment: correction and deletion must never alter attendance.
 db.attendance[0]={...db.attendance[0],kind:'attendance',type:1,projectId:'p',wage:80,note:'old attendance'};
 const mixed=db.attendance[0];context.bdLedgerOpen('worker',w,mixed,'edit');assert.equal($('bdLedgerDate').disabled,true);assert.equal($('bdLedgerMonth').disabled,true);$('bdLedgerAmount').value='30';await context.bdLedgerSave();assert.equal(db.attendance[0].type,1);assert.equal(db.attendance[0].payment,30);assert.equal(db.attendance[0].date,mixed.date);
 const oldMixed=db.attendance[0];failSave=true;context.bdLedgerDelete('worker',w,oldMixed,false);assert.equal(db.attendance[0],oldMixed);failSave=false;
 context.bdLedgerDelete('worker',w,oldMixed,false);assert.equal(db.attendance[0].payment,0);assert.equal(db.attendance[0].type,1);assert.equal(db.attendance[0].wage,80);assert.equal(db.attendance[0].projectId,'p');assert.equal(db.attendance[0].note,'old attendance');assert.equal(db.attendance[0].transferFile,undefined);assert.equal(context.workerTotals(w,'2026-12').earned,80);assert.equal(context.workerTotals(w,'2026-12').balance,65);
 assert.equal(JSON.parse(stores.get('test')).attendance[0].type,1);
 // A stale row cannot be edited or deleted; duplicate photo is blocked.
 const stale=untouched;context.bdLedgerOpen('worker',w,stale,'edit');db.attendance[1]={...stale};$('bdLedgerAmount').value='999';await context.bdLedgerSave();assert.equal(db.attendance[1].payment,15);context.bdLedgerClose();
 context.bdLedgerOpen('worker',w,db.attendance[1],'photo');file('bdLedger','red');await context.bdLedgerSave();assert.equal(db.attendance[1].transferFile,undefined);assert.match($('bdLedgerStatus').textContent,/پہلے سے موجود/);context.bdLedgerClose();
 // Exact duplicate copies count as one logical payment: photo change and deletion cannot double payment.
 const copied={id:'copied',kind:'payment',type:0,workerId:'w',date:'2026-12-10',payMonth:'2026-12',payment:10,transferFile:{data:'data:image/jpeg;base64,YQ=='}};
 db.attendance.push(copied,{...copied});assert.equal(context.workerTotals(w,'2026-12').paid,25);
 context.bdLedgerWorkerChange(db,copied,'removePhoto',{},()=>{});assert.equal(context.workerTotals(w,'2026-12').paid,25);
 const edited=db.attendance.at(-1);context.bdLedgerWorkerChange(db,edited,'edit',{amount:12,date:'2026-12-10',month:'2026-12',note:''},()=>{});assert.equal(context.workerTotals(w,'2026-12').paid,27);
 context.bdLedgerWorkerChange(db,db.attendance.at(-1),'delete',{},()=>{});assert.equal(context.workerTotals(w,'2026-12').paid,15);
 // Same ID but different image: if removing it would collapse two counted payments, refuse safely.
 const a={id:'conflict',kind:'payment',type:0,workerId:'w',date:'2026-12-11',payMonth:'2026-12',payment:10};
 const b={...a,transferFile:{data:'data:image/jpeg;base64,Yg=='}};db.attendance.push(a,b);const conflicting=db.attendance;
 assert.throws(()=>context.bdLedgerWorkerChange(db,b,'removePhoto',{},()=>{}),/ڈپلیکیٹ/);assert.equal(db.attendance,conflicting);assert.equal(context.workerTotals(w,'2026-12').paid,35);
 console.log('PASS: owner edit/delete (including legacy unlogged total), worker edit/delete, photo-only replace/remove, row controls, confirmation, stale changes, cross-ledger duplicate, mixed attendance preservation and storage rollback.');
 console.log('PASS: both actual save handlers with/without receipt, no reference, legacy attachment/metadata/PDF, viewer, cross-ledger duplicate, rollback, serialized persistence (isolated DOM/canvas).');

 // Worker WhatsApp regression: real save/share handlers, isolated storage and synthetic receipt.
 db.attendance=[];context.bdWorkerTransferOpen('w','2026-12');
 vm.runInContext(['bdSimilarPayment','bdConfirmRepeated','respectfulName','wageMonthName'].map(extract).join('\n'),context);
 const calls=[];context.openWhatsApp=(phone,msg,sameTab)=>calls.push({phone,msg,sameTab});
 context.navigator={userActivation:{isActive:false}};db.workers[0].phone='0500000000';
 $('bdWTAmount').value='500';file('bdWT','share-500');
 const saving=context.bdWTSave(true);const doubleClick=context.bdWTSave(true);await Promise.all([saving,doubleClick]);
 assert.equal(db.attendance.length,1);assert.equal(context.workerTotals(w,'2026-12').paid,500);
 assert.ok(db.attendance[0].transferFile);assert.equal(calls.length,1);assert.equal(calls[0].sameTab,true);assert.equal($('bdWTShareAgain').hidden,false);
 const persisted=stores.get('test');context.navigator.userActivation.isActive=true;
 context.bdWTShareSaved();context.bdWTShareSaved();assert.equal(calls.length,3);
 assert.match(calls[0].msg,/500 ریال/);assert.match(calls[0].msg,/2026/);assert.equal(stores.get('test'),persisted);
 assert.equal(db.attendance.length,1);
 // Retry from old payment row cannot write or add another payment.
 const rowShare=buttons.findLast(b=>b.title==='محفوظ شدہ ادائیگی واٹس ایپ کریں — دوبارہ رقم درج نہیں ہوگی');assert.ok(rowShare);rowShare.onclick();assert.equal(calls.length,4);assert.equal(stores.get('test'),persisted);
 // Same date, worker, month and amount via save+share cannot create another payment, even without the photo.
 $('bdWTAmount').value='500';file('bdWT',null);await context.bdWTSave(true);assert.equal(db.attendance.length,1);assert.equal(calls.length,5);assert.equal(stores.get('test'),persisted);
 // Save again with identical fields cannot duplicate unless explicitly confirmed.
 approve=false;$('bdWTAmount').value='500';file('bdWT',null);await context.bdWTSave(false);approve=true;
 assert.equal(db.attendance.length,1);assert.equal(stores.get('test'),persisted);
 // A different attachment must not silently share the wrong receipt or create another payment.
 $('bdWTAmount').value='500';file('bdWT','different-proof');await context.bdWTSave(true);assert.equal(db.attendance.length,1);assert.equal(calls.length,5);assert.match($('bdWTStatus').textContent,/پہلے درج/);file('bdWT',null);
 // A real second distinct payment can be saved without photo, even when sharing fails.
 $('bdWTAmount').value='25';context.openWhatsApp=()=>{throw Error('popup blocked');};await context.bdWTSave(true);
 assert.equal(db.attendance.length,2);assert.equal(context.workerTotals(w,'2026-12').paid,525);assert.match($('bdWTStatus').textContent,/ادائیگی محفوظ ہے/);
 assert.equal($('bdWTShareAgain').hidden,false);const second=stores.get('test');
 context.openWhatsApp=(phone,msg)=>calls.push({phone,msg});context.bdWTShareSaved();assert.equal(stores.get('test'),second);
 // Attaching a picture to a previous payment and sharing must not change the amount or ID.
 const oldRow=db.attendance[1];context.bdWTAttach(oldRow);file('bdWT','old-payment-proof');await context.bdWTSave(true);
 assert.equal(db.attendance.length,2);assert.equal(db.attendance[1].id,oldRow.id);assert.equal(db.attendance[1].payment,25);assert.ok(db.attendance[1].transferFile);assert.equal(context.workerTotals(w,'2026-12').paid,525);
 // A failed storage write cannot start WhatsApp.
 const beforeFailure=calls.length,previous=stores.get('test');$('bdWTAmount').value='10';file('bdWT',null);failSave=true;await context.bdWTSave(true);failSave=false;
 assert.equal(db.attendance.length,2);assert.equal(calls.length,beforeFailure);assert.equal(stores.get('test'),previous);
 // Plain save followed by the main WhatsApp button reuses the saved row.
 $('bdWTAmount').value='35';file('bdWT',null);await context.bdWTSave(false);
 const afterPlain=stores.get('test'),plainCount=calls.length;assert.equal(db.attendance.length,3);assert.equal($('bdWTShareAgain').hidden,false);
 await context.bdWTSave(true);assert.equal(calls.length,plainCount+1);assert.equal(stores.get('test'),afterPlain);assert.equal(context.workerTotals(w,'2026-12').paid,560);
 // Both marked controls call the same guarded save function (explicit click handlers).
 assert.match(html,/<button id="bdWTSave" type="button" onclick="bdWTSave\(false\)">/);
 assert.match(html,/<button id="bdWTSend" type="button" onclick="bdWTSave\(true\)">/);
 // A 500 SAR payment entered earlier must receive only the new photo, never another charge.
 db.attendance=[{id:'prior',kind:'payment',workerId:'w',type:0,date:'2026-12-30',payMonth:'2026-12',payment:500,note:'',bank:'Historic bank'}];
 context.bdWorkerTransferOpen('w','2026-12');
 $('bdWTAmount').value='500';file('bdWT','first-proof');approve=false;await context.bdWTSave(false);
 assert.equal(db.attendance.length,1);assert.equal(db.attendance[0].transferFile,undefined);
 approve=true;await context.bdWTSave(false);
 assert.equal(db.attendance.length,1);assert.equal(db.attendance[0].id,'prior');assert.equal(db.attendance[0].payment,500);
 assert.equal(db.attendance[0].bank,'Historic bank');assert.ok(db.attendance[0].transferFile);assert.equal(context.workerTotals(w,'2026-12').paid,500);
 const attached=stores.get('test');$('bdWTAmount').value='500';file('bdWT','first-proof');
 await context.bdWTSave(false);assert.equal(stores.get('test'),attached);assert.equal(db.attendance.length,1);
 $('bdWTAmount').value='500';file('bdWT','different-second-proof');await context.bdWTSave(false);
 assert.equal(stores.get('test'),attached);assert.match($('bdWTStatus').textContent,/پہلے درج/);
 // Repeat on the WhatsApp button against a different historic record with no image.
 db.attendance.push({id:'prior2',kind:'payment',workerId:'w',type:0,date:'2026-12-30',payMonth:'2026-12',payment:150});
 $('bdWTAmount').value='150';file('bdWT','second-proof');const shares=calls.length;
 await Promise.all([context.bdWTSave(true),context.bdWTSave(false)]);
 assert.equal(db.attendance.length,2);assert.equal(db.attendance[1].id,'prior2');assert.ok(db.attendance[1].transferFile);
 assert.equal(context.workerTotals(w,'2026-12').paid,650);assert.equal(calls.length,shares+1);
 const both=stores.get('test');file('bdWT',null);await context.bdWTSave(true);assert.equal(stores.get('test'),both);
 // A different note explicitly identifies a separate real payment, never a silent duplicate.
 $('bdWTAmount').value='150';$('bdWTNote').value='second real payment';approve=false;await context.bdWTSave(false);assert.equal(db.attendance.length,2);
 approve=true;await context.bdWTSave(false);assert.equal(db.attendance.length,3);assert.equal(context.workerTotals(w,'2026-12').paid,800);
 console.log('PASS: both buttons, existing payment with missing receipt, explicit attachment consent, double-click, no duplicate, original ID and bank preserved, and distinct payment confirmation.');
 // The actual URL builder uses same-tab navigation on worker receipt without changing existing callers.
 const navigate=[];context.window.location={assign:url=>navigate.push(url)};
 vm.runInContext(extract('openWhatsApp'),context);
 assert.equal(context.openWhatsApp('0500000000','رسید',true),true);assert.match(navigate[0],/^https:\/\/wa\.me\/966500000000\?text=/);
 assert.equal(context.openWhatsApp('','رسید',true),false);assert.equal(navigate.length,1);
 console.log('PASS: save + WhatsApp, expired activation same-tab, share retry, previous row share, simultaneous double click, same-amount reuse, mismatched attachment, navigation failure, attachment-only share, failed storage, plain save then share and URL validation.');

})().catch(e=>{console.error(e);process.exit(1)});
