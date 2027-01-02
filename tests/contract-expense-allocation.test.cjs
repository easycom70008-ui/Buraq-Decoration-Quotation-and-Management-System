const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),lines=html.split('\n');
function extract(name){const i=lines.findIndex(l=>l.startsWith('function '+name+'('));assert.ok(i>=0,name);if(lines[i].endsWith('}'))return lines[i];const j=lines.findIndex((l,n)=>n>i&&l==='}');assert.ok(j>i,name);return lines.slice(i,j+1).join('\n');}
const names=["bdFinalMoney","bdFinalRound","bdCostDistinct","bdIncludedCost","bdPTNum","bdPTRound","bdPTKey","bdVehicleSiteKey","bdVehicleLegacySiteKey","bdVehicleProjectMatch","bdVehicleAmount","bdVehicleSum","bdCostVehicleRows","bdAttendanceRate","bdAttendanceAudit","bdPTInventory","bdPTMaterialSources","bdIsManualBill","bdReportStockDetail","bdOriginalAttendancePeriod","bdContractAttendanceBatch","bdContractCostScope","bdContractCostLedger","bdContractCostSnapshot","bdContractCostChange","bdContractBuckets","bdContractAmount","bdWorkFind","bdWorkRows","bdPTTotals","bdPTExpenseBreakdown","bdExpenseCustomItems","bdExpenseCustomName","bdFinalAmounts","bdBulkRemainingValue"];
const p={id:'p',site:'test',quote:2300},paint={id:'paint',project:'p',workV1:true,amount:2500},t={lots:[],moves:[],labor:[],extras:[paint]};
const workers=[{id:'w',name:'worker',wage:120}],attendance=[{id:'a',workerId:'w',date:'2027-01-01',projectId:'p',type:1},{id:'b',workerId:'w',date:'2027-01-02',projectId:'p',type:1},{id:'paid',workerId:'w',projectId:'p',kind:'payment',payment:240}],vehicle=[{id:'v',projectId:'p',rate:80,trips:1,date:'2027-01-01'}],stock=[{id:'s',projectId:'p',qty:2,rate:50,item:'board',date:'2027-01-01'}],entries=[{id:'e',project:'p',kind:'expense',amount:100,date:'2027-01-01'}];
const db={projects:[p],workers,attendance,business:{entries,projectToolsV1:t}},original=JSON.stringify({entries,attendance,vehicle,stock}),alerts=[];
let accepted=true,fail=false;
const ctx=vm.createContext({db,bdPTData:()=>db.business.projectToolsV1,bdOrgProject:pid=>db.projects.find(p=>p.id===pid),bdPTBillCoverage:()=>new Map(),getVehicleLogs:()=>vehicle,getStockEntries:()=>stock,bdOwnerCollectedTotal:()=>0,bdPTCommit:(next,rows)=>{if(fail)return false;db.business.projectToolsV1=next;if(rows)db.business.entries=rows;return true;},confirm:()=>accepted,alert:x=>alerts.push(x),money:n=>String(n)});
vm.runInContext(names.map(extract).join('\n'),ctx);
const ledger=()=>ctx.bdContractCostSnapshot(p,db.business.projectToolsV1,db.business.entries);
const change=(r,wid=null,detach=false)=>ctx.bdContractCostChange(p.id,wid,r.source,r.rid,JSON.stringify([r.r,r.amount]),detach);
let l=ledger();assert.equal(l.remaining,520);assert.equal(l.unassigned.length,5);assert.equal(l.adjustment,0);
assert.equal(ctx.bdPTTotals(p,db.business.projectToolsV1,db.business.entries,attendance,workers,vehicle,stock,db.projects).netCost,520);
const first=l.rows[0];accepted=false;assert.equal(change(first),false);accepted=true;fail=true;assert.equal(change(first),false);fail=false;
for(const r of l.unassigned)assert.equal(change(r),true);
l=ledger();assert.equal(l.remaining,0);assert.equal(l.sum(l.rows.filter(r=>r.scope==='original')),520);assert.equal(2300-l.sum(l.assigned),1780);assert.equal(l.rows.filter(r=>r.scope==='work:paint').length,0);
assert.equal(change(first),false);assert.equal(JSON.stringify({entries,attendance,vehicle,stock}),original);
assert.equal(change(l.rows[0],null,true),true);assert.equal(ledger().remaining,100);assert.equal(change(ledger().unassigned[0],'paint'),true);l=ledger();assert.equal(l.sum(l.rows.filter(r=>r.scope==='original')),420);assert.equal(l.sum(l.rows.filter(r=>r.scope==='work:paint')),100);assert.equal(l.remaining,0);
assert.equal(JSON.stringify({entries,attendance,vehicle,stock}),original);assert.equal(db.business.projectToolsV1.contractCostLinksV1.length,5);
// Restored JSON continues to attribute references; duplicate IDs are not guessed.
db.business.projectToolsV1=JSON.parse(JSON.stringify(db.business.projectToolsV1));assert.equal(ledger().remaining,0);
vehicle.push({...vehicle[0],rate:81});l=ledger();assert.equal(l.rows.filter(r=>r.source==='vehicle').every(r=>r.blocked&&!r.scope),true);vehicle.pop();
assert.equal(ledger().remaining,0);
console.log('PASS: 520 from existing attendance, vehicle, stock and expense; 1780 profit; isolated contract links, no duplication, cancellation, failed save, detach/relink, restore and ambiguous IDs.');


// User-confirmed scenario: 520 SAR entirely from ORIGINAL attendance, no new work expenses.
Object.assign(p,{status:'مکمل',start:'2026-12-19',end:'2026-12-20'});
paint.date='2027-01-02';
workers.splice(0,workers.length,{id:'w1',name:'worker 1',wage:130},{id:'w2',name:'worker 2',wage:130});
attendance.splice(0,attendance.length,...['2026-12-19','2026-12-20'].flatMap(date=>workers.map(w=>({id:w.id+date,workerId:w.id,projectId:p.id,date,type:1,kind:'attendance',wage:130}))));
entries.length=vehicle.length=stock.length=0;
db.business.projectToolsV1={lots:[],moves:[],labor:[],extras:[paint]};
const originalAttendance=JSON.stringify(attendance);
l=ledger();
assert.equal(l.sum(l.rows.filter(r=>r.scope==='original')),520);
assert.equal(l.sum(l.rows.filter(r=>r.scope==='work:paint')),0);
assert.equal(l.remaining,0);assert.equal(2300-l.sum(l.assigned),1780);
assert.equal(db.business.projectToolsV1.contractCostLinksV1,undefined); // date-based read only
assert.equal(JSON.stringify(attendance),originalAttendance);
assert.equal(ctx.bdPTTotals(p,db.business.projectToolsV1,entries,attendance,workers,vehicle,stock,[p]).netCost,520);
const firstAttendance=l.rows[0];
assert.equal(change(firstAttendance,null,true),true);assert.equal(ledger().remaining,130);
assert.equal(change(ledger().unassigned[0]),true);assert.equal(ledger().remaining,0);
assert.equal(JSON.stringify(attendance),originalAttendance);
// A later attendance day is never included in the original contract automatically.
attendance.push({id:'future',workerId:'w1',projectId:p.id,date:'2027-01-02',type:1,wage:130});
l=ledger();assert.equal(l.sum(l.rows.filter(r=>r.scope==='original')),520);assert.equal(l.remaining,130);
assert.equal(change(l.unassigned[0],'paint'),true);assert.equal(ledger().sum(ledger().rows.filter(r=>r.scope==='work:paint')),130);
attendance.pop();
// Overlap, invalid or missing dates must not trigger automatic attribution.
db.business.projectToolsV1={lots:[],moves:[],labor:[],extras:[paint]};
paint.date='2026-12-20';assert.equal(ledger().remaining,520);
paint.date='';assert.equal(ledger().remaining,520);
paint.date='2027-01-02';p.end='';assert.equal(ledger().remaining,520);
const expected=()=>JSON.stringify(ledger().unassigned.filter(q=>q.source==='attendance'&&!q.blocked).map(q=>[q.rid,q.r,q.amount]));
const snapshot=expected();
accepted=false;assert.equal(ctx.bdContractAttendanceBatch(p.id,snapshot),false);accepted=true;
fail=true;assert.equal(ctx.bdContractAttendanceBatch(p.id,snapshot),false);fail=false;
assert.equal(ctx.bdContractAttendanceBatch(p.id,snapshot),true);
assert.equal(ledger().remaining,0);assert.equal(ledger().sum(ledger().assigned),520);
assert.equal(ctx.bdContractAttendanceBatch(p.id,snapshot),false);assert.equal(JSON.stringify(attendance),originalAttendance);
assert.equal(db.business.projectToolsV1.contractCostLinksV1.length,4);
console.log('PASS: actual attendance-only 520 SAR and 1780 profit; new contract zero; verified periods, manual override, new attendance excluded, overlap/unknown dates, bulk confirmation, cancellation, failure and no duplicate.');
