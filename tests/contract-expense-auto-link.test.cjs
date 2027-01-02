const fs=require('fs'),vm=require('vm');
const lines=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8').split('\n');
const ctx=vm.createContext({console,db:{business:{entries:[]},projects:[],attendance:[],workers:[]},prompt:()=>null,alert:()=>{}});
for(let i=0;i<lines.length;i++){
 if(!/^function [A-Za-z_$][\w$]*\(/.test(lines[i]))continue;
 for(let j=i;j<Math.min(lines.length,i+200);j++){
  let script;try{script=new vm.Script(lines.slice(i,j+1).join('\n'));}catch(e){continue;}
  try{script.runInContext(ctx);}catch(e){} break;
 }
}
vm.runInContext(String.raw` const assert=(test,msg)=>{if(!test)throw Error(msg);out.push(msg);},out=[];
 const project={id:'p',site:'TEST',status:'مکمل',start:'2026-12-01',end:'2026-12-31',quote:1000,workers:['a','b']};
 const work={id:'w',project:'p',workV1:true,workType:'رنگ',workStatus:'جاری',date:'2027-01-01',amount:2000};
 const t={extras:[work],lots:[],moves:[],labor:[],offers:[]};
 const entries=[{id:'bill',project:'p',kind:'purchase',manualBill:true,amount:455,date:'2027-01-02'},{id:'daily',project:'p',kind:'expense',dailyExpenseV1:true,amount:110,date:'2027-01-02',breakdown:{breakfast:30,lunch:30,vehicle:50}}]; 
 const workers=[{id:'a',name:'طابر',wage:130},{id:'b',name:'اسماعیل',wage:130}];
 const attendance=workers.map(w=>({id:'att-'+w.id,workerId:w.id,projectId:'p',date:'2027-01-02',kind:'attendance',type:1,wage:130}));
 const ledger=(t,e=entries,a=attendance)=>bdContractCostLedger(project,t,e,a,workers,[],[],[project],bdPTTotals(project,t,e,a,workers,[],[],[project]));
 const orig=JSON.stringify([entries,attendance]); 
 const before=ledger(t);assert(before.sum(before.unassigned)===825&&before.remaining===825,'old 825 pending, project total 825');
 const snapshot=bdContractBatchSnapshot(before.unassigned.filter(x=>!x.blocked));
 const links=bdContractBatchPlan(project,t,before,'work:w',snapshot);assert(links.length===4,'four existing rows linked');
 const next={...t,contractCostLinksV1:links};const after=ledger(next);
 assert(after.sum(after.assigned)===825&&after.remaining===0&&after.unassigned.length===0&&after.adjustment===0,'825 assigned once, no pending / double cost');
 assert(JSON.stringify([entries,attendance])===orig,'source bill, expense and attendance unchanged');
 assert(bdContractBatchPlan(project,next,after,'work:w',snapshot)===null,'repeat batch rejected');
 assert(bdContractBatchPlan(project,t,before,'work:w','stale')===null,'stale batch rejected');
 const tag=bdNewCostChoice(project,t,'2027-01-02',()=>{throw Error('unexpected prompt')});
 assert(tag.bdNewCostScopeV1.scope==='work:w','sole active later contract auto chosen');
 const active={...project,status:'جاری'};
 assert(bdNewCostChoice(active,t,'2027-01-02',()=> '1').bdNewCostScopeV1.scope==='original','multiple active: first choice');
 assert(bdNewCostChoice(active,t,'2027-01-02',()=> '2').bdNewCostScopeV1.scope==='work:w','multiple active: second choice');
 assert(bdNewCostChoice(active,t,'2027-01-02',()=>null)===null,'cancel prevents new save');
 assert(Object.keys(bdNewCostChoice(project,{...t,extras:[{...work,workStatus:'مکمل'}]},'2027-01-02')).length===0,'no active contract leaves pending');
 assert(Object.keys(bdNewCostChoice(project,t,'2026-12-20')).length===0,'backdated cost not assigned to new contract');
 const newRows=entries.map(e=>({...e,...tag}));const newAtt=attendance.map(a=>({...a,...tag}));
 const auto=ledger(t,newRows,newAtt);assert(auto.sum(auto.assigned)===825&&auto.remaining===0,'new expenses and wages auto allocate, total 825');
 const detach=ledger({...t,contractCostLinksV1:[{project:'p',source:'entries',id:'bill',scope:'unassigned'}]},newRows,newAtt);
 assert(detach.sum(detach.unassigned)===455&&detach.sum(detach.assigned)===370,'explicit unlink overrides automatic tag');
 

 const fresh=bdNewCostAttendance(attendance,[],project,t);
 assert(fresh.every(a=>a.bdNewCostScopeV1.scope==='work:w'),'bulk attendance uses one contract for fresh rows');
 assert(bdNewCostAttendance(attendance,attendance,project,t).every(a=>!a.bdNewCostScopeV1),'existing attendance never reassigned');
 // Exercise the actual confirmation and commit function with isolated in-memory storage.
 db.projects=[project];db.workers=workers;db.attendance=attendance;db.business={entries,projectToolsV1:t};
 globalThis.getVehicleLogs=()=>[];globalThis.getStockEntries=()=>[];
 let accept=false,commits=0;
 globalThis.confirm=()=>accept;
 globalThis.bdPTCommit=next=>{db.business.projectToolsV1=next;commits++;return true;};
 assert(bdContractCostBatch('p','w',snapshot)===false&&commits===0,'cancel batch changes nothing');
 accept=true;
 assert(bdContractCostBatch('p','w',snapshot)===true&&commits===1,'confirmed batch writes one metadata commit');
 assert(bdContractCostBatch('p','w',snapshot)===false&&commits===1,'repeat batch cannot write again');
 assert(JSON.stringify([entries,attendance])===orig,'original records unchanged after actual batch handler');
 console.log(out.join("\n"));`,ctx);
