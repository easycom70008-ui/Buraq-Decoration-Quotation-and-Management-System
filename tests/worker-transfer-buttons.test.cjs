const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const html=fs.readFileSync('index.html','utf8');
const section=html.slice(html.indexOf('<dialog id="bdWorkerTransferDialog"'),html.indexOf('<style id="bd-ledger-controls-style">'));
assert.match(section,/<button id="bdWTSave" type="button" onclick="bdWTSave\(false\)">/);
assert.match(section,/<button id="bdWTSend" type="button" onclick="bdWTSave\(true\)">/);
assert.match(section,/id="bdWTFile"[^>]*application\/pdf/);
const lines=html.split('\n');
function extract(name){const i=lines.findIndex(l=>l.startsWith('function '+name+'(')||l.startsWith('async function '+name+'('));assert.ok(i>=0,name);if(lines[i].endsWith('}'))return lines[i];const j=lines.findIndex((l,n)=>n>i&&l==='}');assert.ok(j>i,name);return lines.slice(i,j+1).join('\n');}
const shared=['bdOTNorm','bdOTDuplicate','bdOTDateValid','bdOTFileValid','bdOTReadFile','bdFinalRound','bdSimilarPayment','bdConfirmRepeated'].map(extract).join('\n');
const els=new Map(), alerts=[],shares=[],writes=[];
function $(id){if(!els.has(id)){let value='';const e={files:[],disabled:false,hidden:false,textContent:'',dataset:{},addEventListener(){},replaceChildren(){},add(){},showModal(){this.open=true;},close(){this.open=false;}};Object.defineProperty(e,'value',{get:()=>value,set:v=>{value=String(v);if(id==='bdWTFile'&&!value)e.files=[];}});els.set(id,e);}return els.get(id);}
const w={id:'w',name:'Worker',phone:'0501234567'},older={id:'attendance',workerId:'w',date:'2026-12-01',type:1,payment:0,projectId:'p'};
const p={id:'p',receiptLog:[{id:'owner',amount:5}]};
const db={workers:[w],projects:[p],attendance:[older]},originalProject=JSON.stringify(p),originalAttendance=JSON.stringify(older);
let fail=false,shareFail=false,refreshFail=false,cleanupFail=false,approve=false,imgName='';
const totals=()=>({days:1,earned:1000,paid:db.attendance.reduce((n,r)=>n+Number(r.payment||0),0),balance:1000-db.attendance.reduce((n,r)=>n+Number(r.payment||0),0)});
const context=vm.createContext({$,db,console:{warn(){}},STORE:'isolated',crypto:crypto.webcrypto,File,Blob,Uint8Array,Date,btoa,Option:function(){},Image:class{width=100;height=100;set src(v){queueMicrotask(()=>this.onload())}},URL:{createObjectURL:f=>(imgName=f.name,'blob:test'),revokeObjectURL(){}},document:{createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,'+Buffer.from(imgName).toString('base64')})},window:{location:{assign(url){if(shareFail)throw Error('blocked');shares.push(url);}},bdReceiptSaved(){if(cleanupFail)throw Error('cleanup');}},localStorage:{setItem(k,v){if(fail)throw Error('quota');writes.push(v);}},alert:x=>alerts.push(x),confirm:()=>approve,todaySaudi:()=> '2027-01-01',paymentMonth:r=>r.payMonth||r.date.slice(0,7),saudiStamp:()=>({time:'12:00'}),id:()=>crypto.randomUUID(),workerTotals:totals,money:String,wageMonthName:String,respectfulName:String,renderManager(){if(refreshFail)throw Error('render');}});
vm.runInContext('const bdOTMaxBytes=400*1024;\n'+shared+'\n'+section.match(/<script>([\s\S]*?)<\/script>/)[1]+'\nbdWTRows=function(){};',context);
const set=(amt,proof)=>{$('bdWTAmount').value=amt;$('bdWTFile').files=proof?[proof]:[];};
const pdf=new File(['%PDF-1.4\n%%EOF\n'],'bank.pdf',{type:'application/pdf'});
const image=new File(['image-one'],'bank.png',{type:'image/png'});
(async()=>{
 context.bdWorkerTransferOpen('w','2026-12');
 set(500,pdf);await Promise.all([context.bdWTSave(false),context.bdWTSave(true)]);assert.equal(db.attendance.length,2);assert.equal(totals().paid,500);assert.equal(writes.length,1);assert.equal(shares.length,0);assert.match(db.attendance[1].transferFile.data,/^data:application\/pdf;base64,/);assert.ok(db.attendance[1].transferFile.sha256);assert.equal($('bdWTAmount').value,'');
 await context.bdWTSave(true);assert.equal(writes.length,1);assert.equal(shares.length,1);assert.match(shares[0],/^https:\/\/wa\.me\/966501234567\?text=/);
 set(500,pdf);await context.bdWTSave(true);assert.equal(writes.length,1);assert.match(alerts.at(-1),/پہلے ہی درج/);
 set(500,null);await context.bdWTSave(false);assert.equal(writes.length,1);
 set(150,image);await Promise.all([context.bdWTSave(true),context.bdWTSave(false)]);assert.equal(totals().paid,650);assert.equal(writes.length,2);assert.equal(shares.length,2);assert.match(db.attendance[2].transferFile.data,/^data:image\/jpeg;base64,/);
 shareFail=true;cleanupFail=true;refreshFail=true;set(25,null);await context.bdWTSave(true);assert.equal(totals().paid,675);assert.match($('bdWTStatus').textContent,/ادائیگی محفوظ ہے/);assert.equal(writes.length,3);assert.equal($('bdWTAmount').value,'');
 shareFail=false;cleanupFail=false;refreshFail=false;await context.bdWTSave(true);assert.equal(writes.length,3);assert.equal(shares.length,3);
 fail=true;set(19,null);await context.bdWTSave(true);assert.equal(totals().paid,675);assert.equal(writes.length,3);assert.equal(shares.length,3);assert.match(alerts.at(-1),/محفوظ نہیں ہوا/);assert.equal($('bdWTSave').disabled,false);fail=false;
 set(19,new File(['not a pdf'],'bad.pdf',{type:'application/pdf'}));await context.bdWTSave(false);assert.equal(writes.length,3);assert.match(alerts.at(-1),/درست PDF/);
 set(19,new File(['%PDF-',new Uint8Array(400*1024)],'large.pdf',{type:'application/pdf'}));await context.bdWTSave(false);assert.equal(writes.length,3);assert.match(alerts.at(-1),/400 KB/);
 context.bdWTAttach(db.attendance[3]);set(25,new File(['new image'],'attached.png',{type:'image/png'}));await context.bdWTSave(false);assert.equal(totals().paid,675);assert.equal(db.attendance.length,4);assert.equal(writes.length,4);assert.ok(db.attendance[3].transferFile);
 assert.equal(JSON.stringify(p),originalProject);assert.equal(JSON.stringify(older),originalAttendance);assert.equal(JSON.parse(writes.at(-1)).attendance.reduce((n,r)=>n+r.payment,0),675);
 console.log('PASS: both button handlers, PDF/image/no attachment, concurrent double-tap, duplicate receipt, repeat confirmation, share-only retry, post-save failure, quota rollback, invalid/oversize PDF, old payment attachment, unchanged owner and attendance.');
})().catch(e=>{console.error(e);process.exitCode=1;});
