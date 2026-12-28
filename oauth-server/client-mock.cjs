const vm=require('node:vm'),assert=require('node:assert/strict');
let refreshes=0,uploads=0,popups=0,verified=0,hidden=null,visible=null,first401=true;
const payload={db:{workers:[{id:'test-only'}],projects:[],attendance:[]}};
const map=new Map([['buraq_drive_auto','1']]);const els={};
const context={console,Date,Intl,URL,JSON,crypto:require('node:crypto').webcrypto,localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)},navigator:{onLine:true},document:{addEventListener(){},createElement:()=>({})},setInterval(){},$:k=>els[k]??=( {value:'test.apps.googleusercontent.com',appendChild(){}} ),STORE:'data',buildBackupPayload:()=>payload,confirm:()=>{throw Error('unexpected confirm')},window:{bdDriveFirebaseSession:()=>({uid:'test',idToken:async()=> 'firebase-test'}),google:{accounts:{oauth2:{initTokenClient(){popups++;throw Error('popup')}}}}}};
const response=(status,data)=>({ok:status>=200&&status<300,status,json:async()=>data,text:async()=>typeof data==='string'?data:JSON.stringify(data)});
context.fetch=async(url,opt)=>{
 if(url==='https://broker.test'){refreshes++;return response(200,{access_token:'access-'+refreshes,expires_in:3600,scope:'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/drive.file'});}
 if(first401){first401=false;return response(401,{});}
 assert.equal(opt.headers.Authorization,'Bearer access-'+refreshes);
 if(url.includes('spaces=appDataFolder'))return response(200,{files:hidden?[hidden]:[]});
 if(url.includes('/upload/')){uploads++;const name=opt.body.includes('BuraqDecor-backup.json')?'BuraqDecor-backup.json':'BuraqDecor-backup-'+new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'})+'.json';const record={id:'f'+uploads,name,modifiedTime:new Date().toISOString()};if(name==='BuraqDecor-backup.json')hidden=record;else visible=record;return response(200,record);}
 if(url.includes('alt=media')){verified++;return response(200,JSON.stringify(payload));}
 throw Error('unexpected '+url);
};
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const frag=html.slice(html.indexOf('let googleDriveToken='),html.indexOf('function googleAccountSetup'));
const auto=html.slice(html.indexOf('let driveBusy=false,driveAutoBlocked=false;'),html.indexOf('setInterval(driveAutoTick,5000)'));
const code=(frag+auto).replace("const DRIVE_OAUTH_BROKER=''","const DRIVE_OAUTH_BROKER='https://broker.test'");
vm.createContext(context);vm.runInContext(code,context);
(async()=>{vm.runInContext("driveBrokerOwner='test';googleDriveToken='expired';driveExpiry=1;driveVisibleScope=true;driveAutoTick()",context);for(let i=0;i<50&&vm.runInContext('driveBusy',context);i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(vm.runInContext('driveBusy',context),false);assert.equal(refreshes,2);assert.equal(uploads,2);assert.equal(verified,1);assert.equal(popups,0);assert.equal(JSON.parse(map.get('buraq_drive_visible_v2')).verified,true);assert.ok(map.get('buraq_drive_last'));console.log('PASS: expired token + Drive 401 -> refresh twice, hidden + visible backup, read-back verified, zero popups');})().catch(e=>{console.error(e);process.exitCode=1});
