// Run explicitly with Node + Playwright + Chromium. All network except the local mock is blocked.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.dismiss());
 const root=process.cwd();
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://buraq.test')return route.abort();
  const file=path.join(root,u.pathname==='/'?'index.html':u.pathname.slice(1));
  if(!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
  await route.fulfill({path:file});
 });
 const data={workers:[],attendance:[],projects:[{id:'p',site:'امی احمد اسکان',owner:'امی احمد',quote:2000,received:2000,status:'مکمل',start:'2026-12-19',end:'2026-12-20',workers:[],infoV1:{workType:'جپسم'} ,receiptLog:[{id:'r1',amount:500,date:'2027-01-02',bdWorkId:'paint'},{id:'r-old',amount:300,date:'2026-12-20',bdWorkId:'old'}]},{id:'other',site:'دوسرا پراجیکٹ',quote:900,received:100,workers:[]}],business:{entries:[{id:'e1',project:'p',kind:'expense',amount:200,date:'2026-12-19'},{id:'e2',project:'p',kind:'expense',amount:700,date:'2027-01-02',bdWorkId:'paint'},{id:'e-old',project:'p',kind:'expense',amount:100,date:'2026-12-20',bdWorkId:'old'}],quotes:[],projectToolsV1:{lots:[],moves:[],labor:[],offers:[],extras:[{id:'old',project:'p',date:'2026-12-20',note:'پرانا کام',amount:300},{id:'paint',project:'p',date:'2027-01-02',note:'رنگ کا کام',amount:2500,workType:'رنگ',workV1:true,workStatus:'جاری'}]}}};
 await page.addInitScript(data=>{if(!localStorage.getItem('quotation_manager_v1'))localStorage.setItem('quotation_manager_v1',JSON.stringify(data));},data);
 await page.goto('http://buraq.test/',{waitUntil:'load'});
 await page.evaluate(()=>bdSimplePT('extra','p'));
 const detail=page.locator('#bdContractDetail'),list=page.locator('#bdContractList');
 const cards=page.locator('#bdContractList .bd-contract-card');
 assert.equal(await cards.count(),2);
 assert.match(await cards.nth(0).innerText(),/ٹھیکہ نمبر 1/);
 assert.match(await cards.nth(0).innerText(),/2,300\.00/);
 const paintCard=await cards.nth(1).innerText();assert.match(paintCard,/ٹھیکہ نمبر 2/);assert.equal((paintCard.match(/2,500\.00/g)||[]).length,1);assert.doesNotMatch(paintCard,/ٹھیکہ نمبر 3/);
 const initialSnapshot=await page.evaluate(()=>JSON.stringify(db));
 const open=async i=>{await page.getByRole('button',{name:'ٹھیکے کا الگ صفحہ کھولیں',exact:true}).nth(i).click();assert.equal(await detail.isVisible(),true);};
 const change=async (plus,minus,next)=>{await detail.locator('[name=plus]').fill(String(plus));await detail.locator('[name=minus]').fill(String(minus));assert.match(await detail.locator('[data-contract-total]').innerText(),new RegExp(next));await detail.getByRole('button',{name:'محفوظ کریں',exact:true}).click();assert.match(await detail.getByRole('status').innerText(),/محفوظ ہوگئی/);};
 const totals=()=>page.evaluate(()=>{const p=db.projects[0],t=bdPTData();return {bill:bdFinalAmounts(p),alloc:bdWorkReceiptAmounts(p,t.extras).original,other:bdFinalAmounts(db.projects[1]),works:t.extras.map(x=>bdWorkAccount(p,x,t,db.business.entries)),p,extras:t.extras,expenses:db.business.entries,receipt:p.receiptLog};});
 await open(0);
 assert.match(await detail.innerText(),/پہلے سے محفوظ اضافی کام/);
 assert.match(await detail.innerText(),/300\.00/);
 assert.match(await detail.innerText(),/1,500\.00/);
 assert.match(await detail.innerText(),/اصل \/ غیر مختص لاگت[\s\S]*300\.00/);
 assert.equal(await detail.locator('details').count(),1);
 await detail.locator('summary').click();assert.match(await detail.innerText(),/پرانا کام/);
 assert.equal(await page.evaluate(()=>JSON.stringify(db)),initialSnapshot);
 await detail.getByRole('button',{name:'‹ تمام ٹھیکے'}).click();
 await open(1);assert.doesNotMatch(await detail.innerText(),/پہلے سے محفوظ اضافی کام/);await change(300,200,'2,600');let a=await totals();assert.equal(a.works[1].contract,2600);assert.equal(a.works[1].received,500);assert.equal(a.works[1].cost,700);assert.equal(a.works[1].balance,2100);assert.equal(a.works[1].profit,1900);assert.equal(a.works[0].contract,300);assert.equal(a.bill.contract,4900);assert.equal(a.bill.balance,2900);
 await change(300,200,'2,600');assert.equal((await totals()).bill.contract,4900);
 await detail.locator('[name=minus]').fill('10000');await detail.getByRole('button',{name:'محفوظ کریں',exact:true}).click();assert.equal((await totals()).bill.contract,4900);
 // Simulate local storage failure, and verify rollback.
 await page.evaluate(()=>{window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw Error('quota');};});
 await detail.locator('[name=minus]').fill('100');await detail.getByRole('button',{name:'محفوظ کریں',exact:true}).click();assert.equal((await totals()).bill.contract,4900);
 await page.evaluate(()=>{Storage.prototype.setItem=window.originalSet;});
 await detail.getByRole('button',{name:'‹ تمام ٹھیکے'}).click();await open(0);await change(100,50,'2,350');a=await totals();assert.equal(a.bill.base,2350);assert.equal(a.bill.contract,4950);assert.equal(a.bill.balance,2950);assert.equal(a.other.contract,900);
 assert.equal(a.works[0].contract,300);assert.equal(a.works[1].contract,2600);assert.equal(a.bill.contract,4950);assert.equal(a.bill.balance,2950);assert.equal(a.alloc,1500);assert.deepEqual(a.expenses,data.business.entries);assert.deepEqual(a.receipt,data.projects[0].receiptLog);assert.equal(a.p.quote,2000);assert.equal(a.extras[1].amount,2500);
 await page.reload({waitUntil:'load'});await page.evaluate(()=>bdSimplePT('extra','p'));await open(1);assert.equal(await detail.locator('[name=plus]').inputValue(),'300');assert.equal(await detail.locator('[name=minus]').inputValue(),'200');assert.equal((await totals()).bill.balance,2950);
 await page.screenshot({path:'/tmp/buraq-contract-mobile.png'});
 assert.equal(await page.evaluate(()=>{const d=document.querySelector('#bdContractDetail');return d.scrollWidth<=d.clientWidth+1}),true);
 await detail.getByRole('button',{name:'‹ تمام ٹھیکے'}).click();
 await page.locator('#bdContractNew summary').click();
 await page.locator('#bdPTExtraType').selectOption('بجلی');await page.locator('#bdPTExtraAmount').fill('1000');await page.locator('#bdPTExtraDate').fill('2027-01-02');await page.locator('#bdPTExtraSave').click();
 assert.equal(await cards.count(),3);await open(2);await change(50,25,'1,025');a=await totals();assert.equal(a.bill.contract,5975);assert.equal(a.bill.balance,3975);assert.equal(a.works[2].contract,1025);
 assert.deepEqual(errors,[]);console.log('PASS: mobile pages, original/legacy/new contract changes, isolated expenses/receipts, owner totals, repeat save, invalid deduction, failed storage, reload, new contract and no horizontal overflow.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
