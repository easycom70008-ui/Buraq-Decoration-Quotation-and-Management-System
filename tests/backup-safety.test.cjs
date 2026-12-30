'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(process.env.BURAQ_BACKUP_TEST_SOURCE||path.join(__dirname,'..','index.html'),'utf8');
function part(a,b){let i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i);return html.slice(i,j);}
const drive=part('let googleDriveToken=null','function googleAccountSetup()');
const scheduler=part('let driveBusy=false','setInterval(driveAutoTick,5000)');
const user={permissionId:'account-a',emailAddress:'a@example.test',clientId:'client'};
const old=JSON.stringify({db:{workers:[{id:1}],projects:[],attendance:[]},vehicleLogs:[],stockEntries:[]});
const fresh=JSON.stringify({db:{workers:[{id:1},{id:2}],projects:[],attendance:[]},vehicleLogs:[],stockEntries:[],taxRate:'15'});
const empty=JSON.stringify({db:{workers:[],projects:[],attendance:[]},vehicleLogs:[],stockEntries:[]});
function sandbox({existing=true,known=true,failVisible=false,failCanonicalRead=false,race=false,payload=fresh}={}){
 const map=new Map([['buraq_drive_auto','1'],['buraq_drive_account_v1',JSON.stringify(user)],['quotation_manager_v1',payload]]);
 const files=new Map();if(existing)files.set('hidden',{id:'hidden',name:'BuraqDecor-backup.json',modifiedTime:'old',payload:old});
 if(existing&&known)map.set('buraq_drive_remote','hidden|old');
 let count=0,lists=0,uploads=[],status='',ticks=0,online={onLine:true};
 const elements=new Map(),localStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};
 const ctx=vm.createContext({localStorage,navigator:online,window:{bdFirebaseBackupAccount:{email:user.emailAddress}},document:{addEventListener(){},createElement(){return {}}},setInterval(){},setTimeout,clearTimeout,URL,Date,Intl,crypto:require('node:crypto').webcrypto,STORE:'quotation_manager_v1',$:k=>{if(!elements.has(k))elements.set(k,{textContent:'',checked:false});return elements.get(k);},console,confirm:()=>true,buildBackupPayload:()=>JSON.parse(payload),fetch:async url=>{
  if(url.includes('/about?'))return {ok:true,json:async()=>({user})};
  if(url.includes('spaces=appDataFolder')){lists++;if(race&&lists===2)files.get('hidden').modifiedTime='other';return {ok:true,json:async()=>({files:[...files.values()].filter(f=>f.name==='BuraqDecor-backup.json'&&f.id==='hidden').map(({id,name,modifiedTime})=>({id,name,modifiedTime}))})};}
  if(url.includes('alt=media')){const id=url.split('/files/')[1].split('?')[0],f=files.get(id);if(!f)throw Error('not found '+id);if((failVisible&&id.startsWith('new-')&&f.name.startsWith('BuraqDecor-backup-'))||(failCanonicalRead&&id==='hidden'&&f.modifiedTime!=='old'))return {ok:true,text:async()=> 'wrong content'};return {ok:true,text:async()=>f.payload};}
  throw Error('Unexpected network call '+url);
 },fakeUpload:async(_token,p,meta,id)=>{const key=id||((meta.parents||[]).includes('appDataFolder')?'hidden':'new-'+(++count));const f={id:key,name:meta.name,modifiedTime:'write-'+(++count),payload:p};files.set(key,f);uploads.push({id:key,patch:!!id,name:meta.name});return {id:key,name:f.name,modifiedTime:f.modifiedTime};},setStatus:x=>{status=x},user});
 vm.runInContext(drive+'\n'+scheduler,ctx);
 vm.runInContext("driveStatus=setStatus;driveUpload=fakeUpload;driveUser=user;googleDriveToken='mock';driveVisibleScope=true;driveExpiry=Date.now()+3600000;",ctx);
 return {ctx,map,files,uploads,online,run:code=>vm.runInContext(code,ctx),status:()=>status};
}
(async()=>{
 let b=sandbox();
 assert.equal(b.run('driveTokenValid()'),true);
 b.run('driveExpiry=Date.now()-1');assert.equal(b.run('driveTokenValid()'),false);
 b.run('driveExpiry=Date.now()+3600000;googleDriveToken=null');assert.equal(b.run('driveTokenValid()'),false);
 b=sandbox();b.run("window.bdFirebaseBackupAccount={email:'wrong@example.test'}");
 await b.run('googleDriveBackup(true)');assert.equal(b.uploads.length,0);
 b=sandbox();b.online.onLine=false;b.run('driveAutoTick()');assert.equal(b.uploads.length,0);
 b=sandbox({known:false});await b.run('googleDriveBackup(true)');assert.equal(b.uploads.length,0);assert.equal(b.map.get('buraq_drive_conflict_v1'),'1');assert(!b.map.has('buraq_drive_last'));
 b=sandbox({payload:empty});await b.run('googleDriveBackup(true)');assert.equal(b.uploads.length,0);assert.equal(b.files.get('hidden').payload,old);
 b=sandbox({failVisible:true});await b.run('googleDriveBackup(true)');assert.equal(b.files.get('hidden').payload,old);assert(!b.map.has('buraq_drive_last'));assert(b.map.has('buraq_drive_failure_v1'));
 b=sandbox({race:true});await b.run('googleDriveBackup(true)');assert.equal(b.files.get('hidden').payload,old);assert(!b.uploads.some(x=>x.patch));assert.equal(b.map.get('buraq_drive_conflict_v1'),'1');
 b=sandbox({failCanonicalRead:true});await b.run('googleDriveBackup(true)');assert(!b.map.has('buraq_drive_last'));assert([...b.files.values()].some(f=>f.name.startsWith('BuraqDecor-previous-')&&f.payload===old));
 b=sandbox();await b.run('googleDriveBackup(true)');assert.equal(b.files.get('hidden').payload,fresh);assert(b.map.has('buraq_drive_last'));assert.equal(JSON.parse(b.map.get('buraq_drive_visible_v2')).verified,true);assert([...b.files.values()].some(f=>f.name.startsWith('BuraqDecor-previous-')&&f.payload===old));assert(b.uploads.filter(x=>x.patch).every(x=>x.id==='hidden'));
 const first=[...b.files.keys()];await b.run('googleDriveBackup(true)');assert(first.every(id=>b.files.has(id)));assert(b.uploads.filter(x=>x.patch).every(x=>x.id==='hidden'));
 b=sandbox({existing:false});await b.run('googleDriveBackup(true)');assert.equal(b.files.get('hidden').payload,fresh);assert(b.map.has('buraq_drive_last'));
 console.log('PASS: 11 mock-only backup scenarios (expiry, absent token, mismatched account, offline, conflict, empty device, failed snapshot, changed remote, failed read-back, immutable old copies, first backup).');
})().catch(e=>{console.error(e);process.exitCode=1;});
