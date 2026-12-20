// Device isolation only; server authorization always comes from verified HttpOnly sessions.
interface Result {step?:string;userID?:string;identityEpoch?:string;remainingMs?:number;localOnly?:boolean}
interface Scope {owner:string;epoch:string;current:boolean}
const pageOwner='guest-page-'+crypto.randomUUID();let scope:Scope={owner:pageOwner,epoch:pageOwner,current:true};let initialized=false,version=0,reloading=false,conflict=false,guestDirty=false,denied=false;
const transactions=new Set<IDBTransaction>();const databases=new Set<IDBDatabase>();
export function privateOwnerVersion(){return version}
export function privateOwnerIdentity(){return scope.current&&!scope.owner.startsWith('guest-page-')?{userID:scope.owner,identityEpoch:scope.epoch,version}:null}
export function privateOwnerRefreshAllowed(){return !reloading&&!conflict}
export function suspendPrivateOwner(){version++;scope.current=false;for(const transaction of transactions)try{transaction.abort()}catch{}transactions.clear();if(typeof document!=='undefined'){document.getElementById('root')?.setAttribute('data-private-owner-pending','');document.dispatchEvent?.(new Event('aibible:private-suspended'));}}
function eraseSurface(){document.getElementById('root')?.replaceChildren();for(const db of databases)db.close();databases.clear()}
const denyKey='adigunaibible:logout-deny';const denyCookie='__Host-adigunaibible-local-signout';
const peers=typeof window!=='undefined'&&typeof BroadcastChannel!=='undefined'?new BroadcastChannel('adigunaibible-owner-lifecycle'):undefined;
function heldDeny(){try{if(sessionStorage.getItem(denyKey)==='1')return true}catch{}return typeof document!=='undefined'&&typeof document.cookie==='string'&&document.cookie.split(';').some(value=>value.trim()===denyCookie+'=1')}
function retainDeny(){let durable=false;try{sessionStorage.setItem(denyKey,'1');durable=sessionStorage.getItem(denyKey)==='1'}catch{}try{document.cookie=denyCookie+'=1; Path=/; Secure; SameSite=Strict; Max-Age=31536000';durable=heldDeny()||durable}catch{}return durable}
function clearHeldDeny(){try{sessionStorage.removeItem(denyKey)}catch{}try{document.cookie=denyCookie+'=; Path=/; Secure; SameSite=Strict; Max-Age=0'}catch{}}
export function denyPrivateOwner(){denied=true;conflict=true;guestDirty=false;suspendPrivateOwner();document.dispatchEvent?.(new Event('aibible:private-signed-out'));eraseSurface();let durable=retainDeny();try{localStorage.setItem('adigunaibible:active-owner',JSON.stringify({owner:'signed-out',epoch:crypto.randomUUID()}));durable=true}catch{}try{peers?.postMessage({kind:'signed-out'})}catch{}return durable}
if(peers)peers.onmessage=event=>{if(event.data?.kind!=='signed-out')return;denied=true;conflict=true;guestDirty=false;suspendPrivateOwner();eraseSurface();retainDeny();document.dispatchEvent(new Event('aibible:owner-denied'))};
export function installPrivateOwner(result:Result,explicit=false):boolean{
 const signed=result.step==='signed-in';if(signed&&!explicit&&heldDeny()){denied=true;conflict=true;suspendPrivateOwner();eraseSurface();return false}if(signed&&(!/^[a-f0-9-]{36}$/i.test(result.userID||'')||!result.identityEpoch||!(Number(result.remainingMs)>0)))throw Error('Verified owner unavailable');
 if(!signed&&initialized&&!scope.owner.startsWith('guest-page-')&&!explicit){conflict=true;suspendPrivateOwner();return false}
 const owner=signed?result.userID!:pageOwner,epoch=signed?result.identityEpoch!:pageOwner;
 try{let previous;try{previous=JSON.parse(localStorage.getItem('adigunaibible:active-owner')||'null')}catch{}
  // A stale HTTP cookie response must not silently switch a later verified actor.
  // The marker can only deny/force a fresh interactive sign-in, never authorize APIs.
  if(signed&&!explicit&&previous&&(previous.owner!==owner||previous.epoch!==epoch)){denied=true;conflict=true;suspendPrivateOwner();eraseSurface();return false}
  if(!result.localOnly)localStorage.setItem('adigunaibible:active-owner',JSON.stringify({owner:signed?owner:'guest',epoch:signed?epoch:'guest'}));if(signed&&explicit)clearHeldDeny();
 }catch{suspendPrivateOwner();throw Error('Private browser storage unavailable')}
 const changed=denied||initialized&&(scope.owner!==owner||scope.epoch!==epoch)&&!(explicit&&signed&&scope.owner===owner);if(changed){conflict=false;guestDirty=false;reloading=true;suspendPrivateOwner();eraseSurface();location.reload();return false}
 scope={owner,epoch,current:true};initialized=true;conflict=false;document.getElementById('root')?.removeAttribute('data-private-owner-pending');document.dispatchEvent?.(new Event('aibible:private-ready'));return true;
}
export function privateKey(key:string){if(!scope.current)throw Error('Verify your account before reopening private work.');return'adigunaibible:'+scope.owner+':'+key}
export function privateDatabaseName(base:string){return privateKey(base)}
export function privateTransaction(db:IDBDatabase,stores:string|string[],mode:IDBTransactionMode='readonly',options?:IDBTransactionOptions){if(!scope.current||!db.name.startsWith('adigunaibible:'+scope.owner+':'))throw Error('Account changed. Reopen this workspace.');databases.add(db);const tx=db.transaction(stores,mode,options);transactions.add(tx);const finished=()=>transactions.delete(tx);tx.addEventListener('complete',()=>{if(mode!=='readonly'&&scope.owner.startsWith('guest-page-'))guestDirty=true;finished()},{once:true});tx.addEventListener('abort',finished,{once:true});tx.addEventListener('error',finished,{once:true});return tx}
export function privateOwnerCurrent(){return scope.current}
export function privateOwnerHasAccount(){return !scope.owner.startsWith('guest-page-')}
export function privateGuestHasDraft(){return guestDirty&&scope.owner.startsWith('guest-page-')}
export function acknowledgeGuestTransition(){guestDirty=false}
if(typeof window!=='undefined'){
 document.addEventListener('input',event=>{const target=event.target;if(target instanceof HTMLElement&&target.closest('#root')&&target.matches('textarea,[contenteditable=true],input[type=text]')&&scope.owner.startsWith('guest-page-'))guestDirty=true},true);
 window.addEventListener('beforeunload',event=>{if(privateGuestHasDraft()){event.preventDefault();event.returnValue=''}});
 addEventListener('pagehide',suspendPrivateOwner);
 window.addEventListener('storage',(event:StorageEvent)=>{if(event.key!=='adigunaibible:active-owner'||!initialized)return;let owner;try{owner=JSON.parse(event.newValue||'null')}catch{}if(owner?.owner!==(scope.owner.startsWith('guest-page-')?'guest':scope.owner)||owner?.epoch!==(scope.owner.startsWith('guest-page-')?'guest':scope.epoch)){guestDirty=false;reloading=true;suspendPrivateOwner();eraseSurface();location.reload()}});
}
