const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const html=fs.readFileSync('index.html','utf8');
const start=html.indexOf('<dialog id="bdOwnerTransferDialog"'),end=html.indexOf('<dialog id="bdSharedReceiptDialog"');
const scripts=[...html.slice(start,end).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).join('\n');
const elements=new Map(),alerts=[],stores=new Map();
const $=id=>{if(!elements.has(id))elements.set(id,{value:'',files:[],dataset:{},style:{},hidden:false,disabled:false,open:false,textContent:'',addEventListener(){},replaceChildren(){},add(){},append(){},showModal(){this.open=true;},close(){this.open=false;}});return elements.get(id);};
const db={projects:[{id:'p',owner:'Owner',site:'Project',received:60,receiptLog:[{id:'old',date:'2026-12-01',amount:40,bank:'Old bank',transferRef:'OLD-REF'},{id:'pdf',date:'2026-12-02',amount:20,transferFile:{name:'old.pdf',data:'data:application/pdf;base64,JVBERi0='}}]}],workers:[{id:'w',name:'Worker'}],attendance:[{id:'old-w',workerId:'w',date:'2026-12-01',payMonth:'2026-12',payment:35,transferRef:'OLD-W',bank:'Old bank'}]};
let imageId='',failSave=false;
// Actual form and commit functions; fake DOM/canvas to isolate from real accounts and browser installation.
const context=vm.createContext({db,$,STORE:'test',window:{},console,crypto:crypto.webcrypto,File,Blob,btoa,atob,Uint8Array,Date,URL:{createObjectURL:f=>(imageId=f.name,'blob:mock'),revokeObjectURL(){}},Image:class{width=100;height=100;set src(_){queueMicrotask(()=>this.onload());}},document:{createElement:tag=>tag==='canvas'?{getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,'+Buffer.from(imageId).toString('base64')}:{style:{},append(){}}},Option:function(){},localStorage:{setItem:(k,v)=>{if(failSave)throw Error('quota');stores.set(k,v)}},alert:x=>alerts.push(x),confirm:()=>true,
 todaySaudi:()=> '2026-12-30',money:String,bdFinalRound:n=>Math.round(n*100)/100,id:()=>crypto.randomUUID(),bdOrgProject:id=>db.projects.find(p=>p.id===id),bdFinalAmounts:p=>({received:p.received,balance:1000-p.received}),paymentMonth:r=>r.payMonth,workerTotals:()=>({paid:0,balance:0}),saudiStamp:()=>({time:'12:00'}),bdSimilarPayment:()=>false,bdConfirmRepeated:()=>true,renderManager(){},openWhatsApp(){}});
vm.runInContext(scripts,context);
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
 console.log('PASS: both actual save handlers with/without receipt, no reference, legacy attachment/metadata/PDF, viewer, cross-ledger duplicate, rollback, serialized persistence (isolated DOM/canvas).');
})().catch(e=>{console.error(e);process.exit(1)});
