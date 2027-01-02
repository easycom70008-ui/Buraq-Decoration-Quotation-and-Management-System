'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {getSample,makeRequest,validate,parseResponse,scan}=require('./scan.cjs');
const envelope=raw=>({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify(raw)}]}]});
const valid=id=>{const {amount,currency,date,party}=getSample(id);return {amount,currency,date,party};};
test('only synthetic allowed; request contains fixed PNG and no address or account input',()=>{
 for(const id of ['bill','receipt']) {
 const r=makeRequest(id);assert.equal(r.store,false);assert.equal(r.input[1].mime_type,'image/png');assert.equal(Buffer.from(r.input[1].data,'base64').subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 }assert.throws(()=>makeRequest('private.png'));assert.throws(()=>makeRequest('__proto__'));
});
test('both samples: correct results under simulated Gemini response',async()=>{
 for(const id of ['bill','receipt']) {
   let calls=0;const result=await scan(id,{key:'mock-not-a-real-key',fetchImpl:async(url,options)=>{
    calls++;assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/interactions');assert.equal(options.redirect,'error');assert.equal(JSON.parse(options.body).input[1].data,getSample(id).png);
    return {ok:true,json:async()=>envelope(valid(id))};
   }});assert.deepEqual(result,valid(id));assert.equal(calls,1);
 }
});
test('currency, amount, date, ambiguous or extra fields rejected',()=>{
 const value=valid('bill');
 for(const changes of [{currency:'USD'},{currency:''},{amount:'-5'},{amount:'abc'},{amount:'0'},{amount:'5.123'},{date:'2027-02-30'},{party:''},{reference:'private'}])assert.throws(()=>validate({...value,...changes}));
 assert.throws(()=>parseResponse({status:'failed',steps:[]}));
 assert.throws(()=>parseResponse({status:'completed',steps:[]}));
});
test('wrong extraction and quota issue fail closed without retry',async()=>{
 let count=0;await assert.rejects(scan('bill',{key:'mock',fetchImpl:async()=>{count++;return {ok:true,json:async()=>envelope({...valid('bill'),amount:'250'})}}}),/did not exactly match/);
 await assert.rejects(scan('bill',{key:'mock',fetchImpl:async()=>{count++;return {ok:false,status:429}}}),/429/);
 assert.equal(count,2);
});
test('no key or arbitrary file means no request',async()=>{
 let calls=0;const f=async()=>{calls++;throw Error('unexpected')};
 await assert.rejects(scan('bill',{fetchImpl:f}));await assert.rejects(scan('private',{key:'mock',fetchImpl:f}));assert.equal(calls,0);
});
