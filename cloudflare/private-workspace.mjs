import {verifiedProductSession} from './account.mjs';
import {validateNamedStudyDocument} from '../src/named-study-document.ts';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Cloudflare-CDN-Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function validAvatar(value){
 if(typeof value!=='string'||value.length>180000||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value))return false;
 try{const source=atob(value.slice('data:image/png;base64,'.length));if(source.length<33)return false;const bytes=Uint8Array.from(source,c=>c.charCodeAt(0)),view=new DataView(bytes.buffer);return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)&&view.getUint32(8)===13&&source.slice(12,16)==='IHDR'&&view.getUint32(16)>0&&view.getUint32(16)<=128&&view.getUint32(20)>0&&view.getUint32(20)<=128}catch{return false}
}
function safeProject(value,includeDocument){
 if(!value||typeof value!=='object'||!uuid.test(value.id||'')||typeof value.title!=='string'||!value.title.trim()||value.title.length>160||!Number.isSafeInteger(value.revision)||value.revision<1||typeof value.updated_at!=='string')throw Error('invalid-provider-record');
 return{id:value.id,title:value.title,revision:value.revision,updated_at:value.updated_at,...(includeDocument?{document:validateNamedStudyDocument(value.document)}:{})};
}
function safeProfile(value){if(value===null)return null;if(!value||typeof value!=='object'||typeof value.display_name!=='string'||value.display_name.length>80||value.avatar_data!=null&&!validAvatar(value.avatar_data)||typeof value.updated_at!=='string')throw Error('invalid-provider-record');return{display_name:value.display_name,avatar_data:value.avatar_data||null,updated_at:value.updated_at}}
async function limitedJSON(request){
 const declared=request.headers.get('Content-Length');if(declared&&(!/^\d+$/.test(declared)||Number(declared)>1100000))throw Error('too-large');
 if(!request.body)throw Error('invalid-json');const reader=request.body.getReader(),parts=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>1100000){await reader.cancel();throw Error('too-large')}parts.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(total);let at=0;for(const part of parts){bytes.set(part,at);at+=part.length}
 try{return JSON.parse(new TextDecoder().decode(bytes))}catch{throw Error('invalid-json')}
}
export async function privateWorkspace(request,env){
 const url=new URL(request.url),profile=url.pathname==='/api/account/profile',status=url.pathname==='/api/private/status',match=url.pathname.match(/^\/api\/projects(?:\/([a-f0-9-]{36}))?$/i);
 if(!profile&&!status&&!match)return json({error:'not-found'},404);
 if(!['GET','POST','PATCH','DELETE'].includes(request.method))return json({error:'method-not-allowed'},405);
 if(request.method!=='GET'&&request.headers.get('Origin')!==url.origin)return json({error:'origin-not-allowed'},403);
 if(status&&request.method!=='GET'||profile&&!['GET','POST'].includes(request.method))return json({error:'method-not-allowed'},405);
 try{
  const session=env.ACCOUNT_SECRET?await verifiedProductSession(request,env):null;
  if(!session)return json({error:'sign-in-required'},401);
  // These are denial fences, never client authority: the sealed, revalidated
  // server session supplies the actual owner for every provider operation.
  if(request.headers.get('X-HB-Owner')!==session.userID||request.headers.get('X-HB-Session')!==session.identityEpoch)return json({error:'account-changed'},409);
  if(!env.ACCOUNT_LIMITER)return json({error:'workspace-unavailable'},503);
  if(!(await env.ACCOUNT_LIMITER.limit({key:'private-workspace:'+session.userID})).success)return json({error:'rate-limited'},429);
  const prefix=env.PRODUCT_ACCOUNT_PREFIX;
  if(!['adigunaibible','adigunaibible_preview'].includes(prefix))return json({error:'workspace-unavailable'},503);
  const enabled=env.PRIVATE_PROJECTS_ENABLED==='true';
  if(status&&!enabled)return json({userID:session.userID,identityEpoch:session.identityEpoch,cloudAvailable:false});
  if(!enabled)return json({error:'workspace-not-configured'},503);
  const id=match?.[1]||null;if(id&&!uuid.test(id))return json({error:'not-found'},404);
  if(!profile&&((request.method==='POST'&&id)||(['PATCH','DELETE'].includes(request.method)&&!id)))return json({error:'invalid-operation'},400);
  let body={};if(['POST','PATCH','DELETE'].includes(request.method)){
   if(!request.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'json-required'},415);
   body=await limitedJSON(request);if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'invalid-document'},400);
  }
  let operation,args={};
  if(status)operation='status';
  else if(profile){
   operation=request.method==='GET'?'profile-get':'profile-put';
   if(request.method==='POST'){
    if(Object.keys(body).some(key=>!['displayName','avatar'].includes(key))||typeof body.displayName!=='string'||body.displayName.trim().length>80||/[\u0000-\u001f]/.test(body.displayName))return json({error:'invalid-profile'},400);
    if(body.avatar!=null&&!validAvatar(body.avatar))return json({error:'invalid-avatar'},400);
    args={display_name:body.displayName.trim(),avatar_data:body.avatar||null};
   }
  }else{
   operation=request.method==='GET'?(id?'project-get':'project-list'):request.method==='POST'?'project-create':request.method==='PATCH'?'project-update':'project-delete';
   if(['POST','PATCH'].includes(request.method)){
    if(Object.keys(body).some(key=>!['title','document','expectedRevision'].includes(key))||typeof body.title!=='string'||!body.title.trim()||body.title.length>160||/[\u0000-\u001f]/.test(body.title))return json({error:'invalid-document'},400);
    let document;try{document=validateNamedStudyDocument(body.document)}catch{return json({error:'invalid-document'},400)}
    if(request.method==='PATCH'&&(!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<1))return json({error:'revision-required'},400);
    if(request.method==='POST'&&'expectedRevision'in body)return json({error:'invalid-document'},400);
    args={project_title:body.title.trim(),project_document:document,expected_revision:body.expectedRevision||null};
   }
   if(request.method==='DELETE'){
    if(Object.keys(body).some(key=>key!=='expectedRevision')||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<1)return json({error:'revision-required'},400);
    args={expected_revision:body.expectedRevision};
   }
  }
  const response=await fetch(new URL('/rest/v1/rpc/'+prefix+'_private_workspace',env.SUPABASE_URL),{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+session.accessToken,'Content-Type':'application/json'},body:JSON.stringify({operation,project_id:id,...args}),signal:AbortSignal.timeout(10000),cache:'no-store'});
  if(response.status===429){const reply=json({error:'rate-limited'},429),retry=response.headers.get('Retry-After');if(retry&&(/^(?:0|[1-9]\d{0,6})$/.test(retry)||Number.isFinite(Date.parse(retry))))reply.headers.set('Retry-After',retry);return reply}
  if(!response.ok)return json({error:[401,403].includes(response.status)?'sign-in-required':'workspace-unavailable'},[401,403].includes(response.status)?401:503);
  const result=await response.json();if(!result||typeof result!=='object'||Array.isArray(result))return json({error:'workspace-unavailable'},503);
  if(result.error)return ['revision-conflict','not-found'].includes(result.error)?json({error:result.error},result.error==='revision-conflict'?409:404):json({error:'workspace-unavailable'},503);
  if(status)return result.ready===true?json({userID:session.userID,identityEpoch:session.identityEpoch,cloudAvailable:true}):json({error:'workspace-unavailable'},503);
  const data=profile?{record:safeProfile(result.record)}:operation==='project-list'?{records:Array.isArray(result.records)?result.records.map(row=>safeProject(row,false)):(()=>{throw Error('invalid-provider-record')})()}:operation==='project-delete'?{record:{id}}:{record:safeProject(result.record,true)};
  return json({...data,userID:session.userID,identityEpoch:session.identityEpoch});
 }catch(error){return json({error:error.message==='too-large'?'too-large':error.message==='invalid-json'?'invalid-json':'workspace-unavailable'},error.message==='too-large'?413:error.message==='invalid-json'?400:503)}
}
