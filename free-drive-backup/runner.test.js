'use strict';
const test=require('node:test'),a=require('node:assert/strict'),r=require('./runner'),c=require('./core');
const env={BURAQ_BACKUP_ENABLED:'true',BURAQ_PRIVATE_REPO_ID:'42',GITHUB_REPOSITORY_ID:'42',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',BURAQ_WIF_PROVIDER:'projects/123/locations/global/workloadIdentityPools/test-pool/providers/test-provider',BURAQ_READ_SERVICE_ACCOUNT:'reader@dummy-project.iam.gserviceaccount.com',BURAQ_FIREBASE_PROJECT:'dummy-project',BURAQ_OWNER_UID:'dummy-owner',BURAQ_GOOGLE_SUBJECT:'12345',BURAQ_DRIVE_CLIENT_ID:'fake.apps.googleusercontent.com',BURAQ_DRIVE_CLIENT_SECRET:'fake',BURAQ_DRIVE_REFRESH_TOKEN:'fake-refresh',ACTIONS_ID_TOKEN_REQUEST_URL:'https://pipelines.actions.githubusercontent.com/idtoken',ACTIONS_ID_TOKEN_REQUEST_TOKEN:'fake-request',GITHUB_EVENT_PATH:'mock'};
const privateEvent=()=>({repository:{id:42,private:true}});
const day=()=>new Date('2026-12-28T21:05:00Z');
const rev='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const name='projects/dummy-project/databases/(default)/documents/buraqAccounts/dummy-owner';
const raw=JSON.stringify({'quotation_manager_v1':JSON.stringify({workers:[{name:'TEST'}],projects:[],attendance:[],business:{entries:[{amount:905}]}}),'quotation_calc_state_v1':'{"fields":[]}', 'vehicle_calc_v1':null,'vehicle_trip_logs_v1':'[]','buraq_stock_entries_v1':'[]','buraq_tax_rate_v1':'15'});
const chunks=[raw.slice(0,50),raw.slice(50)], hash=c.sha(raw);
const backupName='BuraqDecor-free-2026-12-29-'+rev+'.json';
const reply=(x,status=200)=>new Response(JSON.stringify(x),{status});
function fixture(opt={}){
 let calls=[],reads=0,uploads=0,saved=null,refresh=0;
 const fetcher=async(url,o={})=>{
  calls.push({url,method:o.method||'GET'});
  const u=new URL(url),host=u.hostname;
  const token=o.headers?.Authorization;
  a.equal(o.redirect,'error');
  if(host==='oauth2.googleapis.com'){
   refresh++;a.equal(o.body.get('refresh_token'),'fake-refresh');
   return opt.revoked?reply({error:'invalid_grant'},400):reply({access_token:'drive-'+refresh,token_type:'Bearer',scope:c.SCOPES.join(' ')});
  }
  if(host==='openidconnect.googleapis.com')return reply({sub:opt.wrong?'999':'12345',email_verified:true});
  if(host.endsWith('.actions.githubusercontent.com')){a.equal(token,'Bearer fake-request');a.equal(u.searchParams.get('audience'),'https://iam.googleapis.com/'+env.BURAQ_WIF_PROVIDER);return reply({value:'fake-oidc'});}
  if(host==='sts.googleapis.com'){a.equal(JSON.parse(o.body).audience,'//iam.googleapis.com/'+env.BURAQ_WIF_PROVIDER);return reply({access_token:'fake-sts'});}
  if(host==='iamcredentials.googleapis.com'){a.equal(token,'Bearer fake-sts');a.deepEqual(JSON.parse(o.body).scope,['https://www.googleapis.com/auth/datastore']);return reply({accessToken:'fake-read'});}
  if(host==='firestore.googleapis.com'){
   a.equal(token,'Bearer fake-read');
   if(u.pathname.endsWith(':batchGet')){
    a.equal(o.method,'POST');const names=JSON.parse(o.body).documents;
    a.deepEqual(names,chunks.map((_,i)=>name+'/versions/'+rev+'/chunks/'+i));
    return reply(names.map((n,i)=>({found:{name:n,fields:{text:{stringValue:chunks[i]}}}})).filter((_,i)=>!opt.missing||i===0).reverse());
   }
   a.equal(o.method,undefined);a.equal(u.pathname,'/v1/'+name);reads++;
   return reply({name,fields:{schema:{integerValue:'1'},revision:{stringValue:rev},count:{integerValue:'2'},hash:{stringValue:opt.changed&&reads%2===0?'b'.repeat(64):hash},updatedAt:{timestampValue:'2026-12-28T00:00:00Z'}}});
  }
  a.equal(host,'www.googleapis.com');
  a.match(token,/^Bearer drive-\d+$/);
  if(u.pathname==='/drive/v3/files'){
   if(opt.unauthorized&&refresh===1)return reply({},401);
   return reply({files:opt.duplicate?[{id:'1',name:backupName},{id:'2',name:backupName}]:saved?[{id:'new-id',name:backupName}]:[]});
  }
  if(u.pathname.endsWith('/generateIds'))return reply({ids:['new-id']});
  if(u.pathname==='/upload/drive/v3/files'){
   uploads++;a.equal(o.method,'POST');
   const parts=o.body.split('\r\n');const metadata=JSON.parse(parts[3]);saved=parts[7];
   a.equal(metadata.id,'new-id');a.equal(metadata.name,backupName);a.equal(metadata.appProperties.buraqBackupKey.length,64);
   const p=JSON.parse(saved);a.equal(p.db.business.entries[0].amount,905);a.equal(p.taxRate,'15');
   a.equal(p.firebaseSnapshot.hash,hash);
   return reply({id:'new-id',name:backupName});
  }
  if(u.pathname==='/drive/v3/files/new-id'&&u.searchParams.get('alt')==='media')return new Response(opt.corrupt?'wrong':saved);
  throw Error('unexpected mock request');
 };
 return {fetcher,calls,get uploads(){return uploads},get refresh(){return refresh}};
}
const run=(f,e=env,ev=privateEvent)=>r.run(e,f.fetcher,day,ev);
test('default disabled: no network, no secret access required',async()=>{const f=fixture();await a.rejects(()=>run(f,{}),{code:'disabled'});a.equal(f.calls.length,0);});
test('public repo and wrong repository ID blocked with no network',async()=>{const f=fixture();await a.rejects(()=>run(f,env,()=>({repository:{id:42,private:false}})),{code:'unsafe-runner'});await a.rejects(()=>run(f,{...env,GITHUB_REPOSITORY_ID:'999'}),{code:'unsafe-runner'});a.equal(f.calls.length,0);});
test('branch and pull request denied with no network',async()=>{const f=fixture();await a.rejects(()=>run(f,{...env,GITHUB_REF:'refs/heads/other'}),{code:'unsafe-runner'});await a.rejects(()=>run(f,{...env,GITHUB_EVENT_NAME:'pull_request'}),{code:'unsafe-runner'});a.equal(f.calls.length,0);});
test('wrong Google identity stops before Firestore reads or writes',async()=>{const f=fixture({wrong:true});await a.rejects(()=>run(f),{code:'wrong-google-account'});a.equal(f.calls.length,2);});
test('revoked token stops before reading or saving',async()=>{const f=fixture({revoked:true});await a.rejects(()=>run(f),{code:'reauthorization-required'});a.equal(f.calls.length,1);});
test('full synthetic backup read, verifies exact Drive bytes, retry skips duplicate write',async()=>{const f=fixture();a.equal(await run(f),'verified');a.equal(await run(f),'already-verified');a.equal(f.uploads,1);a.ok(f.calls.filter(x=>x.url.includes('firestore.googleapis.com')).every(x=>x.method==='GET'||x.url.endsWith(':batchGet')));});
test('401 renews access token without new consent',async()=>{const f=fixture({unauthorized:true});a.equal(await run(f),'verified');a.equal(f.refresh,2);});
test('missing chunk and changed source prevent all Drive writes',async()=>{for(const [opt,code] of [[{missing:true},'missing-cloud-chunk'],[{changed:true},'cloud-changed']]){const f=fixture(opt);await a.rejects(()=>run(f),{code});a.equal(f.uploads,0);}});
test('duplicate marked backups: refuse new writes and do not delete',async()=>{const f=fixture({duplicate:true});await a.rejects(()=>run(f),{code:'duplicate-backup'});a.equal(f.uploads,0);});
test('corrupt returned Drive content fails verification',async()=>{const f=fixture({corrupt:true});await a.rejects(()=>run(f),{code:'drive-readback-mismatch'});a.equal(f.uploads,1);});
test('OIDC request does not send bearer credentials to unexpected origin',async()=>{const f=fixture();await a.rejects(()=>r.firebaseToken(r.config(env),{...env,ACTIONS_ID_TOKEN_REQUEST_URL:'https://evil.test/idtoken'},f.fetcher),{code:'auth-failed'});a.equal(f.calls.length,0);});
