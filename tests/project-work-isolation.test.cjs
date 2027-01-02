const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),lines=html.split('\n');
function extract(name){const i=lines.findIndex(l=>l.startsWith('function '+name+'('));assert.ok(i>=0,name);if(lines[i].endsWith('}'))return lines[i];const j=lines.findIndex((l,n)=>n>i&&l==='}');assert.ok(j>i,name);return lines.slice(i,j+1).join('\n');}
const names=['bdFinalMoney','bdFinalRound','bdOwnerReceiptSummary','bdOwnerCollectedTotal','bdContractAmount','bdContractAdjustmentValid','bdContractBuckets','bdFinalAmounts','bdCostDistinct','bdIncludedCost','bdPTData','bdPTNum','bdPTRound','bdPTKey','bdProjectIsCompleted','bdWorkPending','bdWorkAllDone','bdMenuGroup','bdPTProjectResult','bdPTExpenseBreakdown','bdExpenseCustomItems','bdExpenseCustomName','bdPTMaterialSources','bdPTInventory','bdIsManualBill','bdReportStockDetail','bdPTTotals','bdPTAddExtra','bdWorkValidate','bdWorkCosts','bdOriginalCostTag','bdContractReceiptRows','bdWorkExpenseCandidates','bdWorkFind','bdWorkLinkExpense','bdWorkUnlinkExpense','bdWorkAddExpense','bdWorkRows','bdWorkReceiptAmounts','bdWorkAccount','bdOTCommit','bdLedgerOwnerChange','bdLedgerCents','bdOTDateValid','bdWorkReceiptId','bdWorkReceiptOptions'];
const date='2027-01-02',p={id:'demo',site:'امی احمد اسکان',owner:'امی احمد',quote:2000,received:1500,status:'مکمل',start:'2026-12-19',end:'2026-12-20',workers:[],infoV1:{workType:'جپسم'}};
const db={workers:[],attendance:[],projects:[p],business:{entries:[{id:'old',project:'demo',kind:'purchase',item:'جپسم',amount:800,date:'2026-12-19'},{id:'paint-existing',project:'demo',kind:'expense',note:'رنگ کے اوزار',amount:50,date}],quotes:[],projectToolsV1:{lots:[],moves:[],extras:[],labor:[],offers:[]}}};
const original=JSON.stringify(p),values={ExtraType:'رنگ',ExtraWorkStatus:'جاری',ExtraNote:'رنگ کا کام',ExtraAmount:'1000',ExtraDate:date,ExtraEnd:''},alerts=[];
let seq=0,accept=false,fail=false,ctx;
const els={bdPTExtraStatus:{}};
ctx=vm.createContext({db,bdPTEditingExtra:null,bdPTProject:()=>p,bdPTVal:k=>values[k],bdPTResetExtra:()=>{ctx.bdPTEditingExtra=null;},$:(k)=>els[k],todaySaudi:()=>date,id:()=>String(++seq),alert:m=>alerts.push(m),confirm:()=>accept,bdOrgProject:id=>db.projects.find(p=>p.id===id),bdPTCommit:(t,e)=>{if(fail)return false;db.business.projectToolsV1=t;if(e)db.business.entries=e;return true;},bdVehicleLegacySiteKey:x=>x,bdVehicleProjectMatch:()=>false,bdVehicleSum:()=>0,bdCostVehicleRows:x=>x,bdAttendanceAudit:()=>({included:[],conflicts:[]}),bdPTBillCoverage:()=>new Map(),money:n=>Number(n).toFixed(2)});
vm.runInContext(names.map(extract).join('\n'),ctx);
const t=()=>db.business.projectToolsV1,e=()=>db.business.entries,tot=()=>ctx.bdPTTotals(p,t(),e(),[],[],[],[],[p]);
assert.equal(tot().contract,2000);assert.equal(tot().cost,850);assert.equal(ctx.bdMenuGroup(p),'done');
ctx.bdPTAddExtra();assert.equal(t().extras.length,1);let x=t().extras[0];assert.equal(x.workType,'رنگ');assert.equal(tot().contract,3000);assert.equal(tot().balance,1500);assert.equal(ctx.bdMenuGroup(p),'active');assert.equal(JSON.stringify(p),original);
assert.equal(ctx.bdWorkValidate('رنگ','مکمل',date,'',date),false);
assert.equal(ctx.bdWorkValidate('رنگ','مکمل',date,'2026-12-20',date),false);
ctx.bdWorkLinkExpense(p.id,x.id,'entries','paint-existing');assert.equal(tot().cost,850);assert.equal(ctx.bdWorkCosts(p,x,t(),e()).total,50);ctx.bdWorkLinkExpense(p.id,x.id,'entries','paint-existing');assert.equal(tot().cost,850);
ctx.bdWorkAddExpense(p.id,x.id,'purchase','250',date,'پینٹ');ctx.bdWorkAddExpense(p.id,x.id,'labor','200',date,'رنگ کی الگ اجرت');ctx.bdWorkAddExpense(p.id,x.id,'expense','75',date,'برش');assert.equal(tot().cost,1375);
let w=ctx.bdWorkCosts(p,x,t(),e());assert.equal(w.total,575);assert.equal(w.material,250);assert.equal(w.labor,200);assert.equal(w.other,125);assert.equal(x.amount-w.total,425);assert.equal(tot().profit,1625);
ctx.bdWorkAddExpense(p.id,x.id,'purchase','250',date,'پینٹ');assert.equal(tot().cost,1375);
fail=true;ctx.bdWorkAddExpense(p.id,x.id,'expense','20',date,'ناکام');fail=false;assert.equal(tot().cost,1375);
accept=true;ctx.bdWorkUnlinkExpense(p.id,x.id,'entries','paint-existing');assert.equal(tot().cost,1375);assert.equal(ctx.bdWorkCosts(p,x,t(),e()).total,525);ctx.bdWorkLinkExpense(p.id,x.id,'entries','paint-existing');
ctx.bdPTEditingExtra={id:x.id,project:p.id};values.ExtraWorkStatus='مکمل';values.ExtraEnd=date;ctx.bdPTAddExtra();assert.equal(t().extras.length,1);assert.equal(ctx.bdMenuGroup(p),'done');assert.equal(tot().balance,1500);assert.equal(tot().cost,1375);assert.equal(JSON.stringify(p),original);
assert.ok(html.includes("btn('+ اضافی کام','extra')"));assert.ok(html.includes('onclick="bdWorkFromInfo()"'));
console.log('PASS: existing original project unchanged, approved extra counted once, existing cost linked without duplication, new material/labor/other, duplicate rejection, failed write, unlink, completion and balance.');

 // Independent screenshot regression. No live project or account is accessed.
 const old={id:'legacy-300',project:p.id,date:'2026-12-20',note:'جدار اور باب',amount:300};
 const paint={id:'paint-2500',project:p.id,date,workV1:true,workType:'رنگ',workStatus:'جاری',note:'جدار اور سقف',amount:2500};
 db.business.projectToolsV1={lots:[],moves:[],extras:[old,paint],labor:[],offers:[]};
 db.business.entries=[{id:'old-e',project:p.id,kind:'expense',date:old.date,amount:100,bdWorkId:old.id},{id:'paint-e',project:p.id,kind:'purchase',date,amount:700,bdWorkId:paint.id},{id:'base-e',project:p.id,kind:'expense',date:old.date,amount:200}];
 p.received=2000;p.receiptLog=[];
 const acct=x=>ctx.bdWorkAccount(p,x,t(),e()),save=()=>{};
 assert.equal(acct(paint).contract,2500);assert.equal(acct(old).contract,300);
 assert.equal(acct(paint).cost,700);assert.equal(acct(old).cost,100);assert.equal(acct(paint).profit,1800);assert.equal(acct(old).profit,200);
 assert.equal(tot().base,2300);assert.equal(tot().extra,2500);assert.equal(tot().contract,4800);assert.equal(tot().cost,1000);assert.equal(tot().balance,2800);
 assert.equal(ctx.bdWorkReceiptAmounts(p,t().extras).unallocated,2000);
 assert.equal(ctx.bdWorkReceiptId(p,'work:paint-2500'),paint.id);
 assert.throws(()=>ctx.bdWorkReceiptId(p,'work:missing'));
 ctx.bdOTCommit(p,{id:'r1',amount:300,date,bdWorkId:old.id},null,save);
 ctx.bdOTCommit(p,{id:'r2',amount:500,date,bdWorkId:paint.id},null,save);
 assert.equal(acct(old).balance,0);assert.equal(acct(paint).balance,2000);assert.equal(tot().balance,2000);assert.equal(p.received,2800);
 assert.equal(acct(paint).received,500);assert.equal(acct(old).received,300);assert.equal(ctx.bdWorkReceiptAmounts(p,t().extras).original,300);assert.equal(ctx.bdWorkReceiptAmounts(p,t().extras).unallocated,2000);assert.equal(ctx.bdContractReceiptRows(p,t().extras,null)[0].id,'r1');assert.equal(ctx.bdContractReceiptRows(p,t().extras,paint.id)[0].id,'r2');
 // Identical receipt copies count once; ambiguous tag copies remain unallocated.
 const receipt=p.receiptLog[1];p.receiptLog.push({...receipt});assert.equal(acct(paint).received,500);assert.equal(tot().balance,2000);
 p.receiptLog[2]={...receipt,bdWorkId:old.id};assert.equal(acct(paint).received,0);assert.equal(acct(old).received,300);assert.equal(tot().balance,2000);p.receiptLog.pop();
 // Edit without forfeiting allocation; tag a receipt without changing financial fields.
 ctx.bdLedgerOwnerChange(p,receipt,'edit',{amount:600,date},save);
 assert.equal(acct(paint).received,600);assert.equal(tot().balance,1900);
 ctx.bdOTCommit(p,{bdWorkId:old.id},p.receiptLog[1],save);
 assert.equal(acct(paint).received,0);assert.equal(acct(old).received,900);assert.equal(p.received,2900);assert.equal(tot().balance,1900);
 ctx.bdOTCommit(p,{bdWorkId:paint.id},p.receiptLog[1],save);assert.equal(acct(paint).received,600);
 const before=JSON.stringify(p);assert.throws(()=>ctx.bdOTCommit(p,{id:'failed',date,amount:20,bdWorkId:paint.id},null,()=>{throw Error('quota')}));assert.equal(JSON.stringify(p),before);
 ctx.bdLedgerOwnerChange(p,p.receiptLog[1],'delete',{},save);assert.equal(acct(paint).received,0);assert.equal(tot().balance,2500);
 assert.equal(tot().cost,1000);assert.equal(acct(old).contract,300);assert.equal(acct(paint).contract,2500);
 assert.ok(html.includes('پرانے اضافی کام (اصل ٹھیکے میں شامل)'));assert.ok(html.includes('مالک کا مجموعی حساب (تمام کام)'));assert.ok(html.includes('id="bdOTWork"'));
 console.log('PASS: 300 old and 2500 paint isolated; owner total once; receipt allocation, reassignment, duplicates, correction, deletion, rollback and expenses isolated.');

// Explicit original receipt/expense never leaks into the second contract.
ctx.bdOTCommit(p,{id:'base-new',date,amount:100,bdOriginalContract:true},null,save);assert.equal(ctx.bdWorkReceiptAmounts(p,t().extras).original,400);assert.equal(acct(paint).received,0);assert.equal(ctx.bdContractReceiptRows(p,t().extras,null).length,2);assert.equal(tot().balance,2400);
ctx.bdWorkLinkExpense(p.id,null,'entries','base-e');assert.equal(ctx.bdWorkCosts(p,null,t(),e()).total,300);assert.equal(acct(paint).cost,700);assert.equal(tot().cost,1000);
console.log('PASS: original receipt and expense tags, no guessed attribution, no double-count.');
