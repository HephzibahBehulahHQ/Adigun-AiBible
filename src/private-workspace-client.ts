import {privateOwnerIdentity,privateOwnerVersion} from './private-owner.ts';

const pending=new Set<AbortController>();
if(typeof document!=='undefined')document.addEventListener('aibible:private-suspended',()=>{for(const request of pending)request.abort();pending.clear()});
export async function privateRequest(path:string,method='GET',body?:unknown){
 if(!/^\/api\/(?:private\/status|account\/profile|projects(?:\/[a-f0-9-]{36})?)$/.test(path))throw Error('Invalid private operation.');
 const actor=privateOwnerIdentity();if(!actor)throw Error('Sign in to use your private account workspace.');
 const check=()=>{const current=privateOwnerIdentity();if(!current||privateOwnerVersion()!==actor.version||current.userID!==actor.userID||current.identityEpoch!==actor.identityEpoch)throw Error('Account changed. Reopen this workspace.')};
 const controller=new AbortController();pending.add(controller);
 try{check();const response=await fetch(path,{method,signal:controller.signal,cache:'no-store',headers:{'X-HB-Owner':actor.userID,'X-HB-Session':actor.identityEpoch,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});check();const result=await response.json();check();if(!response.ok)throw Error(result.error||'workspace-unavailable');if(result.userID!==actor.userID||result.identityEpoch!==actor.identityEpoch)throw Error('Account changed. Reopen this workspace.');return result}finally{pending.delete(controller)}
}
