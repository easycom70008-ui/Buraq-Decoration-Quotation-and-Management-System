const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const html=fs.readFileSync('index.html','utf8'),lines=html.split('\n');
const section=html.slice(html.indexOf('<dialog id="bdWorkerTransferDialog"'),html.indexOf('<style id="bd-ledger-controls-style">'));
function extract(name){const i=lines.findIndex(l=>l.startsWith('function '+name+'(')||l.startsWith('async function '+name+'('));assert.ok(i>=0,name);if(lines[i].endsWith('}'))return lines[i];const j=lines.findIndex((l,n)=>n>i&&l==='}');assert.ok(j>i,name);return lines.slice(i,j+1).join('\n');}
const shared=['money','paymentMonth','bdAttendanceMonth','bdAttendanceDays','bdAttendanceRate','bdAttendanceAudit','bdCostDistinct','workerTotals','bdOTNorm','bdOTDuplicate','bdOTDateValid','bdOTFileValid','bdOTReadFile','bdFinalRound','bdSimilarPayment','bdConfirmRepeated','bdLedgerWorkerMonth','bdLedgerWorkerPaid','bdLedgerCheckWorkerTotals'].map(extract).join('\n');
const worker={id:'w',name:'Test Worker',phone:'0500000000',wage:130};
const old={id:'old390',workerId:'w',date:'2027-01-01',payMonth:'2026-12',kind:'payment',payment:390,type:0,transferRef:'legacy-ref',note:'old'};
const rows=[...Array.from({length:4},(_,i)=>({id:'dec'+i,workerId:'w',date:'2026-12-0'+(i+1),type:1,payment:0,kind:'attendance',wage:130})),{id:'jan',workerId:'w',date:'2027-01-01',type:1,payment:0,kind:'attendance',wage:130}];
const fixture={workers:[worker],projects:[{id:'p',receiptLog:[{id:'owner',amount:390,date:'2027-01-01',transferRef:'legacy-ref'}]}],attendance:[...rows,old]};
const expected='ادا شدہ: 390.00 ریال | بقایا: 130.00 ریال';
function harness(){
 const db=structuredClone(fixture),els=new Map(),writes=[],shares=[],alerts=[];let fail=false,wrapper=false,bytes=null,shareFail=false;
 const el=()=>({value:'',textContent:'',disabled:false,hidden:false,children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},add(x){this.children.push(x)},showModal(){this.open=true},close(){this.open=false},addEventListener(){},classList:{add(){}}});
 function $(id){if(!els.has(id)){let value='';const e=el();Object.defineProperty(e,'value',{get:()=>value,set:v=>{value=String(v);if(id==='bdWTFile'&&!value)bytes=null}});if(id==='bdWTFile')Object.defineProperty(e,'files',{get:()=>bytes?[wrapper?new File([bytes],bytes.name,{type:bytes.type,lastModified:bytes.lastModified}):bytes]:[],set:fs=>{bytes=fs[0]||null}});els.set(id,e)}return els.get(id)}
 const context=vm.createContext({db,$,console:{warn(){}},STORE:'isolated',crypto:crypto.webcrypto,File,Blob,Uint8Array,Date,btoa,setTimeout,clearTimeout,Option:function(text,value){this.text=text;this.value=value},Image:class{width=100;height=100;set src(v){queueMicrotask(()=>this.onload())}},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},document:{createElement:()=>({...el(),getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,'+Buffer.from('sample-image').toString('base64')})},window:{location:{assign(url){if(shareFail)throw Error('blocked');shares.push(url)}},bdReceiptSaved(){}},localStorage:{setItem(k,v){if(fail)throw Error('quota');writes.push(v)}},alert:x=>alerts.push(x),confirm:()=>false,todaySaudi:()=> '2027-01-01',saudiStamp:()=>({time:'12:00'}),id:()=>crypto.randomUUID(),wageMonthName:String,respectfulName:String,renderManager(){},bdLedgerRowHeading:()=>el(),bdLedgerRowActions(){},bdLedgerButton(){},bdOTView(){}});
 vm.runInContext('const bdOTMaxBytes=400*1024;\n'+shared+'\n'+section.match(/<script>([\s\S]*?)<\/script>/)[1],context);
 // Browser inline handlers inside forms resolve named controls before globals.
 // Demonstrate the original collision, then exercise handlers installed by the actual script.
 const form=$('bdWTForm');form.bdWTSave=$('bdWTSave');
 context.form=form;
 assert.throws(()=>vm.runInContext('with(form){bdWTSave(false)}',context),/not a function/);
 for(const id of ['bdWTSave','bdWTSend','bdWTCancel']){
  assert.doesNotMatch(section.match(new RegExp('<button id="'+id+'"[^>]*>'))[0],/onclick=/);
  assert.equal(typeof $(id).onclick,'function',id);
 }
 const click=id=>$(id).onclick();
 const open=()=>context.bdWorkerTransferOpen('w'),select=()=>context.bdWTAttach(db.attendance.find(r=>r.id===old.id));
 const stage=f=>{$('bdWTFile').files=[f]};
 return {db,$,context,writes,shares,alerts,click,open,select,stage,wrap:x=>wrapper=x,fail:x=>fail=x,shareFail:x=>shareFail=x};
}
function unchanged(h){
 assert.equal(h.db.attendance.length,fixture.attendance.length);
 const after=structuredClone(h.db);for(const r of after.attendance)delete r.transferFile;
 assert.deepEqual(after,fixture);
 assert.equal(h.context.workerTotals(h.db.workers[0],'2026-12').paid,390);
 assert.equal(h.context.workerTotals(h.db.workers[0],'2026-12').balance,130);
 assert.equal(h.$('bdWTBalance').textContent,expected);
 assert.equal(h.$('bdWTAmount').value,'390');
}
const pdf=new File(['%PDF-1.4\n%%EOF\n'],'bank.pdf',{type:'application/pdf'});
const image=new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+bfgAAAABJRU5ErkJggg==','base64')],'bank.png',{type:'image/png'});
(async()=>{
 // Recreate the screenshot's exact cross-month route from shared receipt selection.
 const h=harness();h.open();
 assert.equal(h.$('bdWTBalance').textContent,'ادا شدہ: 0.00 ریال | بقایا: 130.00 ریال');
 h.select();assert.equal(h.$('bdWTMonth').value,'2026-12');assert.equal(h.$('bdWTBalance').textContent,expected);assert.equal(h.$('bdWTAmountLabel').textContent,'پہلے ادا شدہ رقم (ریال)');
 h.wrap(true); h.stage(image); await Promise.all([h.click('bdWTSave'),h.click('bdWTSave')]);
 assert.equal(h.writes.length,1);assert.match(h.db.attendance.at(-1).transferFile.data,/^data:image\/jpeg/);unchanged(h);
 assert.equal(h.$('bdWTSave').disabled,false);assert.match(h.$('bdWTStatus').textContent,/رسید منسلک ہوگئی/);
 // Repeat old-save and WhatsApp after save: no write, no new payment.
 await h.click('bdWTSave');await h.click('bdWTSend');assert.equal(h.writes.length,1);assert.equal(h.shares.length,1);unchanged(h);
 // A PDF attached by save+WhatsApp: persist only once, no duplicate payment, correct receipt message.
 const p=harness();p.open();p.select();p.wrap(true);p.stage(pdf);await Promise.all([p.click('bdWTSend'),p.click('bdWTSave')]);unchanged(p);
 assert.equal(p.writes.length,1);assert.equal(p.shares.length,1);assert.match(p.db.attendance.at(-1).transferFile.data,/^data:application\/pdf/);
 const message=decodeURIComponent(p.shares[0].split('?text=')[1]);assert.match(message,/مجموعی ادائیگی: 390\.00/);assert.match(message,/بقایا رقم: 130\.00/);
 // New payment button clears the selected proof and retry target, returns to form top,
 // without writing or changing the old payment. A deliberate new payment needs an amount.
 h.$('bdWorkerTransferDialog').scrollTop=400;h.stage(pdf);
 h.click('bdWTCancel');
 assert.equal(h.$('bdWorkerTransferDialog').scrollTop,0);assert.equal(h.$('bdWTAmount').value,'');assert.equal(h.$('bdWTAmount').disabled,false);
 assert.equal(h.$('bdWTFile').files.length,0);assert.equal(h.$('bdWTCancel').hidden,true);assert.equal(h.$('bdWTBalance').textContent,expected);
 assert.equal(h.writes.length,1);assert.equal(h.db.attendance.length,fixture.attendance.length);
 await h.click('bdWTSend');assert.equal(h.writes.length,1);assert.equal(h.shares.length,1);
 // A form submission uses the same collision-free handler and cannot create a blank payment.
 let prevented=false;await h.$('bdWTForm').onsubmit({preventDefault(){prevented=true}});
 assert.equal(prevented,true);assert.equal(h.writes.length,1);assert.equal(h.context.workerTotals(h.db.workers[0],'2026-12').balance,130);
 // An old duplicate reference is unchanged; a receipt already attached to another record is still blocked.
 const d=harness();d.db.projects[0].receiptLog[0].transferFile={data:p.db.attendance.at(-1).transferFile.data,sha256:p.db.attendance.at(-1).transferFile.sha256};
 d.open();d.select();d.stage(pdf);await d.click('bdWTSave');assert.equal(d.writes.length,0);assert.match(d.alerts.at(-1),/پہلے ہی درج/);assert.equal(d.db.attendance.at(-1).transferFile,undefined);
 // Exact byte comparison: wrappers are accepted; a different same-size file is not.
 assert.equal(await h.context.bdWTSameFile(new File(['aaaa'],'same.png',{type:'image/png'}),new File(['bbbb'],'same.png',{type:'image/png'})),false);
 // Storage failure and read timeout restore the controls and leave every financial record intact.
 const f=harness();f.open();f.select();f.stage(pdf);f.fail(true);await f.click('bdWTSave');unchanged(f);assert.equal(f.writes.length,0);assert.equal(f.$('bdWTSave').disabled,false);assert.match(f.alerts.at(-1),/محفوظ نہیں ہوا/);
 f.fail(false);
 vm.runInContext('bdWTReadFile=()=>bdWTWaitForFile(new Promise(()=>{}),5)',f.context);await f.click('bdWTSave');unchanged(f);assert.equal(f.writes.length,0);assert.equal(f.$('bdWTFile').disabled,false);assert.match(f.alerts.at(-1),/زیادہ وقت/);
 // WhatsApp error occurs only after persistence and can be retried without payment.
 const q=harness();q.open();q.select();q.stage(pdf);q.shareFail(true);await q.click('bdWTSend');unchanged(q);assert.equal(q.writes.length,1);assert.equal(q.shares.length,0);assert.match(q.$('bdWTStatus').textContent,/ادائیگی محفوظ ہے/);
 q.shareFail(false);await q.click('bdWTSend');assert.equal(q.writes.length,1);assert.equal(q.shares.length,1);unchanged(q);
 // Run the real shared-receipt route, from the local inbox through worker selection and saving.
 const share=harness(),inbox='12345678-1234-1234-1234-123456789012',deleted=[];
 share.wrap(true);
 const headers={'Content-Type':'application/pdf','X-Receipt-Created':String(Date.now()),'X-Receipt-Name':'bank.pdf'};
 const response=new Response(pdf,{headers});
 const c=share.context;
 Object.assign(c,{URL,URLSearchParams,Response,location:new URL('https://test.invalid/index.html?sharedReceipt='+inbox),
  caches:{open:async()=>({keys:async()=>[],match:async()=>response.clone(),delete:async key=>{deleted.push(key);return true}})},
  history:{replaceState(){}},DataTransfer:class{constructor(){this.files=[];this.items={add:f=>this.files.push(f)}}},
  bdOTBusy:false});
 c.document.readyState='complete';c.document.getElementById=share.$;
 vm.runInContext(fs.readFileSync('receipt-share.js','utf8'),c);
 for(let i=0;i<20&&!share.$('bdSharedReceiptDialog').open;i++)await new Promise(r=>setImmediate(r));
 assert.equal(share.$('bdSharedReceiptDialog').open,true);
 share.$('bdSRKind').value='worker';share.$('bdSRKind').onchange();
 share.$('bdSRTarget').value='w';share.$('bdSRTarget').onchange();share.$('bdSRRecord').value='0';share.$('bdSRContinue').onclick();
 assert.equal(share.$('bdWTBalance').textContent,expected);
 assert.equal(share.$('bdWTFile').files[0].name,'bank.pdf');
 // A different receipt must not clear the inbox.
 await c.window.bdWorkerReceiptSaved(new File(['unrelated'],'bank.pdf',{type:'application/pdf'}));assert.equal(deleted.length,0);
 await share.click('bdWTSave');unchanged(share);assert.equal(share.writes.length,1);
 for(let i=0;i<20&&!deleted.length;i++)await new Promise(r=>setImmediate(r));
 assert.equal(deleted.length,1);assert.match(deleted[0],new RegExp(inbox+'$'));
 console.log('PASS: actual displayed month 390/130, actual script-bound three button handlers, form-name collision regression, safe new payment reset, retained saved row, image/PDF attachment, Android-style file wrappers, duplicate/byte guard, timeout and quota, WhatsApp retry, real share routing and local inbox cleanup, unchanged original financial data.');
})().catch(e=>{console.error(e);process.exitCode=1});
