'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const c=require('./core');
const key=Buffer.alloc(32,7).toString('base64');
const config={clientId:'test.apps.googleusercontent.com',clientSecret:'fake',redirectUri:'https://example.test/callback'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
test('authenticated encryption rejects wrong account and altered ciphertext',()=>{
 const sealed=c.seal('fake-refresh',key,'owner:refresh');
 assert.equal(c.unseal(sealed,key,'owner:refresh'),'fake-refresh');
 assert.throws(()=>c.unseal(sealed,key,'other:refresh'));
 const p=sealed.split('.');p[2]=Buffer.from('tamper').toString('base64url');assert.throws(()=>c.unseal(p.join('.'),key,'owner:refresh'));
});
test('authorization requests offline access, minimal scope, PKCE and state',()=>{
 const url=new URL(c.oauthUrl(config,'state','verifier'));
 assert.equal(url.searchParams.get('access_type'),'offline');assert.equal(url.searchParams.get('state'),'state');
 assert.equal(url.searchParams.get('code_challenge_method'),'S256');assert.ok(url.searchParams.get('scope').includes(c.DRIVE_SCOPE));
 assert.ok(!url.searchParams.has('client_secret'));
});
test('only configured Google Firebase owner allowed',()=>{
 c.requireOwner('u','google.com','u');assert.throws(()=>c.requireOwner('x','google.com','u'));assert.throws(()=>c.requireOwner('u','password','u'));
});
const snapshot={'quotation_manager_v1':JSON.stringify({workers:[{name:'واجد اللہ'}],projects:[],attendance:[],business:{entries:[{amount:905}]}}),'quotation_calc_state_v1':JSON.stringify({fields:[{id:'abc',value:'7'}],rooms:[[2,3]],walls:[]}),'vehicle_calc_v1':null,'vehicle_trip_logs_v1':'[]','buraq_stock_entries_v1':'[]','buraq_tax_rate_v1':'15'};
const raw=JSON.stringify(snapshot);
const head={schema:1,revision:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',count:2,hash:c.sha(raw),updatedAt:{toDate:()=>new Date('2026-12-28T00:00:00Z')}};
test('real Firebase format converts into existing import format without losing tax or records',()=>{
 const p=JSON.parse(c.parseSnapshot(head,[raw.slice(0,90),raw.slice(90)]));
 assert.deepEqual(p.firebaseSnapshot.keys,snapshot);
 assert.equal(p.db.workers[0].name,'واجد اللہ');assert.equal(p.db.business.entries[0].amount,905);assert.equal(p.taxRate,'15');assert.equal(p.calculator[0].value,'7');
 assert.throws(()=>c.parseSnapshot(head,[raw]));assert.throws(()=>c.parseSnapshot(head,['bad',raw]));
});
test('Saudi day rolls over at midnight',()=>assert.equal(c.saudiDay(new Date('2026-12-27T21:00:00Z')),'2026-12-28'));
test('401 automatically renews token once and retries without consent',async()=>{
 let refresh=0, requests=0;
 const drive=c.makeDrive({refreshToken:'fake',config,fetcher:async(url,o)=>{
 if(url.includes('/token')){refresh++;assert.equal(o.body.get('grant_type'),'refresh_token');return json({access_token:'token'+refresh,token_type:'Bearer'});}
 requests++;assert.equal(o.headers.Authorization,'Bearer token'+refresh);return json({},requests===1?401:200);
 }});
 assert.equal((await drive.request('https://www.googleapis.com/drive/v3/files')).status,200);
 assert.equal(refresh,2);assert.equal(requests,2);
});
test('revoked refresh token reports reauthorization without Drive write',async()=>{
 const drive=c.makeDrive({refreshToken:'fake',config,fetcher:async(url)=>{assert.ok(url.includes('/token'));return json({error:'invalid_grant'},400);}});
 await assert.rejects(()=>drive.request('https://www.googleapis.com/drive/v3/files'),{code:'reauthorization-required'});
});
test('metadata upload + exact readback; retry does not overwrite',async()=>{
 let saved=false, writes=0;
 const p='{"db":{"workers":[]}}';
 const drive={request:async(url,o)=>{
 if(o?.method==='POST'){writes++;assert.match(o.body,/"id":"file-id"/);saved=true;return json({id:'file-id',name:'backup.json'});}
 return saved?new Response(p):json({},404);
 }};
 assert.equal((await c.uploadVerified(drive,'file-id','backup.json',p)).hash,c.sha(p));
 await c.uploadVerified(drive,'file-id','backup.json',p);assert.equal(writes,1);
 await assert.rejects(()=>c.uploadVerified(drive,'file-id','backup.json','changed'),{code:'drive-readback-mismatch'});assert.equal(writes,1);
});
test('failed verification is never reported as backup success',async()=>{
 const drive={request:async()=>new Response('wrong')};
 await assert.rejects(()=>c.uploadVerified(drive,'id','file','expected'),{code:'drive-readback-mismatch'});
});

