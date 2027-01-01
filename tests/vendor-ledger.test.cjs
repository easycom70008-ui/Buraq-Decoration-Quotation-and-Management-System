const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),lines=html.split('\n');
function extract(name){const i=lines.findIndex(l=>l.startsWith('function '+name+'(')||l.startsWith('async function '+name+'('));assert.ok(i>=0,name);if(lines[i].endsWith('}'))return lines[i];const j=lines.findIndex((l,n)=>n>i&&l==='}');assert.ok(j>i,name);return lines.slice(i,j+1).join('\n');}
const entries=[],db={workers:[{id:'worker',name:'Worker'}],attendance:[{id:'attendance',kind:'attendance',workerId:'worker',date:'2026-12-25',type:1,payment:0}],projects:[],business:{entries,quotes:[]}};
const els=new Map(),$=id=>{if(!els.has(id))els.set(id,{value:'',files:[],innerHTML:'',insertAdjacentHTML(_,x){this.innerHTML+=x;},focus(){}});return els.get(id);};
let approval=true,fail=false,writes=0,id=0,promptName='Ashfaq',last='';
const ctx=vm.createContext({db,$,document:{querySelector(){return {disabled:false};}},alert:x=>{last=x;},confirm:()=>approval,prompt:()=>promptName,bdConfirmRepeated:()=>approval,id:()=>String(++id),persist(){if(fail)throw Error('quota');writes++;},bizRender(){},workerPhotoData:async()=>'',todaySaudi:()=> '2027-01-01',bdVehicleSum:rows=>rows.reduce((a,x)=>a+x.total,0),bdVehicleProjectMatch:()=>false,bdOwnerDatedReceipts:()=>[],bdOwnerCollectedTotal:()=>0});
const names=['bizData','money','bdIncludedCost','bdCostDistinct','bdCostBusinessRows','bdReportStockDetail','bdReportBusinessRows','bdReportPeriodTotals','bdCostVehicleRows','bdPTRound','bdPTNum','bdPTKey','bdPTConfirmedFilaCoverage','bdPTBillCoverage','bdManualBillRestorePlan','bdConfirmedManualBillRepair','bdIsManualBill','bdVendorKey','bdVendorName','bdIsVendorEntry','bdVendorIdentity','bdVendorOriginalId','bdVendorOriginalProject','bdVendorHistoricalBill','bdVendorConfirmedCashBill','bdVendorPurchaseMode','bdVendorLedger','bdVendorBalance','bdVendorPaymentAllowed','bdVendorClassify','bdVendorConfirmedStockView','bdVendorReportView','bdVendorRender','bizEsc','bizSave'];
vm.runInContext(names.map(extract).join('\n')+'\nlet bdBizSaving=false;',ctx);
const vendor=()=>ctx.bdVendorLedger(ctx.bdReportBusinessRows(db.business.entries));
const as=(name='Ashfaq')=>vendor().map.get(ctx.bdVendorKey(name));
const tx=(id,kind,amount,extra={})=>({id,kind,amount,date:'2026-12-25',project:'',name:'Ashfaq',...extra});
(async()=>{
 const cash=tx('cash','purchase',500,{billPayment:'cash'}), credit=tx('credit','purchase',2000,{billPayment:'credit'}), payment=tx('paid','supplier',800);
 db.business.entries.push(cash,credit,payment,{...credit},tx('food','expense',57,{name:'Food'}),tx('stock','purchase',500,{note:'سامان اسٹاک',billPayment:'credit'}),tx('unclassified','purchase',100,{name:'دکاندار کا بل',manualBill:true,photo:'data:image/jpeg;base64,TEST'}),tx('excluded','purchase',500,{billPayment:'credit',bdExcludedCost:true}),tx('prepaid','supplier',100,{name:'Other'}));
 assert.equal(as().cash,50000);assert.equal(as().credit,200000);assert.equal(as().paid,80000);assert.equal(ctx.bdVendorBalance('  ASHFAQ '),1200);
 assert.equal(vendor().pending.length,1);
 const r=ctx.bdReportPeriodTotals(db,[],'','2026-12','month');assert.equal(r.material,2600);assert.equal(r.other,57);assert.equal(r.cost,2657);assert.equal(r.supplier,900);
 const view=$('view');ctx.bdVendorRender(view,db.business.entries,'9999');assert.match(view.innerHTML,/1,200/);assert.match(view.innerHTML,/پیشگی/);assert.match(view.innerHTML,/غیر واضح/);
 const original=JSON.stringify(db.attendance),before=JSON.stringify(db.business.entries),oldWrites=writes;
 approval=false;ctx.bdVendorClassify('unclassified','cash');assert.equal(JSON.stringify(db.business.entries),before);assert.equal(writes,oldWrites);
 approval=true;fail=true;ctx.bdVendorClassify('unclassified','cash');assert.equal(JSON.stringify(db.business.entries),before);
 fail=false;ctx.bdVendorClassify('unclassified','cash');const classified=db.business.entries.find(x=>x.id==='unclassified');assert.equal(classified.amount,100);assert.equal(classified.photo,'data:image/jpeg;base64,TEST');assert.equal(classified.billPayment,'cash');assert.equal(ctx.bdVendorBalance('Ashfaq'),1200);assert.equal(as().cash,50000);assert.equal(vendor().unnamedCash,10000);assert.equal(classified.name,'دکاندار کا بل');
 assert.equal(JSON.stringify(db.attendance),original);
 function form(kind,amount,mode='',name='Ashfaq'){for(const [k,v] of Object.entries({bizKind:kind,bizAmount:String(amount),bizName:name,bizNote:'',bizDate:'2027-01-01',bizProject:'',bizPayment:mode,bizItem:'Board',bizQty:'1',bizRate:String(amount)}))$(k).value=v;}
 form('purchase',200,'');const n=db.business.entries.length;await ctx.bizSave();assert.equal(db.business.entries.length,n);
 form('purchase',200,'cash');await Promise.all([ctx.bizSave(),ctx.bizSave()]);assert.equal(db.business.entries.length,n+1);assert.equal(as().cash,70000);assert.equal(vendor().unnamedCash,10000);assert.equal(ctx.bdVendorBalance('Ashfaq'),1200);
 form('purchase',300,'credit');await ctx.bizSave();assert.equal(ctx.bdVendorBalance('Ashfaq'),1500);
 form('supplier',300);await ctx.bizSave();assert.equal(ctx.bdVendorBalance('Ashfaq'),1200);
 form('supplier',300);approval=false;await ctx.bizSave();assert.equal(ctx.bdVendorBalance('Ashfaq'),1200);approval=true;
 form('supplier',1300);approval=false;await ctx.bizSave();assert.equal(ctx.bdVendorBalance('Ashfaq'),1200);approval=true;
 form('supplier',100);fail=true;await ctx.bizSave();fail=false;assert.equal(ctx.bdVendorBalance('Ashfaq'),1200);
 form('purchase',17,'cash','');await ctx.bizSave();assert.ok(db.business.entries.some(x=>x.amount===17&&x.billPayment==='cash'&&x.name===''));assert.equal(vendor().unnamedCash,11700);
 form('purchase',19,'credit','');await ctx.bizSave();assert.ok(!db.business.entries.some(x=>x.amount===19));
 assert.equal(JSON.stringify(db.attendance),original);
 assert.match(html,/id="bizPayment"/);assert.match(html,/bdVendorReportPay\(this.dataset.vendor\)/);assert.match(html,/دکاندار کو ادائیگی/);
 // Reproduce the exact historical Fila bill and its four already covered stock details.
 db.projects=[{id:'fila',site:'فیلا'}];db.business.projectToolsV1={lots:[],billCoverage:[]};
 const historical=tx('fila-bill','purchase',905,{project:'fila',name:'دکاندار کا بل',manualBill:true,photo:'original receipt',note:'دستی بل'});
 const detail=(id,item,qty,rate,amount)=>tx(id,'purchase',amount,{project:'fila',item,qty,rate,note:'سامان اسٹاک',billPayment:'cash'});
 const details=[detail('runner','رنر',70,4.98,348.60),detail('stud','اسٹڈ',25,6.25,156.25),detail('board','رطوبہ',24,15.76,378.24),detail('screw','مسمار',1000,0.022,22)];
 const other=tx('cash-1995','purchase',1995,{name:'',billPayment:'cash'});
 db.business.entries=[historical,other,...details,{...historical}];
 const snap=JSON.stringify(db),writesBefore=writes;
 assert.equal(vendor().unnamedCash,290000);assert.equal(vendor().map.size,0);
 assert.equal(ctx.bdReportPeriodTotals(db,[],'','2026-12','month').material,2900);
 ctx.bdVendorRender(view,db.business.entries,'9999');assert.match(view.innerHTML,/2,900/);assert.match(view.innerHTML,/905 · نقد/);assert.equal(JSON.stringify(db),snap);assert.equal(writes,writesBefore);
 // Respect the report's date cutoff, explicit credit and excluded records.
 ctx.bdVendorRender(view,db.business.entries,'2026-12-24');assert.doesNotMatch(view.innerHTML,/2,900/);
 db.business.entries=[{...historical,billPayment:'credit'},other,...details];assert.equal(vendor().unnamedCash,199500);assert.equal(vendor().unnamedCredit,90500);
 db.business.entries=[{...historical,bdExcludedCost:true},other,...details];assert.equal(vendor().unnamedCash,199500);
 const excludedSnapshot=JSON.stringify(db);ctx.bdVendorRender(view,db.business.entries,'9999');assert.match(view.innerHTML,/2,900/);assert.equal(JSON.stringify(db),excludedSnapshot);
 db.business.entries=[{...historical,bdExcludedCost:true,bdManualBillExclusionConfirmed:true},other,...details];ctx.bdVendorRender(view,db.business.entries,'9999');assert.doesNotMatch(view.innerHTML,/2,900/);
 // No automatic classification on unrelated or ambiguous 905 SAR bills; stock detail availability is not payment evidence.
 db.business.entries=[{...historical,project:'other'},other,...details];assert.equal(vendor().unnamedCash,199500);
 db.business.entries=[historical,other,...details.slice(0,3)];assert.equal(vendor().unnamedCash,290000);
 db.business.entries=[historical,other];ctx.bdVendorRender(view,db.business.entries,'9999');assert.match(view.innerHTML,/نقد<strong[^>]*>2,900<\/strong>/);assert.doesNotMatch(view.innerHTML,/⚠/);
 db.business.entries=[{...historical,bdExcludedCost:true},other];const incompleteSnap=JSON.stringify(db);ctx.bdVendorRender(view,db.business.entries,'9999');assert.match(view.innerHTML,/2,900/);assert.equal(JSON.stringify(db),incompleteSnap);
 db.business.entries=[{...historical,bdExcludedCost:true,bdManualBillExclusionConfirmed:true},other];ctx.bdVendorRender(view,db.business.entries,'9999');assert.doesNotMatch(view.innerHTML,/2,900/);assert.match(view.innerHTML,/اصل بل دیکھیں/);
 db.business.entries=[{...historical,billPayment:'credit'},other];ctx.bdVendorRender(view,db.business.entries,'9999');assert.doesNotMatch(view.innerHTML,/2,900/);
 db.business.entries=[other];ctx.bdVendorRender(view,db.business.entries,'9999');assert.doesNotMatch(view.innerHTML,/2,900/);
 db.business.entries=[historical,other,tx('same-financial-amount','purchase',905,{project:'fila',billPayment:'cash'})];ctx.bdVendorRender(view,db.business.entries,'9999');assert.match(view.innerHTML,/نقد<strong[^>]*>2,900<\/strong>/);assert.equal(vendor().unnamedCash,199500);
 db.business.entries=[historical,other,...details, {...historical,id:'unrelated-second-905'}];assert.equal(vendor().unnamedCash,199500);
 // Exercise the verified-ID path with synthetic IDs (no actual backup IDs in tests).
 const savedMatch=ctx.bdVendorOriginalId,projectMatch=ctx.bdVendorOriginalProject;
 ctx.bdVendorOriginalId=v=>v==='verified-bill';ctx.bdVendorOriginalProject=v=>v==='verified-project';
 const verified={...historical,id:'verified-bill',project:'verified-project'};
 db.projects=[{id:'verified-project',site:'Renamed project'},{id:'duplicate-name',site:'Renamed project'}];
 db.business.entries=[{...verified,bdExcludedCost:true},other,{...verified,bdExcludedCost:true}];
 const verifiedSnap=JSON.stringify(db),verifiedWrites=writes;
 ctx.bdVendorRender(view,db.business.entries,'9999');assert.match(view.innerHTML,/نقد<strong[^>]*>2,900<\/strong>/);
 assert.equal(JSON.stringify(db),verifiedSnap);assert.equal(writes,verifiedWrites);
 db.business.entries=[{...verified,billPayment:'cash',date:''},other];
 ctx.bdVendorRender(view,db.business.entries,'2026-12-31');assert.match(view.innerHTML,/نقد<strong[^>]*>2,900<\/strong>/);
 ctx.bdVendorRender(view,db.business.entries,'2026-12-24');assert.doesNotMatch(view.innerHTML,/2,900/);
 db.business.entries=[{...verified,bdExcludedCost:true,bdManualBillExclusionConfirmed:true},other];
 ctx.bdVendorRender(view,db.business.entries,'9999');assert.doesNotMatch(view.innerHTML,/2,900/);assert.match(view.innerHTML,/اصل بل دیکھیں/);
 db.business.entries=[{...verified,bdExcludedCost:true},other,tx('other-cash','purchase',905,{project:'verified-project',name:'',billPayment:'cash'})];
 ctx.bdVendorRender(view,db.business.entries,'9999');assert.match(view.innerHTML,/نقد<strong[^>]*>2,900<\/strong>/);assert.doesNotMatch(view.innerHTML,/3,805/);assert.match(view.innerHTML,/تصدیق درکار/);
 db.business.entries=[other];ctx.bdVendorRender(view,db.business.entries,'9999');assert.match(view.innerHTML,/1,995/);assert.match(view.innerHTML,/موجودہ ریکارڈ میں نہیں ملا/);
 ctx.bdVendorOriginalId=savedMatch;ctx.bdVendorOriginalProject=projectMatch;
 db.projects=[{id:'fila',site:'فیلا'}];
 // Actual stock-only case: the four 26 Dec entries are all that is present.
 const dated=details.map(x=>({...x,date:'2026-12-26',name:'',billPayment:''}));
 const cashTotal=()=>{const v=ctx.bdVendorReportView(db.business.entries),l=ctx.bdVendorLedger(v.rows,v.confirmed);return l.unnamedCash+[...l.map.values()].reduce((a,x)=>a+x.cash,0);};
 db.business.entries=[other,...dated,{...dated[0]}];
 const stockSnapshot=JSON.stringify(db),stockWrites=writes;
 assert.equal(cashTotal(),290009);
 ctx.bdVendorRender(view,db.business.entries,'9999');assert.match(view.innerHTML,/نقد<strong[^>]*>2,900\.09<\/strong>/);
 assert.match(view.innerHTML,/905\.09 ریال نقد/);
 ctx.bdVendorRender(view,db.business.entries,'2026-12-25');assert.match(view.innerHTML,/نقد<strong[^>]*>1,995<\/strong>/);
 assert.equal(JSON.stringify(db),stockSnapshot);assert.equal(writes,stockWrites);
 // The same original rounded manual bill must not be counted in addition.
 db.business.entries=[other,...dated,{...historical,date:'2026-12-26'}];assert.equal(cashTotal(),290009);
 db.business.entries=[other,...dated,{...historical,date:'2026-12-26',amount:905.09,billPayment:'cash'}];assert.equal(cashTotal(),290009);
 db.business.entries=[other,...dated,{...historical,date:'2026-12-26',bdExcludedCost:true,bdManualBillExclusionConfirmed:true}];assert.equal(cashTotal(),199500);
 db.business.entries=[other,...dated,{...historical,date:'2026-12-26',billPayment:'credit'}];assert.equal(cashTotal(),199500);
 db.business.entries=[other,...dated.slice(0,3)];assert.equal(cashTotal(),199500);
 db.business.entries=[other,...dated,{...dated[0],id:'duplicate-different-id'}];assert.equal(cashTotal(),199500);
 db.business.entries=[other,...dated.map((x,i)=>i===0?{...x,billPayment:'credit'}:x)];assert.equal(cashTotal(),199500);
 db.business.entries=[other,...dated,tx('aggregate','purchase',905.09,{date:'2026-12-26',project:'fila',name:'',billPayment:'cash'})];assert.equal(cashTotal(),290009);
 db.business.entries=[other,...dated.map(x=>({...x,project:'unrelated'}))];assert.equal(cashTotal(),199500);
 db.business.entries=[other,...dated,{...historical,date:'2026-12-26'}];
 db.business.projectToolsV1.billCoverage=[{project:'fila',billId:historical.id,entryIds:dated.map(x=>x.id)}];assert.equal(cashTotal(),290009);
 db.business.projectToolsV1.billCoverage=[{project:'fila',billId:historical.id,entryIds:[]}];assert.equal(cashTotal(),290000);
 db.business.projectToolsV1.billCoverage=[];
 console.log('PASS: exact 1995 + 905.09 = 2900.09, stock-only and rounded/manual bill scenarios, date cutoff, no duplicate, explicit credit/exclusion preserved, no writes.');
 // Manual confirmation handles a legacy unclassified bill even without linked detail, and preserves its name/photo/ID.
 db.business.entries=[historical,other];const origWorker=JSON.stringify(db.attendance),nrows=db.business.entries.length;
 ctx.bdVendorClassify('fila-bill','cash');assert.equal(vendor().unnamedCash,290000);assert.equal(db.business.entries.length,nrows);assert.equal(db.business.entries[0].name,historical.name);assert.equal(db.business.entries[0].photo,historical.photo);assert.equal(JSON.stringify(db.attendance),origWorker);
 // Manual cash bill save does not require a shop name, but credit still does.
 vm.runInContext(extract('bdBillSave')+'\n'+extract('bdBillPaymentFields')+'\nlet bdBillEditId="",bdBillPhoto="";',ctx);
 Object.assign(ctx,{bdBillReset(){},bdBillRender(){},bdAccountRender(){},bdLiveRender(){}});
 $('businessPage').classList={contains:()=>false};$('bdBillProject').value='fila';$('bdBillDate').value='2027-01-01';$('bdBillTotal').value='123';$('bdBillVendor').value='';$('bdBillPayment').value='cash';ctx.bdBillPaymentFields();assert.equal($('bdBillVendor').required,false);
 ctx.bdBillSave();assert.ok(db.business.entries.some(x=>x.manualBill&&x.amount===123&&x.name===''&&x.billPayment==='cash'));
 $('bdBillTotal').value='124';$('bdBillPayment').value='credit';ctx.bdBillPaymentFields();assert.equal($('bdBillVendor').required,true);ctx.bdBillSave();assert.ok(!db.business.entries.some(x=>x.amount===124));assert.equal(JSON.stringify(db.attendance),origWorker);
 console.log('PASS: cash 500, credit 2000, paid 800, due 1200; no cost duplication, unknown historical bills preserved; stock/excluded costs and duplicates ignored; advance separate; classification, validation, rapid clicks, failed save, duplicate payment, worker attendance unchanged; verified historical 1995 + 905 = 2900 without extra records.');
})().catch(e=>{console.error(e);process.exitCode=1;});
