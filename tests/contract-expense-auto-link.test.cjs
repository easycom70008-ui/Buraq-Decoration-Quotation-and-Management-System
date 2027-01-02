const fs=require('fs'),vm=require('vm');
const lines=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8').split('\n');
const ctx=vm.createContext({console,db:{business:{entries:[]},projects:[],attendance:[],workers:[]},prompt:()=>null,alert:()=>{}});
for(let i=0;i<lines.length;i++){
 if(!/^(?:async )?function [A-Za-z_$][\w$]*\(/.test(lines[i]))continue;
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

vm.runInContext(String.raw`(async()=>{
 const checks=[],ok=(v,msg)=>{if(!v)throw Error(msg);checks.push(msg);};
 const both={...project,status:'جاری',infoV1:{workType:'جپسم'}};
 db.projects=[both];db.business.projectToolsV1=t;
 const options=bdContractChoices(both,t,true);
 ok(options.map(x=>x.scope).join(',')==='original,work:w'&&options[0].label.includes('جپسم')&&options[1].label.includes('رنگ'),'two actual contract names and IDs shown');
 let calls=0;
 const choice=async(p,opts,detail)=>{calls++;ok(opts.length===2&&detail.includes('حاضری'),'attendance presents both contracts');return 'work:w';};
 const selected=await bdChooseNewAttendance(attendance,[],both,t,choice);
 ok(calls===1&&selected.every(a=>a.bdNewCostScopeV1.scope==='work:w'),'one selection for two workers');
 const added=await bdChooseNewAttendance(attendance,[],both,t,async()=> 'original');
 const mixed=ledger(t,[],[added[0],selected[1]]);
 ok(mixed.sum(mixed.rows.filter(r=>r.scope==='original'))===130&&mixed.sum(mixed.rows.filter(r=>r.scope==='work:w'))===130&&mixed.sum(mixed.assigned)===260,'each contract 130, total wages 260 exactly once');
 ok(await bdChooseNewAttendance(attendance,[],both,t,async()=>null)===null,'cancel collective attendance');
 ok((await bdChooseNewAttendance(attendance,attendance,both,t,async()=>{throw Error('existing rows must not change')})).every(a=>!a.bdNewCostScopeV1),'previous attendance unchanged');
 ok((await bdChooseNewCost(project,t,'2027-01-02','حاضری',async()=>{throw Error('single active contract must not prompt')})).bdNewCostScopeV1.scope==='work:w','single active contract auto-selects');
 ok((await bdChooseNewCost(both,t,'2027-01-02','دستی بل',async()=> 'original')).bdNewCostScopeV1.scope==='original','new expense chooses selected contract');
 ok(await bdChooseNewCost(both,t,'2027-01-02','حاضری',async()=>null)===null,'cancel new expense or voice attendance');
 // Different dates with identical eligibility share one selection.
 const extraDate={...attendance[0],id:'another',date:'2027-01-03'};
 let count=0;
 const grouped=await bdChooseNewAttendance([...attendance,extraDate],[],both,t,async()=>{count++;return 'work:w';});
 ok(count===1&&grouped.length===3,'collective dates share one explicit choice');
 // Old expenses may be assigned to either contract, including completed ones.
 db.projects=[project];db.business.projectToolsV1=t;
 const oldChoices=bdContractChoices(project,t);
 ok(oldChoices.length===2&&oldChoices[0].status==='مکمل','completed original remains selectable for old expenses');
 const oldLedger=ledger(t);
 const row=oldLedger.unassigned[0],expected=JSON.stringify([row.r,row.amount]);
 const saved=await bdChooseExistingCost('p',row,expected,false,async()=> 'original');
 ok(saved&&db.business.projectToolsV1.contractCostLinksV1[0].scope==='original','old expense assigned to explicitly chosen contract');
 db.business.projectToolsV1=t;
 const oldBatch=bdContractBatchSnapshot(oldLedger.unassigned);
 ok(await bdChooseExistingCost('p',null,oldBatch,true,async()=> 'work:w'),'old batch target chosen independently of open page');
 ok(ledger(db.business.projectToolsV1).sum(ledger(db.business.projectToolsV1).assigned)===825,'batch still 825');
 // Simulate actual dialog controls without accessing live storage or network.
 globalThis.STORE='test';globalThis.localStorage={getItem:()=>null};
 const nodes=new Map();
 const el=tag=>({tag,style:{},children:[],value:'',disabled:false,options:[],append(...x){this.children.push(...x)},add(x){this.options.push(x)},setAttribute(){},addEventListener(k,fn){this[k+'Handler']=fn},showModal(){nodes.set(this.id,this)},close(){this.closeHandler()},remove(){nodes.delete(this.id)},focus(){}});
 globalThis.document={createElement:el,getElementById:key=>nodes.get(key),body:{append(){}}};
 globalThis.Option=function(label,value){this.label=label;this.value=value};
 const dialogPromise=bdSelectContract(both,options,'حاضری');
 const dialog=nodes.get('bdContractChoiceDialog'),select=dialog.children[3],save=dialog.children[4].children[0];
 ok(select.options.length===3&&save.disabled&&dialog.children[0].textContent==='ٹھیکہ منتخب کریں','actual selector starts unselected and save disabled');
 select.value='work:w';select.onchange();ok(!save.disabled,'select enables save');save.onclick();
 ok(await dialogPromise==='work:w'&&!nodes.has('bdContractChoiceDialog'),'selected scope returned and dialog removed');
 const cancelPromise=bdSelectContract(both,options,'اخراجات');
 nodes.get('bdContractChoiceDialog').children[4].children[1].onclick();
 ok(await cancelPromise===null,'dialog cancel writes nothing');
 const stalePromise=bdSelectContract(both,options,'اخراجات');
 const stale=nodes.get('bdContractChoiceDialog');db.testMutation=true;stale.children[3].value='original';stale.children[3].onchange();stale.children[4].children[0].onclick();
 ok(await stalePromise===null,'stale dialog refuses save');delete db.testMutation;
 ok(JSON.stringify([entries,attendance])===orig,'original rows remain unchanged after all selection tests');
 console.log(checks.join("\n"));
})()`,ctx).catch(e=>{console.error(e);process.exitCode=1;});
