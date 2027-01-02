const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const test=require('node:test');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function fn(name){
 const match=new RegExp('^function '+name+'\\(', 'm').exec(html);
 assert.ok(match,name);
 const rest=html.slice(match.index), first=rest.split('\n')[0];
 return first.endsWith('}')?first:rest.slice(0,rest.indexOf('\n}')+2);
}
const names=['bdAttendanceRate','bdFreezeWorkerWages','bdWorkerWageScope','bdAttendanceAudit','bdAttendanceDays','bdAttendanceMonth','bdAttendanceMonthlyBreakdown','workerTotals','bdCostDistinct','paymentMonth','bdWorkerWageSave','editWorker','esc','money','bdPTTotals','bdPTNum','bdPTRound','bdPTKey','bdPTMaterialSources','bdPTBillCoverage','bdPTConfirmedFilaCoverage','bdPTInventory','bdPTExpenseBreakdown','bdIsManualBill','bdIncludedCost','bdContractAmount','bdContractAdjustmentValid','bdContractBuckets','bdFinalAmounts','bdFinalMoney','bdFinalRound','bdOwnerReceiptSummary','bdOwnerCollectedTotal','bdVehicleSiteKey','bdVehicleLegacySiteKey','bdVehicleProjectMatch','bdVehicleSum','bdCostVehicleRows','bdBulkMonthDates','bdBulkDay','bdBulkPlan','bdDailyEligible','bdDailyPlan'];
const clone=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 const workers=[{id:'t',name:'طاہر علی',wage:150,phone:'123'},{id:'b',name:'دیگر',wage:200}];
 const projects=[{id:'p',site:'test',workers:['t'],quote:2000,received:500}];
 const attendance=Array.from({length:7},(_,i)=>({id:'a'+i,workerId:'t',date:'2026-12-0'+(i+1),type:1,payment:0,kind:'attendance',projectId:'p',wage:150,note:'saved'}));
 attendance.push({id:'pay',kind:'payment',workerId:'t',date:'2026-12-08',payMonth:'2026-12',type:0,payment:300,transferFile:{name:'receipt'}},{id:'other',workerId:'b',date:'2026-12-01',type:1,payment:0,wage:200,kind:'attendance'});
 const db={workers,projects,attendance};
 const c=vm.createContext({db,STORE:'test',localStorage:{setItem(){}},alert(){},console});
 vm.runInContext(names.map(fn).join('\n'),c);
 return {c,db,w:workers[0],p:projects[0]};
}
function totals(c,w,month='2026-12'){return clone(c.workerTotals(w,month))}
function project(c,db,p){return c.bdPTTotals(p,{lots:[],moves:[],extras:[],labor:[],offers:[]},[],db.attendance,db.workers,[],[],db.projects)}
test('all: seven saved days 910, payment unchanged, project cost corrected',()=>{
 const {c,db,w,p}=fixture(),original=clone(db),old=project(c,db,p);
 assert.equal(old.earn,1050);
 assert.equal(c.bdWorkerWageSave(w,w.name,w.phone,130,'all'),true);
 assert.deepEqual(totals(c,w),{days:7,paid:300,earned:910,balance:610});
 const next=project(c,db,p);
 assert.equal(next.earn,910);assert.equal(next.cost,old.cost-140);assert.equal(next.profit,old.profit+140);
 assert.equal(db.attendance.length,original.attendance.length);
 for(let i=0;i<7;i++){const {bdCorrectedWage,...saved}=db.attendance[i];assert.equal(bdCorrectedWage,130);assert.deepEqual(saved,original.attendance[i]);}
 assert.deepEqual(db.attendance.slice(7),original.attendance.slice(7));assert.deepEqual(db.workers[1],original.workers[1]);assert.deepEqual(db.projects,original.projects);
});
test('future: old days 1050, new days 130 in both attendance entry methods',()=>{
 const {c,db,w,p}=fixture(),old=db.attendance.slice();
 assert.equal(c.bdWorkerWageSave(w,w.name,w.phone,130,'future'),true);
 assert.deepEqual(totals(c,w),{days:7,paid:300,earned:1050,balance:750});
 assert.deepEqual(clone(db.attendance),old);
 assert.equal(project(c,db,p).earn,1050);
 const bulk=c.bdBulkPlan(db,{wid:'t',month:'2027-01',mode:'add',pid:'p',type:1,note:'',dates:['2027-01-01']},()=> 'new1');
 db.attendance=bulk.attendance;
 const daily=c.bdDailyPlan(db,{project:'p',date:'2027-01-02',type:.5,workers:['t']},()=> 'new2');
 db.attendance=daily.attendance;
 assert.equal(totals(c,w,'2027-01').earned,195);
 assert.equal(totals(c,w).earned+totals(c,w,'2027-01').earned,1245);
 assert.equal(project(c,db,p).earn,1245);
 const rows=c.bdAttendanceAudit(db.attendance.filter(a=>a.workerId==='t'),[w]).included;
 assert.equal(c.bdAttendanceDays(rows),8.5);
 assert.deepEqual(clone(c.bdAttendanceMonthlyBreakdown(rows)),[['2026-12',7],['2027-01',1.5]]);
});
test('same profile rate correction, merged and legacy rates, multiple months, zero and later changes',()=>{
 const {c,db,w}=fixture();w.wage=130;
 db.attendance[0].bdMergedWage=170;
 db.attendance[1].date='2026-11-01';db.attendance[1].wage=0;
 assert.equal(c.bdWorkerWageSave(w,w.name,w.phone,130,'all'),true);
 assert.equal(totals(c,w,'2026-11').earned,130);assert.equal(totals(c,w).earned,780);
 assert.equal(c.bdAttendanceRate(db.attendance[0],w.wage),130);
 assert.equal(db.attendance[0].bdMergedWage,170);
 assert.equal(c.bdWorkerWageSave(w,w.name,w.phone,0,'all'),true);
 assert.equal(totals(c,w).earned,0);
 assert.equal(c.bdWorkerWageSave(w,w.name,w.phone,140,'future'),true);
 assert.equal(totals(c,w).earned,0);
});
test('future preserves legacy fallback, merged snapshots and duplicate/half days',()=>{
 const {c,db,w}=fixture();
 delete db.attendance[0].wage;db.attendance[1].bdMergedWage=170;
 db.attendance.push({...db.attendance[2],id:'duplicate'});
 db.attendance[3].type=.5;
 const before=totals(c,w);
 assert.equal(c.bdWorkerWageSave(w,w.name,w.phone,130,'future'),true);
 assert.deepEqual(totals(c,w),before);
 assert.equal(c.bdAttendanceRate(db.attendance[0],130),150);
 assert.equal(c.bdAttendanceRate(db.attendance[1],130),170);
});
test('storage failure rolls back worker and attendance; cancel writes nothing',()=>{
 const {c,db,w}=fixture(),old=clone(db);
 c.localStorage.setItem=()=>{throw Error('quota')};
 assert.equal(c.bdWorkerWageSave(w,w.name,w.phone,130,'all'),false);
 assert.deepEqual(clone(db),old);
 c.prompt=()=>null;c.editWorker(w.id);assert.deepEqual(clone(db),old);
});
test('inline script syntax and existing edit action',()=>{
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(!/\bsrc=|type=["']module/.test(m[1]))new vm.Script(m[2]);
 }
 assert.match(html,/onclick="editWorker\(/);
 assert.match(fn('editWorker'),/value="all"/);
 assert.match(fn('editWorker'),/value="future"/);
});
test('existing edit workflow: both choices and cancel, no writes before save',()=>{
 for(const scope of ['all','future','cancel']){
  const {c,db,w}=fixture(),old=clone(db);let writes=0,shown=false,closed=false,refreshed=false;
  const cancel={},form={querySelector(sel){return sel.includes('button')?cancel:{value:scope};}};
  const dialog={style:{},querySelector(){return form;},addEventListener(){},showModal(){shown=true;},close(){closed=true;}};
  c.document={createElement(){return dialog;},body:{append(){}}};
  c.prompt=(()=>{const answers=[w.name,w.phone,'130'];return ()=>answers.shift();})();
  c.localStorage.setItem=()=>writes++;c.renderManager=()=>{refreshed=true;};
  c.editWorker(w.id);assert.ok(shown);assert.equal(writes,0);assert.deepEqual(clone(db),old);
  if(scope==='cancel'){cancel.onclick();assert.equal(writes,0);assert.deepEqual(clone(db),old);}
  else{form.onsubmit({preventDefault(){}});assert.equal(writes,1);assert.equal(totals(c,w).earned,scope==='all'?910:1050);assert.ok(refreshed);}
  assert.ok(closed);
 }
});
