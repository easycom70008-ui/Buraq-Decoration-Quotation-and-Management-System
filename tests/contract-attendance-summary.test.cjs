const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8'),lines=html.split('\n');
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.attributes={};this._text='';this.value='';this.disabled=false;}
 set textContent(s){this._text=String(s);this.children=[];}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
 append(...children){this.children.push(...children);}
 add(child){this.append(child);}
 setAttribute(k,v){this.attributes[k]=v;}
 createTHead(){const e=new Node('thead');this.append(e);return e;}
 createTBody(){const e=new Node('tbody');this.append(e);return e;}
 createTFoot(){const e=new Node('tfoot');this.append(e);return e;}
 insertRow(){const e=new Node('tr');this.append(e);return e;}
}
class Option extends Node{constructor(text,value){super('option');this.textContent=text;this.value=value;}}
const all=(node,check)=>[...(check(node)?[node]:[]),...node.children.flatMap(c=>all(c,check))];
const rowCells=(table,section)=>all(table,n=>n.tag===section)[0].children.map(r=>r.children.map(c=>c.textContent));
const photo='data:image/png;base64,AAAA',workers=[{id:'w1',name:'واجد اللہ',wage:140,photo},{id:'w2',name:'منیب',wage:120,photo}];
const attendance=['2026-12-19','2026-12-20'].flatMap(date=>workers.map(w=>({id:w.id+date,workerId:w.id,date,projectId:'p',type:1,kind:'attendance',wage:w.wage,bdNewCostScopeV1:{project:'p',scope:'original'}})));
const p={id:'p',site:'امی احمد اسکان',quote:2300,status:'مکمل',start:'2026-12-19',end:'2026-12-20'},paint={id:'paint',project:'p',date:'2027-01-02',workV1:true,amount:2500};
const entries=[{id:'material',project:'p',kind:'purchase',amount:300,date:'2026-12-19',item:'جپسم بورڈ',bdOriginalContract:true}];
const t={lots:[],moves:[],labor:[],extras:[paint]},db={workers,attendance,projects:[p],business:{entries,projectToolsV1:t}};
const original=JSON.stringify(db),confirmations=[],alerts=[];let accept=false,commits=0;
const ctx=vm.createContext({db,document:{createElement:t=>new Node(t)},Option,bdPTData:()=>db.business.projectToolsV1,bdOrgProject:pid=>db.projects.find(p=>p.id===pid),getVehicleLogs:()=>[],getStockEntries:()=>[],bdPTBillCoverage:()=>new Map(),bdOwnerCollectedTotal:()=>0,bdPTCommit:(next,rows)=>{commits++;db.business.projectToolsV1=next;if(rows)db.business.entries=rows;return true;},confirm:s=>{confirmations.push(s);return accept;},alert:s=>alerts.push(s),money:n=>Number(n).toFixed(2)});
for(let i=0;i<lines.length;i++){
 if(!/^(?:async )?function [A-Za-z_$][\w$]*\(/.test(lines[i]))continue;
 for(let j=i;j<Math.min(lines.length,i+250);j++){
  let script;try{script=new vm.Script(lines.slice(i,j+1).join('\n'));}catch(e){continue;}
  try{script.runInContext(ctx);}catch(e){}break;
 }
}
// Use an isolated write stub instead of the app's actual storage functions.
ctx.bdPTData=()=>db.business.projectToolsV1;ctx.bdOrgProject=pid=>db.projects.find(p=>p.id===pid);
ctx.getVehicleLogs=()=>[];ctx.getStockEntries=()=>[];ctx.bdPTBillCoverage=()=>new Map();ctx.bdOwnerCollectedTotal=()=>0;
ctx.bdPTCommit=(next,rows)=>{commits++;db.business.projectToolsV1=next;if(rows)db.business.entries=rows;return true;};
ctx.money=n=>Number(n).toFixed(2);
const ledger=()=>ctx.bdContractCostSnapshot(p,db.business.projectToolsV1,db.business.entries);
let l=ledger();assert.equal(l.sum(l.assigned.filter(q=>q.category==='labor')),520);assert.equal(l.sum(l.assigned.filter(q=>q.category==='material')),300);assert.equal(l.remaining,0);
const box=ctx.bdContractCostUI(p,null,l),table=all(box,n=>n.className==='bd-contract-attendance-table')[0];
assert.deepEqual(rowCells(table,'thead'),[['تاریخ','واجد اللہ','منیب','مزدوری']]);
assert.deepEqual(rowCells(table,'tbody'),[['2026-12-19','✓','✓','260'],['2026-12-20','✓','✓','260']]);
assert.deepEqual(rowCells(table,'tfoot'),[['کل','280','240','520']]);
assert.equal(all(table,n=>n.tag==='img').length,2);assert.equal(all(table,n=>n.tag==='img')[0].src,photo);
assert.doesNotMatch(box.textContent,/پرانے بیک اپ سے تصدیق شدہ|تاریخ سے پہلے ٹھیکے میں شامل/);
assert.equal(all(box,n=>n.className==='bd-extra-row-footer'&&n.textContent.includes('جپسم بورڈ')).length,1);
assert.equal(JSON.stringify(db),original);assert.equal(commits,0);
assert.equal(all(ctx.bdContractCostUI(p,paint,l),n=>n.className==='bd-contract-attendance-table').length,0);
const correction=all(box,n=>n.className==='bd-contract-attendance-correction')[0],select=all(correction,n=>n.tag==='select')[0],button=all(correction,n=>n.tag==='button')[0];
assert.equal(all(correction,n=>n.tag==='optgroup').length,2);assert.equal(all(correction,n=>n.tag==='option').length,5);assert.equal(button.disabled,true);
select.value='0';select.onchange();assert.equal(button.disabled,false);button.onclick();assert.equal(commits,0);assert.equal(JSON.stringify(db),original);
accept=true;button.onclick();assert.equal(commits,1);assert.equal(ledger().sum(ledger().unassigned),140);assert.equal(ledger().sum(ledger().assigned.filter(q=>q.category==='labor')),380);
assert.deepEqual(db.attendance,JSON.parse(original).attendance);assert.deepEqual(db.business.entries,JSON.parse(original).business.entries);
button.onclick();assert.equal(commits,1);assert.equal(alerts.length,1);
const mk=(id,w,date,type,amount)=>({source:'attendance',rid:id,r:{id,workerId:w,date,type},label:'حاضری — '+w,amount,scope:'original',blocked:false});
const rows=[mk('1','a','2027-01-01',.5,60),mk('2','b','2027-01-02',1,140)];
const half=ctx.bdContractCostUI(p,null,{rows,unassigned:[],adjustment:0,sum:a=>a.reduce((n,r)=>n+r.amount,0)});
assert.deepEqual(rowCells(all(half,n=>n.className==='bd-contract-attendance-table')[0],'tbody'),[['2027-01-01','½','—','60'],['2027-01-02','—','✓','140']]);
assert.equal(table.style.minWidth,'238px');
assert.match(html,/#bdContractDetail \.bd-contract-attendance-scroll\{[^}]*width:100%;max-width:100%;min-width:0;overflow-x:auto;direction:rtl/);
assert.match(html,/\.bd-contract-attendance-table\{[^}]*table-layout:fixed!important/);
assert.match(html,/\.bd-contract-attendance-table thead th:first-child\{width:76px!important\}/);
assert.match(html,/\.bd-contract-attendance-table thead th:last-child\{width:54px!important\}/);
assert.match(html,/\.bd-contract-attendance-photo\{[^}]*border-radius:50%/);
const many=Array.from({length:8},(_,i)=>mk('m'+i,'worker'+i,'2027-01-02',1,100));
const wide=ctx.bdContractCostUI(p,null,{rows:many,unassigned:[],adjustment:0,sum:a=>a.reduce((n,r)=>n+r.amount,0)});
const wideTable=all(wide,n=>n.className==='bd-contract-attendance-table')[0];
assert.equal(wideTable.style.minWidth,'562px');
assert.equal(rowCells(wideTable,'tbody')[0].length,10);
assert.equal(rowCells(wideTable,'tfoot')[0].at(-1),'800');
console.log('PASS: actual ledger and summary renderer; 520 SAR wages, 300 SAR materials, four checks, totals, photos, no duplicated worker list, second contract empty, half-day/missing marks, correction cancel/confirm and stale guard; source records unchanged.');
