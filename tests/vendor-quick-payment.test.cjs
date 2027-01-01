const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),lines=html.split('\n');
function extract(name){
 const i=lines.findIndex(l=>l.startsWith('function '+name+'('));assert.ok(i>=0,name);
 if(lines[i].endsWith('}'))return lines[i];
 const j=lines.findIndex((l,n)=>n>i&&l==='}');assert.ok(j>i,name);return lines.slice(i,j+1).join('\n');
}
const names=['bizData','bdIncludedCost','bdCostDistinct','bdCostBusinessRows','bdReportStockDetail','bdReportBusinessRows','bdReportPeriodTotals','bdCostVehicleRows','bdIsManualBill','bdIsVendorEntry','bizEsc','bdPTRound','bdVendorKey','bdVendorBalances','bdVendorCutoff','bdVendorPaymentOpen','bdVendorPaymentSave'];
const render=html.slice(html.indexOf('function bizRender(){'),html.indexOf('function bizQuote(){'));
const date='2027-01-01',purchase={id:'one',project:'',kind:'purchase',name:'اشفاق',amount:905,date,billPayment:'credit',item:'سامان',qty:1,rate:905};
const data={workers:[{id:'w',name:'worker'}],attendance:[{id:'a',workerId:'w',date,payment:390}],projects:[],business:{entries:[purchase],quotes:[]}};
const original=JSON.stringify(data),els={bizProject:{value:''},bizPeriod:{value:'2027-01'},bizScope:{value:'month'},bizReportProject:{value:''},bizTotals:{},bizVendors:{},bizRows:{},bizQuotes:{}};
const messages=[],forms=[];let stored=JSON.stringify(data),seq=0,fail=false,confirmCount=0;
const ctx=vm.createContext({db:data,$:id=>els[id],todaySaudi:()=>date,id:()=>String(++seq),STORE:'test',localStorage:{getItem:()=>stored},persist:()=>{if(fail)throw Error('storage failure');stored=JSON.stringify(data)},alert:m=>messages.push(m),bdConfirmRepeated:()=>{confirmCount++;return false;},getVehicleLogs:()=>[],bdVehicleSum:()=>0,bdPTData:()=>({lots:[]}),bizStockDetailRows:(rows,_,p,l,fn)=>rows.map(fn).join(''),money:n=>Number(n).toFixed(2)});
vm.runInContext(names.map(extract).join('\n')+'\n'+render,ctx);
const realRender=ctx.bizRender;ctx.bizRender=()=>{realRender();for(const f of forms)f.isConnected=false;};
function form(amount,project='',vendor='اشفاق'){
 const input={value:String(amount),focus(){this.focused=true;}},button={disabled:false};
 const f={isConnected:true,dataset:{vendor,project},querySelector:s=>s==='input'?input:button};
 forms.push(f);return f;
}
ctx.bizRender();assert.match(els.bizVendors.innerHTML,/905\.00 بقایا/);assert.match(els.bizVendors.innerHTML,/\+ ادائیگی/);
const row={hidden:true,classList:{contains:()=>true},querySelector:()=>({focus(){row.focused=true;}})};
const toggle={closest:()=>({nextElementSibling:row}),setAttribute(k,v){this[k]=v;}};
ctx.bdVendorPaymentOpen(toggle);assert.equal(row.hidden,false);assert.equal(row.focused,true);assert.equal(toggle['aria-expanded'],'true');
ctx.bdVendorPaymentOpen(toggle);assert.equal(row.hidden,true);
const cost0=ctx.bdReportPeriodTotals(data,[],'','','all').cost;
const f=form(500);ctx.bdVendorPaymentSave(f);ctx.bdVendorPaymentSave(f);
assert.equal(data.business.entries.length,2);assert.equal(data.business.entries[1].amount,500);
assert.equal(data.business.entries[1].kind,'supplier');assert.equal(data.business.entries[1].date,date);
assert.match(els.bizVendors.innerHTML,/405\.00 بقایا/);assert.match(els.bizRows.innerHTML,/دکاندار ادائیگی/);
assert.equal(ctx.bdReportPeriodTotals(data,[],'','','all').cost,cost0);
assert.equal(ctx.bdReportPeriodTotals(data,[],'','','all').supplier,500);
assert.equal(stored,JSON.stringify(data));
assert.equal(JSON.stringify({...data,business:{...data.business,entries:[data.business.entries[0]]}}),original);
for(const bad of ['0','-1','500','0.001','Infinity'])ctx.bdVendorPaymentSave(form(bad));
assert.equal(data.business.entries.length,2);
ctx.bdVendorPaymentSave(form(100));assert.equal(data.business.entries.length,3);
ctx.bdVendorPaymentSave(form(100));assert.equal(confirmCount,1);assert.equal(data.business.entries.length,3);
assert.match(els.bizVendors.innerHTML,/305\.00 بقایا/);
fail=true;ctx.bdVendorPaymentSave(form(100));fail=false;assert.equal(data.business.entries.length,3);assert.equal(JSON.parse(stored).business.entries.length,3);
els.bizPeriod.value='2026-12';ctx.bizRender();assert.doesNotMatch(els.bizVendors.innerHTML,/\+ ادائیگی/);ctx.bdVendorPaymentSave(form(1));assert.equal(data.business.entries.length,3);
console.log('PASS: 905-500=405; original purchase, worker and costs unchanged; date, separate persisted row, stale submit, repeat cancellation, invalid amount, failed save and historical period guards.');
