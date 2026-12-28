'use strict';
const crypto = require('node:crypto');
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SCOPES = ['openid','email',DRIVE_SCOPE];
const KEYS = ['quotation_manager_v1','quotation_calc_state_v1','vehicle_calc_v1','vehicle_trip_logs_v1','buraq_stock_entries_v1','buraq_tax_rate_v1'];
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const random = () => crypto.randomBytes(32).toString('base64url');
function fail(code) { const e = new Error(code); e.code = code; throw e; }
function secretKey(encoded) {
  const key = Buffer.from(encoded,'base64');
  if (key.length !== 32) fail('invalid-encryption-key');
  return key;
}
function seal(value, key, context) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm',secretKey(key),iv);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
  return [iv,cipher.getAuthTag(),body].map(x=>x.toString('base64url')).join('.');
}
function unseal(value,key,context) {
  const [iv,tag,body] = value.split('.').map(x=>Buffer.from(x,'base64url'));
  const cipher = crypto.createDecipheriv('aes-256-gcm',secretKey(key),iv);
  cipher.setAAD(Buffer.from(context)); cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(body),cipher.final()]).toString('utf8');
}
function saudiDay(date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day;
}
function validateHead(h) {
  if (!h || h.schema!==1 || !/^[a-f0-9-]{36}$/i.test(h.revision) || !Number.isInteger(h.count) || h.count<1 || h.count>100 || !/^[a-f0-9]{64}$/.test(h.hash)) fail('invalid-cloud-head');
}
function parseSnapshot(h, chunks) {
  validateHead(h);
  if (chunks.length!==h.count || chunks.some(x=>typeof x!=='string')) fail('missing-cloud-chunk');
  const raw = chunks.join('');
  if (Buffer.byteLength(raw)>5000000 || sha(raw)!==h.hash) fail('cloud-hash-mismatch');
  const x=JSON.parse(raw);
  if (!x || Array.isArray(x) || Object.keys(x).length!==KEYS.length || KEYS.some(k=>!Object.hasOwn(x,k) || (x[k]!==null && typeof x[k]!=='string'))) fail('invalid-cloud-format');
  const db=JSON.parse(x[KEYS[0]]);
  if (!db || !['workers','projects','attendance'].every(k=>Array.isArray(db[k]))) fail('invalid-business-record');
  const calc=JSON.parse(x[KEYS[1]]), vehicle=JSON.parse(x[KEYS[2]]);
  const logs=JSON.parse(x[KEYS[3]])??[], stocks=JSON.parse(x[KEYS[4]])??[];
  if (!Array.isArray(logs)||!Array.isArray(stocks)) fail('invalid-account-record');
  // Existing manual file importer accepts these fields; raw Firebase keys also retained verbatim.
  const at=h.updatedAt?.toDate?.();
  if (!(at instanceof Date) || !Number.isFinite(at.getTime())) fail('invalid-cloud-date');
  return JSON.stringify({db,calculator: Array.isArray(calc?.fields)?calc.fields:[],calculatorState:x[KEYS[1]],vehicleState:x[KEYS[2]],vehicleLogs:logs,stockEntries:stocks,taxRate:x[KEYS[5]],createdAt:at.toISOString(),appVersion:'green-central-settings',firebaseSnapshot:{revision:h.revision,hash:h.hash,keys:x}});
}
function oauthUrl(config,state,verifier) {
  const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search=new URLSearchParams({client_id:config.clientId,redirect_uri:config.redirectUri,response_type:'code',scope:SCOPES.join(' '),access_type:'offline',prompt:'consent',state,code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
  return u.toString();
}
async function tokenRequest(params,config,fetcher=fetch) {
  const res=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...params,client_id:config.clientId,client_secret:config.clientSecret}),signal:AbortSignal.timeout(20000),redirect:'error'});
  const body=await res.json();
  if (!res.ok) fail(body.error==='invalid_grant'?'reauthorization-required':'oauth-token-failed');
  if (typeof body.access_token!=='string'||!body.access_token||String(body.token_type).toLowerCase()!=='bearer') fail('invalid-token-response');
  if (body.scope && !body.scope.split(/\s+/).includes(DRIVE_SCOPE)) fail('drive-scope-missing');
  return body;
}
async function googleIdentity(token,fetcher=fetch) {
  const r=await fetcher('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000),redirect:'error'});
  if (!r.ok) fail('google-identity-failed');
  const id=await r.json();
  if (!id.sub || id.email_verified!==true) fail('google-identity-unverified');
  return id.sub;
}
function requireOwner(uid,provider,owner) {
  if (!owner || !uid || uid!==owner || provider!=='google.com') fail('not-owner');
}
function makeDrive({refreshToken,config,fetcher=fetch}) {
  let token;
  async function request(url,options={}) {
    if (!token) token=(await tokenRequest({grant_type:'refresh_token',refresh_token:refreshToken},config,fetcher)).access_token;
    for(let attempt=0;attempt<2;attempt++) {
      const r=await fetcher(url,{...options,headers:{...options.headers,Authorization:'Bearer '+token},signal:AbortSignal.timeout(60000),redirect:'error'});
      if(r.status!==401) return r;
      if(attempt===0) token=(await tokenRequest({grant_type:'refresh_token',refresh_token:refreshToken},config,fetcher)).access_token;
    }
    fail('drive-auth-failed');
  }
  return {request};
}
const api='https://www.googleapis.com/drive/v3/files';
async function generateId(drive) {
  const r=await drive.request(api+'/generateIds?count=1&space=drive&type=files');
  if(!r.ok) fail('drive-id-failed');
  const id=(await r.json()).ids?.[0];
  if(typeof id!=='string'||!id) fail('invalid-drive-id');
  return id;
}
async function uploadVerified(drive,id,name,payload) {
  const file=api+'/'+encodeURIComponent(id);
  const read=()=>drive.request(file+'?alt=media');
  let r=await read();
  if(r.status===404) {
    const boundary='buraq_'+random();
    const metadata={id,name,mimeType:'application/json',parents:['root']};
    const body='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+payload+'\r\n--'+boundary+'--\r\n';
    const saved=await drive.request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body});
    if(!saved.ok&&saved.status!==409) fail('drive-upload-failed');
    if(saved.ok) { const m=await saved.json(); if(m.id!==id||m.name!==name) fail('drive-upload-identity-mismatch'); }
    r=await read();
  }
  if(!r.ok||await r.text()!==payload) fail('drive-readback-mismatch');
  return {id,name,hash:sha(payload)};
}
module.exports={DRIVE_SCOPE,SCOPES,sha,random,fail,seal,unseal,saudiDay,validateHead,parseSnapshot,oauthUrl,tokenRequest,googleIdentity,requireOwner,makeDrive,generateId,uploadVerified};

