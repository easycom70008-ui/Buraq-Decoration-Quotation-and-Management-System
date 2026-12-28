'use strict';
const c = require('./core');
const fs = require('node:fs');
const FIRESTORE='https://firestore.googleapis.com/v1/';
const DRIVE='https://www.googleapis.com/drive/v3/files';
const DATASTORE='https://www.googleapis.com/auth/datastore';
const fail=c.fail;
const safe=new Set(['disabled','invalid-config','unsafe-runner','auth-failed','read-failed','invalid-response','cloud-changed','missing-cloud-chunk','invalid-cloud-head','cloud-hash-mismatch','invalid-cloud-format','invalid-business-record','invalid-account-record','invalid-cloud-date','reauthorization-required','oauth-token-failed','drive-scope-missing','invalid-token-response','drive-auth-failed','wrong-google-account','drive-list-failed','duplicate-backup','drive-id-failed','drive-upload-failed','drive-readback-mismatch','drive-upload-identity-mismatch','invalid-drive-id']);
function config(env) {
  if(env.BURAQ_BACKUP_ENABLED!=='true')fail('disabled');
  const {BURAQ_PRIVATE_REPO_ID:repo,GITHUB_REPOSITORY_ID:id,GITHUB_REF:ref,GITHUB_EVENT_NAME:event,BURAQ_WIF_PROVIDER:provider,BURAQ_READ_SERVICE_ACCOUNT:account,BURAQ_FIREBASE_PROJECT:project,BURAQ_OWNER_UID:uid,BURAQ_GOOGLE_SUBJECT:subject,BURAQ_DRIVE_CLIENT_ID:clientId,BURAQ_DRIVE_CLIENT_SECRET:clientSecret,BURAQ_DRIVE_REFRESH_TOKEN:refreshToken}=env;
  if(!/^\d+$/.test(repo||'')||repo!==id||ref!=='refs/heads/main'||!['schedule','workflow_dispatch'].includes(event))fail('unsafe-runner');
  if(!/^projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/.test(provider||'')||
     !/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(account||'')||
     !/^[a-z][a-z0-9-]{4,29}$/.test(project||'')||
     !/^[A-Za-z0-9_-]{1,128}$/.test(uid||'')||!/^\d{1,64}$/.test(subject||'')||
     !/^[A-Za-z0-9.-]+\.apps\.googleusercontent\.com$/.test(clientId||'')||
     !clientSecret||!refreshToken)fail('invalid-config');
  return {provider,account,project,uid,subject,clientId,clientSecret,refreshToken,repo};
}
async function json(fetcher,url,options={},error='invalid-response'){
  const r=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(60000)});
  if(!r.ok)fail(error);
  try{return await r.json();}catch{fail('invalid-response');}
}
function post(obj,token){
  return {method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(obj)};
}
async function firebaseToken(cfg,env,fetcher=fetch){
  let u;try{u=new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL)}catch{fail('auth-failed')}
  if(u.protocol!=='https:'||!u.hostname.endsWith('.actions.githubusercontent.com')||u.port||u.username||u.password||!env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)fail('auth-failed');
  u.searchParams.set('audience','https://iam.googleapis.com/'+cfg.provider);
  const oidc=await json(fetcher,u.toString(),{headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}},'auth-failed');
  if(typeof oidc.value!=='string'||!oidc.value)fail('auth-failed');
  const federated=await json(fetcher,'https://sts.googleapis.com/v1/token',post({
    audience:'//iam.googleapis.com/'+cfg.provider,grantType:'urn:ietf:params:oauth:grant-type:token-exchange',
    requestedTokenType:'urn:ietf:params:oauth:token-type:access_token',scope:'https://www.googleapis.com/auth/cloud-platform',
    subjectTokenType:'urn:ietf:params:oauth:token-type:jwt',subjectToken:oidc.value
  }),'auth-failed');
  if(typeof federated.access_token!=='string'||!federated.access_token)fail('auth-failed');
  const result=await json(fetcher,'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+encodeURIComponent(cfg.account)+':generateAccessToken',post({scope:[DATASTORE],lifetime:'600s'},federated.access_token),'auth-failed');
  if(typeof result.accessToken!=='string'||!result.accessToken)fail('auth-failed');
  return result.accessToken;
}
function decodeHead(doc,name){
  const f=doc?.fields;
  if(doc?.name!==name||!f||!/^\d+$/.test(f.schema?.integerValue||'')||!/^\d+$/.test(f.count?.integerValue||''))fail('invalid-cloud-head');
  const stamp=f.updatedAt?.timestampValue;
  const h={schema:Number(f.schema.integerValue),revision:f.revision?.stringValue,count:Number(f.count.integerValue),hash:f.hash?.stringValue,updatedAt:{toDate:()=>new Date(stamp)}};
  c.validateHead(h);
  if(typeof stamp!=='string'||!Number.isFinite(Date.parse(stamp)))fail('invalid-cloud-date');
  return h;
}
async function readSnapshot(cfg,token,fetcher=fetch) {
  const root='projects/'+cfg.project+'/databases/(default)/documents';
  const name=root+'/buraqAccounts/'+cfg.uid;
  const headers={Authorization:'Bearer '+token};
  const getHead=async()=>decodeHead(await json(fetcher,FIRESTORE+name,{headers},'read-failed'),name);
  const h=await getHead();
  const names=Array.from({length:h.count},(_,i)=>name+'/versions/'+h.revision+'/chunks/'+i);
  // Firestore batchGet POST is a read operation; only exact requested document paths are accepted.
  const results=await json(fetcher,FIRESTORE+root+':batchGet',post({documents:names},token),'read-failed');
  const rows=Array.isArray(results)?results:[results], byName=new Map(), expected=new Set(names);
  for(const row of rows){
    const doc=row?.found;
    if(!doc||!expected.has(doc.name)||byName.has(doc.name)||typeof doc.fields?.text?.stringValue!=='string')fail('missing-cloud-chunk');
    byName.set(doc.name,doc.fields.text.stringValue);
  }
  const payload=c.parseSnapshot(h,names.map(n=>byName.get(n)));
  const latest=await getHead();
  if(latest.revision!==h.revision||latest.hash!==h.hash||latest.count!==h.count||latest.updatedAt.toDate().getTime()!==h.updatedAt.toDate().getTime())fail('cloud-changed');
  return {h,payload};
}
async function findBackup(drive,key,name){
  const q="trashed = false and appProperties has { key='buraqBackupKey' and value='"+key+"' }";
  const matches=[];let page;
  for(let i=0;i<20;i++){
    const p=new URLSearchParams({q,spaces:'drive',fields:'nextPageToken,incompleteSearch,files(id,name)',pageSize:'100',...(page?{pageToken:page}:{})});
    const r=await drive.request(DRIVE+'?'+p);
    if(!r.ok)fail('drive-list-failed');
    const body=await r.json();
    if(body.incompleteSearch||!Array.isArray(body.files))fail('drive-list-failed');
    matches.push(...body.files);
    if(matches.length>1)fail('duplicate-backup');
    page=body.nextPageToken;
    if(!page)break;
    if(i===19)fail('drive-list-failed');
  }
  if(matches.length){
    if(matches[0].name!==name||typeof matches[0].id!=='string'||!matches[0].id)fail('drive-upload-identity-mismatch');
    return matches[0].id;
  }
}
async function verifiedBackup(drive,h,payload,day) {
  const key=c.sha('buraq-free-v1|'+day+'|'+h.revision+'|'+h.hash);
  const name='BuraqDecor-free-'+day+'-'+h.revision+'.json';
  let id=await findBackup(drive,key,name);
  const verify=async()=>{
    const r=await drive.request(DRIVE+'/'+encodeURIComponent(id)+'?alt=media');
    if(!r.ok||await r.text()!==payload)fail('drive-readback-mismatch');
  };
  if(id){await verify();return 'already-verified';}
  id=await c.generateId(drive);
  const boundary='buraq_'+c.random();
  const meta={id,name,mimeType:'application/json',parents:['root'],appProperties:{buraqBackupKey:key}};
  const body='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+payload+'\r\n--'+boundary+'--\r\n';
  const r=await drive.request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
  if(!r.ok&&r.status!==409)fail('drive-upload-failed');
  if(r.ok){const f=await r.json();if(f.id!==id||f.name!==name)fail('drive-upload-identity-mismatch');}
  await verify();
  return 'verified';
}
async function run(env=process.env,fetcher=fetch,clock=()=>new Date(),eventReader=path=>JSON.parse(fs.readFileSync(path,'utf8'))){
  const cfg=config(env);
  let event;try{event=eventReader(env.GITHUB_EVENT_PATH);}catch{fail('unsafe-runner')}
  if(event?.repository?.private!==true||String(event.repository.id)!==cfg.repo)fail('unsafe-runner');
  // Check personal Drive identity BEFORE reading business data.
  const drive=c.makeDrive({refreshToken:cfg.refreshToken,config:cfg,fetcher});
  const r=await drive.request('https://openidconnect.googleapis.com/v1/userinfo');
  if(!r.ok)fail('wrong-google-account');
  const who=await r.json();
  if(who.sub!==cfg.subject||who.email_verified!==true)fail('wrong-google-account');
  const token=await firebaseToken(cfg,env,fetcher);
  const {h,payload}=await readSnapshot(cfg,token,fetcher);
  return verifiedBackup(drive,h,payload,c.saudiDay(clock()));
}
if(require.main===module){
  // Never output credentials, document IDs, business data, or raw API errors.
  run().then(result=>console.log('Backup: '+result)).catch(e=>{
    if(e?.code==='disabled'){console.log('Backup: disabled');return;}
    console.error('Backup: '+(safe.has(e?.code)?e.code:'backup-failed'));process.exitCode=1;
  });
}
module.exports={config,decodeHead,firebaseToken,readSnapshot,findBackup,verifiedBackup,run};
