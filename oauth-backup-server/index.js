'use strict';
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineString, defineSecret } = require('firebase-functions/params');
const core = require('./core');
initializeApp();
const db=getFirestore();
const owner=defineString('BURAQ_BACKUP_OWNER_UID');
const client=defineString('BURAQ_BACKUP_CLIENT_ID');
const redirect=defineString('BURAQ_BACKUP_REDIRECT_URI');
const enabled=defineString('BURAQ_BACKUP_ENABLED',{default:'false'});
const clientSecret=defineSecret('BURAQ_BACKUP_CLIENT_SECRET');
const encryptionKey=defineSecret('BURAQ_BACKUP_ENCRYPTION_KEY');
const ORIGIN='https://easycom70008-ui.github.io';
const options={region:'us-central1',minInstances:0,maxInstances:1,concurrency:1,timeoutSeconds:120};
const secrets=[clientSecret,encryptionKey];
const privateRef=uid=>db.collection('buraqOAuthBackupPrivateV1').doc(uid);
const safeCodes=new Set(['reauthorization-required','drive-scope-missing','google-identity-failed','google-identity-unverified','invalid-cloud-head','missing-cloud-chunk','cloud-hash-mismatch','invalid-cloud-format','invalid-business-record','invalid-account-record','invalid-cloud-date','drive-id-failed','drive-upload-failed','drive-upload-identity-mismatch','drive-readback-mismatch','drive-auth-failed','oauth-token-failed','invalid-token-response','not-owner','state-invalid','wrong-google-account','refresh-token-missing','cloud-changed','not-connected','invalid-config']);
const codeOf=e=>safeCodes.has(e?.code)?e.code:'backup-failed';
function config() {
  const clientId=client.value(), redirectUri=redirect.value();
  let u; try{u=new URL(redirectUri);}catch{core.fail('invalid-config');}
  if(!clientId.endsWith('.apps.googleusercontent.com')||u.protocol!=='https:'||u.search||u.hash||!owner.value()||owner.value().includes('/'))core.fail('invalid-config');
  return {clientId,redirectUri,clientSecret:clientSecret.value()};
}
function authorized(req) {
  try{core.requireOwner(req.auth?.uid,req.auth?.token?.firebase?.sign_in_provider,owner.value());}
  catch{throw new HttpsError('permission-denied','Not the configured owner.');}
  return req.auth.uid;
}
async function linkedGoogleSubject(uid) {
  const user=await getAuth().getUser(uid);
  const provider=user.providerData.find(p=>p.providerId==='google.com');
  if(!provider?.uid || user.disabled) core.fail('not-owner');
  return provider.uid;
}
// No token or business data is ever returned to the browser.
exports.buraqDriveConnect=onCall({...options,secrets,cors:[ORIGIN]},async req=>{
  const uid=authorized(req);
  try{
    const c=config(), subject=await linkedGoogleSubject(uid);
    const state=core.random(), verifier=core.random();
    await privateRef(uid).set({pending:{stateHash:core.sha(state),verifier:core.seal(verifier,encryptionKey.value(),uid+':pkce'),subject,expiresAt:Date.now()+10*60*1000}},{merge:true});
    return {authorizationUrl:core.oauthUrl(c,state,verifier)};
  }catch(e){throw new HttpsError('failed-precondition',codeOf(e));}
});
exports.buraqDriveCallback=onRequest({...options,secrets,invoker:'public'},async(req,res)=>{
  res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"});
  const finish=(status,message)=>res.status(status).type('text/plain').send(message);
  if(req.method!=='GET')return finish(405,'Method not allowed.');
  if(req.query.error)return finish(400,'Google permission was not granted. Existing backup connection was not changed.');
  const {state,code}=req.query;
  if(typeof state!=='string'||! /^[A-Za-z0-9_-]{43}$/.test(state)||typeof code!=='string'||code.length>4096)return finish(400,'Invalid OAuth response.');
  try{
    const uid=owner.value(), ref=privateRef(uid), c=config();
    const pending=await db.runTransaction(async tx=>{
      const doc=await tx.get(ref), p=doc.data()?.pending;
      if(!p||p.expiresAt<Date.now()||p.stateHash!==core.sha(state))core.fail('state-invalid');
      tx.update(ref,{pending:FieldValue.delete()});return p;
    });
    const verifier=core.unseal(pending.verifier,encryptionKey.value(),uid+':pkce');
    const token=await core.tokenRequest({grant_type:'authorization_code',code,redirect_uri:c.redirectUri,code_verifier:verifier},c);
    const sub=await core.googleIdentity(token.access_token);
    if(sub!==pending.subject||sub!==await linkedGoogleSubject(uid))core.fail('wrong-google-account');
    if(!token.refresh_token)core.fail('refresh-token-missing');
    // Only replace after complete consent and verified identity. Never revoke old tokens automatically.
    await ref.set({credential:{sealed:core.seal(token.refresh_token,encryptionKey.value(),uid+':refresh'),subject:sub,clientId:c.clientId},connection:'connected',connectedAt:FieldValue.serverTimestamp()},{merge:true});
    return finish(200,'Google Drive connected securely. You can close this page.');
  }catch(e){return finish(400,'Connection not changed: '+codeOf(e));}
});
exports.buraqDriveStatus=onCall({...options,cors:[ORIGIN]},async req=>{
  const uid=authorized(req);
  const d=(await privateRef(uid).get()).data()||{};
  const last=d.lastVerified;
  return {connected:d.connection==='connected',enabled:enabled.value()==='true',lastVerified:last?{name:last.name,id:last.id,at:last.at?.toDate?.().toISOString()||null}:null,lastResult:d.lastResult||null};
});
async function readSnapshot(uid) {
  const ref=db.collection('buraqAccounts').doc(uid);
  const h=(await ref.get()).data();core.validateHead(h);
  const refs=Array.from({length:h.count},(_,i)=>ref.collection('versions').doc(h.revision).collection('chunks').doc(String(i)));
  const parts=await db.getAll(...refs);
  const payload=core.parseSnapshot(h,parts.map(p=>p.data()?.text));
  const latest=(await ref.get()).data();
  if(latest?.revision!==h.revision||latest?.hash!==h.hash)core.fail('cloud-changed');
  return {h,payload};
}
exports.buraqDriveDaily=onSchedule({...options,secrets,schedule:'5 0 * * *',timeZone:'Asia/Riyadh',retryCount:0,timeoutSeconds:300},async()=>{
  if(enabled.value()!=='true')return;
  const uid=owner.value(), ref=privateRef(uid);
  try{
    const c=config(), credential=(await ref.get()).data()?.credential;
    if(!credential||credential.clientId!==c.clientId||credential.subject!==await linkedGoogleSubject(uid))core.fail('not-connected');
    const {h,payload}=await readSnapshot(uid);
    const drive=core.makeDrive({refreshToken:core.unseal(credential.sealed,encryptionKey.value(),uid+':refresh'),config:c});
    const day=core.saudiDay(new Date());
    const name='BuraqDecor-server-'+day+'-'+h.revision+'.json';
    const job=ref.collection('uploads').doc(day+'_'+h.revision);
    let record=(await job.get()).data();
    if(!record){
      const id=await core.generateId(drive);
      record=await db.runTransaction(async tx=>{
        const current=(await tx.get(job)).data();
        if(current)return current;
        const next={id,name,hash:core.sha(payload)};tx.create(job,next);return next;
      });
    }
    if(record.hash!==core.sha(payload)||record.name!==name)core.fail('cloud-hash-mismatch');
    const result=await core.uploadVerified(drive,record.id,name,payload);
    await ref.set({lastVerified:{...result,at:FieldValue.serverTimestamp()},lastResult:'verified'},{merge:true});
  }catch(e){
    const result=codeOf(e);
    await ref.set({lastResult:result,...(result==='reauthorization-required'?{connection:'reauthorization-required'}:{})},{merge:true});
    // Only a sanitized error code reaches Cloud Logging; no tokens or records.
    throw new Error(result);
  }
});
