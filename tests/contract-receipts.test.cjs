const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const lines=fs.readFileSync('index.html','utf8').split('\n');
function extract(name){let i=lines.findIndex(l=>l.startsWith('function '+name+'(')||l.startsWith('async function '+name+'('));assert.ok(i>=0,name);if(lines[i].endsWith('}'))return lines[i];return lines.slice(i,lines.findIndex((l,n)=>n>i&&l==='}')+1).join('\n');}
const names=['bdFinalMoney','bdFinalRound','bdOwnerReceiptSummary','bdOwnerCollectedTotal','bdCostDistinct','bdWorkRows','bdWorkReceiptAmounts','bdContractReceiptRows','bdContractAmount','bdContractBuckets','bdFinalAmounts','bdOTDateValid','bdOTCommit','bdWorkReceiptId','bdOwnerTransferSave','bdLedgerCents','bdLedgerOwnerChange'];
const p={id:'p',quote:2300,received:500,receiptLog:[{id:'prior',date:'2026-12-20',amount:300},{id:'paint-old',date:'2026-12-30',amount:200,bdWorkId:'paint'}]},extras=[{id:'paint',project:'p',workV1:true,amount:2500}],db={projects:[p],business:{projectToolsV1:{extras}}};
const els=new Map(),$=k=>{if(!els.has(k))els.set(k,{dataset:{},value:'',files:[],disabled:false});return els.get(k);};
let stored=JSON.stringify(db),fail=false,alerts=[],i=0;
const ctx=vm.createContext({db,$,window:{},console,bdOTBusy:false,bdOTExisting:null,STORE:'s',localStorage:{setItem(k,v){if(fail)throw Error('quota');stored=v;}},bdPTData:()=>({extras}),bdOwnerTransferCurrent:()=>p,bdOwnerTransferReset(){},bdOTReadFile:async()=>({name:'receipt.jpg',data:'data:image/jpeg;base64,YQ=='}),bdWTDuplicate:()=>false,renderManager(){},confirm:()=>false,alert:v=>alerts.push(v),id:()=>String(++i),todaySaudi:()=> '2027-01-02'});
vm.runInContext(names.map(extract).join('\n'),ctx);
function form(scope,amount,date='2027-01-02'){ $('bdOwnerTransferDialog').dataset.contractScope=scope;$('bdOTWork').value=scope==='original'?'work:paint':'original';$('bdOTAmount').value=String(amount);$('bdOTDate').value=date;$('bdOTMethod').value='cash';}
const a=()=>ctx.bdWorkReceiptAmounts(p,extras),total=()=>ctx.bdFinalAmounts(p,extras);
(async()=>{
assert.equal(a().unallocated,300);assert.equal(a().original,0);assert.equal(a().byWork.get('paint'),200);
form('original',100,'2027-01-01');await ctx.bdOwnerTransferSave(false);assert.equal(p.receiptLog.at(-1).bdOriginalContract,true);assert.equal(p.receiptLog.at(-1).date,'2027-01-01');assert.equal(a().original,100);assert.equal(a().byWork.get('paint'),200);
form('work:paint',500);$('bdOTMethod').value='bank';$('bdOTFile').files=[{}];await ctx.bdOwnerTransferSave(false);assert.equal(p.receiptLog.at(-1).bdWorkId,'paint');assert.ok(p.receiptLog.at(-1).transferFile);assert.equal(a().byWork.get('paint'),700);assert.equal(a().original,100);assert.equal(total().balance,3700);const row=p.receiptLog.at(-1);
assert.equal(ctx.bdContractReceiptRows(p,extras,null).length,1);assert.equal(ctx.bdContractReceiptRows(p,extras,'paint').length,2);
ctx.bdLedgerOwnerChange(p,row,'edit',{amount:450,date:'2027-01-01'},()=>{});assert.equal(a().byWork.get('paint'),650);assert.equal(a().original,100);assert.ok(p.receiptLog.at(-1).transferFile);
ctx.bdLedgerOwnerChange(p,p.receiptLog.at(-1),'delete',{},()=>{});assert.equal(a().byWork.get('paint'),200);assert.equal(total().balance,4200);
$('bdOTFile').files=[];form('original',100,'2027-01-01');await ctx.bdOwnerTransferSave(false);assert.equal(p.receiptLog.length,3); // duplicate declined
const before=JSON.stringify(db);form('work:paint',20);fail=true;await ctx.bdOwnerTransferSave(false);assert.equal(JSON.stringify(db),before);assert.match(alerts.at(-1),/محفوظ نہیں ہوا/);
assert.deepEqual(p.receiptLog[0],{id:'prior',date:'2026-12-20',amount:300});assert.equal(a().unallocated,300);
console.log('PASS: scoped real form save, changed date, optional receipt, locked scope despite selector tampering, edit/delete, duplicate decline, rollback, untouched historical receipt.');
})().catch(e=>{console.error(e);process.exitCode=1;});
