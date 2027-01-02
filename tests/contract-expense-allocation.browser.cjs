const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!=='http://buraq.test')return route.abort();const file=path.join(process.cwd(),u.pathname==='/'?'index.html':u.pathname.slice(1));if(!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();await route.fulfill({path:file});});
 const data={workers:[{id:'w',name:'مزدور',wage:120}],attendance:[{id:'a',workerId:'w',date:'2026-12-19',projectId:'p',type:1},{id:'b',workerId:'w',date:'2026-12-20',projectId:'p',type:1}],projects:[{id:'p',site:'آزمائش',owner:'آزمائش',quote:2000,received:500,status:'مکمل',start:'2026-12-19',end:'2026-12-20',workers:['w'],infoV1:{workType:'جپسم'},receiptLog:[{id:'r',amount:500,date:'2027-01-02',bdOriginalContract:true}]}],business:{entries:[{id:'e',project:'p',kind:'expense',amount:100,date:'2026-12-19',note:'دیگر'}],quotes:[],projectToolsV1:{lots:[],moves:[],labor:[],offers:[],extras:[{id:'old',project:'p',date:'2026-12-20',note:'پرانا کام',amount:300},{id:'paint',project:'p',date:'2027-01-02',note:'رنگ',amount:2500,workType:'رنگ',workV1:true,workStatus:'جاری'}]}}};
 const vehicle=[{id:'v',projectId:'p',rate:80,trips:1,date:'2026-12-19'}],stock=[{id:'s',projectId:'p',qty:2,rate:50,item:'بورڈ',date:'2026-12-20'}];
 await page.addInitScript(({data,vehicle,stock})=>{if(!localStorage.getItem('quotation_manager_v1')){localStorage.setItem('quotation_manager_v1',JSON.stringify(data));localStorage.setItem('vehicle_trip_logs_v1',JSON.stringify(vehicle));localStorage.setItem('buraq_stock_entries_v1',JSON.stringify(stock));}},{data,vehicle,stock});
 await page.goto('http://buraq.test/',{waitUntil:'load'});await page.evaluate(()=>bdSimplePT('extra','p'));
 const detail=page.locator('#bdContractDetail'),open=async i=>{await page.getByRole('button',{name:'ٹھیکے کا الگ صفحہ کھولیں',exact:true}).nth(i).click();};
 await open(0);assert.match(await detail.innerText(),/غیر منسلک اخراجات — 280\.00/);assert.match(await detail.locator('.summary').first().innerText(),/کل اخراجات[\s\S]*240\.00/);
 const buttons=detail.getByRole('button',{name:'اس ٹھیکے سے منسلک کریں',exact:true});assert.equal(await buttons.count(),3);
 for(let i=0;i<3;i++)await buttons.first().click();
 assert.match(await detail.locator('.summary').first().innerText(),/کل اخراجات[\s\S]*520\.00[\s\S]*1,780\.00/);
 assert.equal(await buttons.count(),0);
 assert.equal(await page.evaluate(()=>{const p=db.projects[0],t=bdPTData();return bdPTTotals(p,t,db.business.entries,db.attendance,db.workers,getVehicleLogs(),getStockEntries(),db.projects).netCost}),520);
 await detail.getByRole('button',{name:'‹ تمام ٹھیکے'}).click();await open(1);assert.match(await detail.locator('.summary').first().innerText(),/کل اخراجات[\s\S]*0\.00[\s\S]*2,500\.00/);
 await page.reload({waitUntil:'load'});await page.evaluate(()=>bdSimplePT('extra','p'));await open(0);assert.match(await detail.locator('.summary').first().innerText(),/520\.00[\s\S]*1,780\.00/);
 assert.equal(await page.evaluate(()=>{const d=document.querySelector('#bdContractDetail');return d.scrollWidth<=d.clientWidth+1}),true);
 assert.deepEqual(await page.evaluate(()=>({entries:db.business.entries,attendance:db.attendance,vehicle:getVehicleLogs(),stock:getStockEntries()})),{entries:data.business.entries,attendance:data.attendance,vehicle,stock});
 assert.deepEqual(errors,[]);console.log('PASS: 390px mobile contract UI, two date-attributed attendance rows and three manually linked rows, 520 costs and 1780 profit, second contract untouched, reloaded, no horizontal overflow, original records unchanged.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
