// Run from repo root: node tests/receipt-hd.test.cjs (requires Playwright and Chromium).
const assert=require('node:assert/strict'), fs=require('node:fs'), http=require('node:http'), path=require('node:path');
const {chromium}=require('playwright');
function pdf(pages=1){
  const objects=['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids ['+Array.from({length:pages},(_,i)=>(4+i*2)+' 0 R').join(' ')+'] /Count '+pages+' >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for(let i=0;i<pages;i++){
    const stream='BT /F1 14 Tf 50 760 Td (Test receipt '+(i+1)+') Tj ET';
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+i*2)+' 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');
  }
  let out='%PDF-1.4\n', offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(out.length);out+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}
  const xref=out.length;out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(out);
}
(async()=>{
  const root=path.resolve(__dirname,'..'), server=http.createServer((req,res)=>{
    const p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
    if(!p.startsWith(root+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404);return res.end();}
    const ext=path.extname(p);res.setHeader('Content-Type',ext==='.html'?'text/html; charset=utf-8':/\.m?js$/.test(ext)?'text/javascript':'application/octet-stream');fs.createReadStream(p).pipe(res);
  });await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let browser;
  try{
    browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
    const ctx=await browser.newContext({viewport:{width:360,height:740},deviceScaleFactor:3,isMobile:true,hasTouch:true,serviceWorkers:'block',acceptDownloads:true});
    const url='http://127.0.0.1:'+server.address().port;
    await ctx.route('**/*',r=>r.request().url().startsWith(url)||r.request().url().startsWith('blob:')?r.continue():r.abort());
    await ctx.addInitScript(()=>{
      Object.defineProperty(navigator,'canShare',{configurable:true,value:p=>p.files?.length===1});
      Object.defineProperty(navigator,'share',{configurable:true,value:async p=>{window.sharedReceipt={name:p.files[0].name,type:p.files[0].type,bytes:Array.from(new Uint8Array(await p.files[0].arrayBuffer()))}}});
    });
    const page=await ctx.newPage();await page.goto(url+'/index.html');await page.waitForFunction(()=>window.bdReceiptPreview);
    const bytes=pdf(), proof={name:'owner.pdf',data:'data:application/pdf;base64,'+bytes.toString('base64')};
    const png=await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=1000;c.height=1300;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.fillStyle='black';x.font='24px Arial';x.fillText('Worker receipt',20,100);return c.toDataURL('image/png')});
    await page.evaluate(({proof,png})=>{
      db.projects.push({id:'hd-owner',site:'Test project',owner:'Test owner',quote:5000,received:2000,workers:[],receiptLog:[{id:'r1',date:'2026-12-30',amount:2000,method:'bank',transferFile:proof}]});
      db.workers.push({id:'hd-worker',name:'Test worker',wage:100});
      db.attendance.push({id:'r2',kind:'payment',workerId:'hd-worker',date:'2026-12-30',month:'2026-12',payment:200,method:'bank',transferFile:{name:'worker.png',data:png}});
      window.testLedger=JSON.stringify(db);bdOwnerTransferOpen('hd-owner');
    },{proof,png});
    await page.locator('#bdOTRows').getByText('رسید دیکھیں',{exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#bdReceiptPdfCanvas').width>500 && !document.querySelector('#bdReceiptViewStatus').textContent);
    const initial=await page.locator('#bdReceiptPdfCanvas').evaluate(c=>c.width);
    assert(initial>=900,'high density fit');
    assert(await page.locator('#bdReceiptPages').isHidden());
    const toolbar=await page.locator('#bdReceiptPhotoDialog .bd-r-tools').first().evaluate(n=>({w:n.clientWidth,s:n.scrollWidth,y:[...n.children].map(b=>b.offsetTop)}));
    assert(toolbar.s<=toolbar.w && new Set(toolbar.y).size===1,'compact control row');
    await page.locator('#bdReceiptZoomIn').click();
    await page.waitForFunction(w=>document.querySelector('#bdReceiptPdfCanvas').width>w&&!document.querySelector('#bdReceiptViewStatus').textContent,initial);
    assert(await page.locator('#bdReceiptViewport').evaluate(n=>n.scrollWidth>n.clientWidth));
    await page.locator('#bdReceiptFull').click();assert(await page.locator('#bdReceiptPhotoDialog').evaluate(d=>d.classList.contains('bd-r-full')));
    await page.locator('#bdReceiptShare').click();await page.waitForFunction(()=>window.sharedReceipt);
    assert.deepEqual(Buffer.from((await page.evaluate(()=>window.sharedReceipt)).bytes),bytes);
    const dl=page.waitForEvent('download');await page.locator('#bdReceiptDownload').click();const download=await dl;assert.deepEqual(fs.readFileSync(await download.path()),bytes);
    await page.screenshot({path:'/tmp/buraq-hd-owner.png'});
    await page.locator('#bdReceiptClose').click();await page.evaluate(()=>{document.querySelector('#bdOwnerTransferDialog').close();bdWorkerTransferOpen('hd-worker','2026-12');window.sharedReceipt=null});
    await page.locator('#bdWTRows').getByText('رسید دیکھیں',{exact:true}).click();await page.waitForFunction(()=>document.querySelector('#bdReceiptPhotoImg').naturalWidth===1000);
    await page.locator('#bdReceiptZoomIn').click(); assert(await page.locator('#bdReceiptViewport').evaluate(n=>n.scrollWidth>n.clientWidth));
    await page.locator('#bdReceiptShare').click();await page.waitForFunction(()=>window.sharedReceipt);
    assert.deepEqual(Buffer.from((await page.evaluate(()=>window.sharedReceipt)).bytes),Buffer.from(png.split(',')[1],'base64'));
    await page.locator('#bdReceiptClose').click();
    // Newly selected PNG under the existing limit must retain its exact bytes and type.
    const saved=await page.evaluate(async png=>{const res=await fetch(png);return bdOTReadFile(new File([await res.blob()],'raw.png',{type:'image/png'}))},png);assert.equal(saved.data,png);assert.equal(saved.name,'raw.png');
    const multi=pdf(2);await page.evaluate(b64=>bdReceiptPreview.saved({name:'multi.pdf',data:'data:application/pdf;base64,'+b64}),multi.toString('base64'));
    await page.waitForFunction(()=>document.querySelector('#bdReceiptPdfCount').textContent==='1 / 2'&&!document.querySelector('#bdReceiptViewStatus').textContent);
    await page.locator('#bdReceiptPdfNext').click();await page.waitForFunction(()=>document.querySelector('#bdReceiptPdfCount').textContent==='2 / 2'&&!document.querySelector('#bdReceiptViewStatus').textContent);
    await page.locator('#bdReceiptClose').click();
    assert(await page.evaluate(()=>JSON.stringify(db)===window.testLedger),'ledger must not change');
    console.log('PASS: owner PDF HD zoom, one-page controls, full screen, exact share/download; worker image zoom/exact share; original image storage; multipage navigation; unmodified ledger');
  }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
