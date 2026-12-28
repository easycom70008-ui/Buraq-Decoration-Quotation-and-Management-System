'use strict';
const {randomBytes,createCipheriv,createDecipheriv}=require('node:crypto');
const APP='https://www.googleapis.com/auth/drive.appdata';
const FILE='https://www.googleapis.com/auth/drive.file';
const SCOPE=APP+' '+FILE+' openid';
class OAuthError extends Error { constructor(code,status=400){super(code);this.code=code;this.status=status;} }
function makeBroker({clientId,clientSecret,key,origin,fetcher=fetch,store}){
  if(!clientId||!clientSecret||!origin||!Buffer.isBuffer(key)||key.length!==32)throw new Error('Invalid OAuth server configuration');
  const aad=uid=>Buffer.from('buraq-drive-v1:'+clientId+':'+uid);
  function encrypt(uid,token){
    const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(aad(uid));
    const enc=Buffer.concat([c.update(token,'utf8'),c.final()]);
    return Buffer.concat([iv,c.getAuthTag(),enc]).toString('base64');
  }
  function decrypt(uid,encoded){
    const b=Buffer.from(encoded,'base64'),d=createDecipheriv('aes-256-gcm',key,b.subarray(0,12));
    d.setAAD(aad(uid));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8');
  }
  async function exchange(params){
    let res;
    try{res=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,...params}),signal:AbortSignal.timeout(12000)});}catch{throw new OAuthError('temporarily_unavailable',503);}
    let token;try{token=await res.json();}catch{throw new OAuthError('temporarily_unavailable',503);}
    if(!res.ok)throw new OAuthError(token.error==='invalid_grant'?'reconnect_required':'temporarily_unavailable',token.error==='invalid_grant'?409:503);
    if(typeof token.access_token!=='string'||!Number.isFinite(Number(token.expires_in))||Number(token.expires_in)<=60)throw new OAuthError('temporarily_unavailable',503);
    const scopes=new Set(String(token.scope||'').split(/\s+/));
    if((params.grant_type==='authorization_code'||token.scope)&&(!scopes.has(APP)||!scopes.has(FILE)))throw new OAuthError('missing_scope',409);
    return token;
  }
  async function assertGoogleAccount(token,sub){
    let response;try{response=await fetcher('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+token.access_token},signal:AbortSignal.timeout(10000)});}catch{throw new OAuthError('temporarily_unavailable',503);}
    if(!response.ok)throw new OAuthError('temporarily_unavailable',503);
    if((await response.json()).sub!==sub)throw new OAuthError('wrong_google_account',403);
  }
  const result=t=>({access_token:t.access_token,expires_in:Number(t.expires_in),scope:APP+' '+FILE});
  async function link(identity,code){
    if(typeof code!=='string'||!code||code.length>4096)throw new OAuthError('invalid_code');
    const t=await exchange({grant_type:'authorization_code',code,redirect_uri:origin});
    await assertGoogleAccount(t,identity.sub);
    if(!t.refresh_token)throw new OAuthError('refresh_token_missing',409);
    // Only write after both scopes and the account are verified.
    await store.put(identity.uid,{cipher:encrypt(identity.uid,t.refresh_token),sub:identity.sub,clientId});
    return result(t);
  }
  async function refresh(identity){
    const record=await store.get(identity.uid);
    if(!record||record.sub!==identity.sub||record.clientId!==clientId)throw new OAuthError('reconnect_required',409);
    const t=await exchange({grant_type:'refresh_token',refresh_token:decrypt(identity.uid,record.cipher)});
    // Preserve the old refresh token when Google does not rotate it; CAS prevents
    // an old concurrent refresh overwriting a newer explicit re-link.
    if(t.refresh_token)await store.rotate(identity.uid,record.cipher,{...record,cipher:encrypt(identity.uid,t.refresh_token)});
    return result(t);
  }
  return {link,refresh};
}
module.exports={makeBroker,OAuthError,SCOPE};
