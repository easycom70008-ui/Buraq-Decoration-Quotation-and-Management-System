'use strict';
const {onRequest}=require('firebase-functions/v2/https');
const {defineSecret,defineString}=require('firebase-functions/params');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore}=require('firebase-admin/firestore');
const {makeBroker,OAuthError}=require('./oauth-core');
initializeApp();
const clientId=defineString('DRIVE_OAUTH_CLIENT_ID');
const secret=defineSecret('DRIVE_OAUTH_CLIENT_SECRET');
const encryption=defineSecret('DRIVE_OAUTH_ENCRYPTION_KEY');
const origin='https://easycom70008-ui.github.io';
const ref=uid=>getFirestore().collection('buraqDriveOAuthPrivate').doc(uid);
const store={
  async get(uid){return (await ref(uid).get()).data();},
  async put(uid,record){await ref(uid).set(record);},
  async rotate(uid,expected,record){await getFirestore().runTransaction(async tx=>{const doc=await tx.get(ref(uid));if(doc.data()?.cipher===expected)tx.set(ref(uid),record);});}
};
exports.driveOAuth=onRequest({region:'us-central1',secrets:[secret,encryption],maxInstances:2,timeoutSeconds:40},async(req,res)=>{
  res.set('Cache-Control','no-store');
  if(req.get('Origin')!==origin)return res.status(403).json({error:'forbidden'});
  res.set('Access-Control-Allow-Origin',origin);res.set('Vary','Origin');
  if(req.method==='OPTIONS'){res.set('Access-Control-Allow-Methods','POST');res.set('Access-Control-Allow-Headers','Authorization, Content-Type, X-Requested-With');return res.status(204).end();}
  if(req.method!=='POST'||req.get('X-Requested-With')!=='XmlHttpRequest'||!req.is('application/json'))return res.status(403).json({error:'forbidden'});
  const bearer=/^Bearer ([^\s]+)$/.exec(req.get('Authorization')||'');
  if(!bearer)return res.status(401).json({error:'firebase_login_required'});
  let identity;
  try{
    const decoded=await getAuth().verifyIdToken(bearer[1],true);
    const sub=decoded.firebase?.identities?.['google.com']?.[0];
    if(decoded.firebase?.sign_in_provider!=='google.com'||typeof sub!=='string')throw Error();
    identity={uid:decoded.uid,sub};
  }catch{return res.status(401).json({error:'firebase_login_required'});}
  try{
    const broker=makeBroker({clientId:clientId.value(),clientSecret:secret.value(),key:Buffer.from(encryption.value(),'base64'),origin,store});
    const action=req.body?.action;
    if(action!=='link'&&action!=='refresh')return res.status(400).json({error:'invalid_action'});
    return res.json(await (action==='link'?broker.link(identity,req.body.code):broker.refresh(identity)));
  }catch(e){
    // Never log OAuth codes, tokens, Google response bodies, or authorization headers.
    return res.status(e instanceof OAuthError?e.status:500).json({error:e instanceof OAuthError?e.code:'temporarily_unavailable'});
  }
});
