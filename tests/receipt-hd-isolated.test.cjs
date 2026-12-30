// Isolated UI/receipt test: real repository PDF.js + native canvas, fake DOM/share.
// npm install --no-save @napi-rs/canvas pdf-lib (development test only).
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {createCanvas,DOMMatrix,ImageData,Path2D}=require('@napi-rs/canvas');
const {PDFDocument,StandardFonts}=require('pdf-lib');
global.DOMMatrix=DOMMatrix;global.ImageData=ImageData;global.Path2D=Path2D;
const tick=()=>new Promise(r=>setTimeout(r,30));
async function waitFor(f){for(let i=0;i<150;i++){if(f())return;await tick();}throw Error('Timed out');}
(async()=>{
 const pdf=await import('../vendor/pdfjs/pdf.min.mjs');
 // Node uses the vendored worker as a fake worker; no browser/network needed.
 pdf.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs';
 const doc=await PDFDocument.create();const font=await doc.embedFont(StandardFonts.Helvetica);
 for(let i=0;i<2;i++)doc.addPage([595,842]).drawText('Test receipt '+(i+1),{x:20,y:780,size:18,font});
 const bytes=Buffer.from(await doc.save());const one=await PDFDocument.create();one.addPage([595,842]).drawText('Test owner');const ownerBytes=Buffer.from(await one.save());
 const elements=new Map(),events=new Map(),classSet=new Set(),urls=new Map(),downloads=[],shares=[],alerts=[];
 function element(id){
  if(elements.has(id))return elements.get(id);
  const e=id==='bdReceiptPdfCanvas'?createCanvas(1,1):{};
  Object.assign(e,{style:{},hidden:false,disabled:false,clientWidth:340,scrollTop:0,scrollLeft:0,textContent:'',open:false,
   setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},addEventListener(k,fn){events.set(id+':'+k,fn)},showModal(){this.open=true},close(){this.open=false;events.get(id+':close')?.()},
   classList:{remove:k=>classSet.delete(k),toggle:k=>classSet.has(k)?(classSet.delete(k),false):(classSet.add(k),true)}});
  elements.set(id,e);return e;
 }
 const win={addEventListener(k,fn){events.set('window:'+k,fn)}};
 const nativePDF={...pdf,GlobalWorkerOptions:{},getDocument:opts=>pdf.getDocument({...opts, useSystemFonts:true})};
 const context=vm.createContext({document:{getElementById:element,createElement:k=>k==='canvas'?createCanvas(1,1):{click(){downloads.push(urls.get(this.href))},remove(){}},body:{append(){}}},window:win,File,Uint8Array,ArrayBuffer,URL:class extends URL{static createObjectURL(f){const k='blob:'+urls.size;urls.set(k,f);return k}static revokeObjectURL(k){urls.delete(k)}},location:{href:'http://localhost/index.html'},navigator:{canShare:()=>true,share:async p=>{shares.push(p.files[0])}},atob,alert:s=>alerts.push(s),devicePixelRatio:3,clearTimeout,setTimeout:(fn,ms)=>setTimeout(fn,Math.min(ms,150)),bdOTFileValid:p=>typeof p.data==='string',nativePDF});
 // Substitute only the dynamic import adapter; renderPage uses the real vendored PDF.js API.
 const viewer=fs.readFileSync(path.join(__dirname,'../receipt-viewer.js'),'utf8').replace("import('./vendor/pdfjs/pdf.min.mjs')","Promise.resolve(nativePDF)");
 vm.runInContext(viewer,context);
 const proof=(name,type,b)=>({name,data:'data:'+type+';base64,'+b.toString('base64')});
 const click=id=>events.get(id+':click')();
 const get=id=>element(id);
 await win.bdReceiptPreview.saved(proof('owner.pdf','application/pdf',ownerBytes));
 const canvas=get('bdReceiptPdfCanvas');assert(canvas.width>=900);assert.equal(get('bdReceiptPages').hidden,true);const fit=canvas.width;
 click('bdReceiptZoomIn');await waitFor(()=>canvas.width>fit&&get('bdReceiptViewStatus').textContent==='');assert(canvas.width*canvas.height<=8000000);assert(canvas.width>fit);
 click('bdReceiptFull');assert(classSet.has('bd-r-full'));await waitFor(()=>get('bdReceiptViewStatus').textContent==='');
 await click('bdReceiptShare');assert.deepEqual(Buffer.from(await shares.at(-1).arrayBuffer()),ownerBytes);
 click('bdReceiptDownload');assert.deepEqual(Buffer.from(await downloads.at(-1).arrayBuffer()),ownerBytes);
 click('bdReceiptClose');assert.equal(get('bdReceiptPhotoDialog').open,false);
 const img=createCanvas(900,1200);img.getContext('2d').fillText('Worker payment',30,40);const imgBytes=img.toBuffer('image/png');
 await win.bdReceiptPreview.saved(proof('worker.png','image/png',imgBytes));assert.equal(get('bdReceiptPhotoImg').hidden,false);click('bdReceiptZoomIn');assert(parseFloat(get('bdReceiptPhotoImg').style.width)>340);await click('bdReceiptShare');assert.deepEqual(Buffer.from(await shares.at(-1).arrayBuffer()),imgBytes);
 click('bdReceiptClose');
 await win.bdReceiptPreview.saved(proof('multi.pdf','application/pdf',bytes));assert.equal(get('bdReceiptPages').hidden,false);assert.equal(get('bdReceiptPdfCount').textContent,'1 / 2');click('bdReceiptPdfNext');await waitFor(()=>get('bdReceiptPdfCount').textContent==='2 / 2'&&!get('bdReceiptViewStatus').textContent);click('bdReceiptClose');
 assert.equal(alerts.length,0);console.log('PASS: actual PDF.js render + HD zoom, memory bound, single/multipage controls, fullscreen toggle, original bytes share/download, image zoom and preserved bytes (isolated UI)');
})().catch(e=>{console.error(e);process.exitCode=1;});
