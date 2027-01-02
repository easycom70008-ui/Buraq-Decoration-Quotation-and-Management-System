'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const path=require('node:path');const fixtures=require('./fixtures.js');
test('demo selects both samples, displays values and closes result without network or storage',()=>{
 const ids='bill receipt sample result status preview reset amount currency date party'.split(' ');
 const elements=Object.fromEntries(ids.map(id=>[id,{hidden:false,attributes:{},listeners:{},setAttribute(k,v){this.attributes[k]=v},addEventListener(k,v){this.listeners[k]=v}}]));
 const document={getElementById(id){assert.ok(elements[id]);return elements[id];}};
 const blocked=()=>{throw Error('external request or storage access')};
 const context={document,BuraqGeminiSamples:fixtures,fetch:blocked,localStorage:new Proxy({},{get:blocked}),sessionStorage:new Proxy({},{get:blocked})};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'demo.js'),'utf8'),context);
 const click=id=>elements[id].listeners.click();
 assert.equal(elements.result.hidden,true);assert.equal(elements.sample.src,'data:image/png;base64,'+fixtures.bill.png);
 click('preview');assert.equal(elements.amount.textContent,'285.50');assert.equal(elements.result.hidden,false);
 click('receipt');assert.equal(elements.result.hidden,true);assert.equal(elements.receipt.attributes['aria-pressed'],'true');
 click('preview');assert.equal(elements.amount.textContent,'500.00');assert.equal(elements.party.textContent,'DEMO BANK');
 click('reset');assert.equal(elements.result.hidden,true);
});
