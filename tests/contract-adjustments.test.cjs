const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),lines=html.split('\n');
function extract(name){const i=lines.findIndex(l=>l.startsWith('function '+name+'('));assert.ok(i>=0,name);if(lines[i].endsWith('}'))return lines[i];const j=lines.findIndex((l,n)=>n>i&&l==='}');assert.ok(j>i,name);return lines.slice(i,j+1).join('\n');}
const names=['bdFinalMoney','bdFinalRound','bdOwnerReceiptSummary','bdOwnerCollectedTotal','bdContractBuckets','bdFinalAmounts','bdCostDistinct','bdContractAmount','bdContractAdjustmentValid','bdContractSave','bdContractAdjustUI','bdContractCard','bdContractPageRender','bdPTExtraRows','bdLegacyExtraUI','bdPTEditLegacyExtra','bdPTRemoveExtra','bdContractOpen','bdContractBack','bdProjectDateValid','bdWorkAccount','bdWorkRows','bdWorkReceiptAmounts','bdPTData','bdPTNum','bdWorkCosts','bdOriginalCostTag','bdIncludedCost','bdReportStockDetail','bdIsManualBill','bdPTKey','bdPTCommit'];
const p={id:'demo',quote:2000,received:2000,receiptLog:[{id:'r',amount:500,date:'2027-01-02',bdWorkId:'paint'}]},other={id:'else',quote:900,received:100};
const old={id:'legacy',project:p.id,amount:300,date:'2026-12-20',note:'جدار اور باب'},paint={id:'paint',project:p.id,amount:2500,workV1:true,workType:'رنگ',date:'2027-01-02'},next={id:'new',project:p.id,amount:1000,workV1:true},foreign={id:'foreign',project:other.id,amount:25};
let db={projects:[p,other],business:{entries:[{id:'e1',project:p.id,kind:'expense',amount:700,bdWorkId:'paint'}],projectToolsV1:{extras:[old,paint,foreign],labor:[],lots:[],moves:[],offers:[]}}};
let fail=false,stored=JSON.stringify(db),alerts=[],selected=p,rendered=0,status={};
function element(tag){
 const el={tag,children:[],append(...xs){this.children.push(...xs);},replaceChildren(...xs){this.children=xs;},isConnected:true,reportValidity(){return true;}};
 if(tag==='form'){
  const input=()=>({value:'',get valueAsNumber(){return this.value===''?NaN:Number(this.value);}});
  el.elements={plus:input(),minus:input()};const total={},button={disabled:false};
  el.querySelector=q=>q==='button'?button:total;el.total=total;
 }
 return el;
}
const elements=Object.fromEntries(['bdContractList','bdContractDetail','bdWorkOriginal','bdPTExtraRows','bdProjectTools','bdPTExtraStatus'].map(id=>[id,element('div')]));elements.bdContractDetail.querySelector=()=>status;
let prompts=[];
const ctx=vm.createContext({db,STORE:'test',localStorage:{setItem(key,value){assert.equal(key,'test');if(fail)throw Error('quota');stored=value;}},alert:s=>alerts.push(s),renderManager(){},bdPTRender(){rendered++},bdPTProject:()=>selected,$:id=>elements[id]||null,bdContractPage:null,bdPTEditingExtra:null,bdOrgMeta:()=>({workType:'جپسم'}),bdPTLine:(label,val)=>label+' '+val,bdWorkExpenseUI:(p,x)=>({work:x?.id??null}),bdContractReceiptUI:()=>({receipt:true}),confirm:()=>true,prompt:()=>prompts.shift()??null,todaySaudi:()=> '2027-01-02',bdPTBillCoverage:()=>new Map(),money:n=>Number(n).toFixed(2),document:{createElement:element},bdPTAction:(label,fn)=>({label,fn})});
vm.runInContext(names.map(extract).join('\n'),ctx);
const t=()=>db.business.projectToolsV1,works=()=>t().extras.filter(x=>x.project===p.id),acct=i=>ctx.bdWorkAccount(p,works()[i],t(),db.business.entries),tot=()=>ctx.bdFinalAmounts(p,t().extras),otherTotal=()=>ctx.bdFinalAmounts(other,t().extras);
assert.equal(tot().base,2300);assert.equal(tot().extra,2500);assert.equal(tot().contract,4800);assert.equal(acct(1).contract,2500);assert.equal(acct(0).contract,300);
// Exercise real list/detail rendering and button callbacks in an isolated mock DOM.
const draw=()=>ctx.bdContractPageRender(p,t(),db.business.entries,tot(),ctx.bdWorkReceiptAmounts(p,t().extras),300);
draw();const list=elements.bdContractList,detail=elements.bdContractDetail,original=elements.bdWorkOriginal,extra=elements.bdPTExtraRows;
const flatten=e=>[e.textContent,e.innerHTML,e.label,...(e.children||[]).map(flatten)].filter(Boolean).join(' ');
assert.equal(original.children.length,1);assert.equal(extra.children.length,1);
assert.match(flatten(original),/ٹھیکہ نمبر 1/);assert.match(flatten(original),/2300\.00/);
assert.match(flatten(extra),/ٹھیکہ نمبر 2/);assert.doesNotMatch(flatten(extra),/ٹھیکہ نمبر 3/);
assert.equal((flatten(extra).match(/2500\.00/g)||[]).length,1);
const untouched=JSON.stringify(db);
original.children[0].children[2].fn();draw();assert.equal(list.hidden,true);assert.equal(detail.hidden,false);
assert.match(flatten(detail),/پرانے اضافی کام \(اصل ٹھیکے میں شامل\)/);assert.match(flatten(detail),/جدار اور باب/);
assert.match(flatten(detail),/پہلے سے محفوظ اضافی کام/);
detail.children[0].fn();draw();extra.children[0].children[2].fn();draw();
assert.match(flatten(detail),/رنگ — ٹھیکہ نمبر 2/);assert.doesNotMatch(flatten(detail),/پہلے سے محفوظ اضافی کام/);
assert.ok(detail.children.some(c=>c.work==='paint'));assert.equal(JSON.stringify(db),untouched);
ctx.bdContractBack();draw();
const edit=(x,plus,minus,expected)=>{const form=ctx.bdContractAdjustUI(p,x);assert.match(form.innerHTML,/\+ اضافی کام/);assert.match(form.innerHTML,/− کم کام/);form.elements.plus.value=String(plus);form.elements.minus.value=String(minus);form.oninput();assert.match(form.total.textContent,new RegExp(expected));form.onsubmit({preventDefault(){}});};
edit(paint,300,200,'2600');assert.equal(acct(1).contract,2600);assert.equal(acct(1).balance,2100);assert.equal(acct(1).profit,1900);assert.equal(tot().contract,4900);assert.equal(tot().balance,2900);assert.equal(acct(0).contract,300);
edit(works()[1],300,200,'2600');assert.equal(tot().contract,4900);
edit(null,100,50,'2350');assert.equal(tot().base,2350);assert.equal(tot().contract,4950);
assert.equal(ctx.bdContractSave(p.id,'legacy',20,30),false);assert.equal(acct(0).contract,300);assert.equal(tot().contract,4950);assert.equal(tot().balance,2950);assert.equal(otherTotal().contract,925);
assert.deepEqual(JSON.parse(JSON.stringify(works()[0])),old);assert.equal(p.quote,2000);assert.equal(works()[1].amount,2500);assert.equal(p.received,2000);assert.equal(p.receiptLog[0].amount,500);assert.equal(db.business.entries[0].amount,700);
assert.equal(ctx.bdContractSave(p.id,'paint',0,2600),false);assert.equal(ctx.bdContractSave(p.id,'paint',-1,0),false);assert.equal(ctx.bdContractSave(p.id,'paint',0,0.001),false);
assert.equal(ctx.bdContractSave(p.id,'foreign',50,0),false);selected=other;assert.equal(ctx.bdContractSave(p.id,null,0,0),false);selected=p;
assert.equal(ctx.bdContractSave(p.id,null,0,2400),false);
const before=JSON.stringify(db);fail=true;assert.equal(ctx.bdContractSave(p.id,'paint',10,0),false);assert.equal(ctx.bdContractSave(p.id,null,0,0),false);assert.equal(JSON.stringify(db),before);assert.equal(stored,before);fail=false;
const reloaded=JSON.parse(stored);assert.equal(ctx.bdFinalAmounts(reloaded.projects[0],reloaded.business.projectToolsV1.extras).balance,2950);
assert.equal(ctx.bdPTCommit({...t(),extras:[...t().extras,next]}),true);edit(next,50,25,'1025');assert.equal(acct(2).contract,1025);assert.equal(tot().contract,5975);assert.equal(tot().balance,3975);
const card=ctx.bdContractCard('ٹھیکہ',100,()=>{rendered++});assert.equal(card.children[2].label,'ٹھیکے کا الگ صفحہ کھولیں');card.children[2].fn();assert.ok(rendered>0);
assert.match(html,/id="bdContractList"/);assert.match(html,/id="bdContractDetail" hidden/);assert.match(html,/bdContractPageRender\(p,t,entries,v,allocation,remainingCost\)/);
const savedLegacy=JSON.stringify(works()[0]);prompts=['درست تفصیل','320','2026-12-20'];ctx.bdPTEditLegacyExtra(p.id,'legacy');assert.equal(works()[0].id,'legacy');assert.equal(works()[0].amount,320);assert.equal(works()[0].workV1,undefined);assert.equal(tot().base,2370);assert.equal(tot().extra,3625);
prompts=['x','350','2026-12-20'];fail=true;const failedLegacy=JSON.stringify(db);ctx.bdPTEditLegacyExtra(p.id,'legacy');assert.equal(JSON.stringify(db),failedLegacy);fail=false;
// A reduction may use the saved addition, but the addition cannot then be removed if this would make the account invalid.
assert.equal(ctx.bdContractSave(p.id,null,0,2250),true);assert.equal(tot().base,70);const beforeRemove=JSON.stringify(db);ctx.bdPTRemoveExtra('legacy');assert.equal(JSON.stringify(db),beforeRemove);
prompts=['x','100','2026-12-20'];ctx.bdPTEditLegacyExtra(p.id,'legacy');assert.equal(JSON.stringify(db),beforeRemove);
console.log('PASS: distinct numbered contract cards, real list/detail button handlers; legacy record stays inside original contract; isolated adjustments, expenses/receipts, total, repeat save, invalid amounts, quota rollback, reload, safe legacy correction and deletion guard.');
