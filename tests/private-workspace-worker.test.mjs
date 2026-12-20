import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import account from '../cloudflare/account.mjs';
import {privateWorkspace} from '../cloudflare/private-workspace.mjs';
const origin='https://preview.example.test';
const ids={a:'11111111-1111-4111-8111-111111111111',b:'22222222-2222-4222-8222-222222222222'};
const env={ACCOUNT_SECRET:'private-test-only-session-key',ACCOUNT_RPC_PROOF:'test-proof',SUPABASE_URL:'https://provider.example.test',SUPABASE_PUBLISHABLE_KEY:'test-public-key',PRODUCT_ACCOUNT_PREFIX:'adigunaibible',PRIVATE_PROJECTS_ENABLED:'true',ACCOUNT_LIMITER:{limit:async()=>({success:true})}};
const native={format:'Adigun-AiBible/named-study',version:1,study:{schemaVersion:1,bookmarks:[],highlights:[],notes:[],completedSessions:[],journal:[],readingDays:[]}};
function accountPost(body,cookie=''){return account.fetch(new Request(origin+'/api/account',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)}),env)}
const cookies=response=>response.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
async function login(actor){const start=await accountPost({step:'begin',mode:'sign-in',email:actor+'@example.test',password:'Synthetic private product password'});assert.equal(start.status,200);const finish=await accountPost({step:'verify',code:'123456'},cookies(start));assert.equal(finish.status,200);return{cookie:cookies(finish),...await finish.json()}}
function request(path,actor,{method='GET',body,headers={}}={}){return new Request(origin+path,{method,headers:{Origin:origin,Cookie:actor.cookie,'X-HB-Owner':actor.userID,'X-HB-Session':actor.identityEpoch,...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})})}
function fixture(){const calls=[],projects=new Map(),profiles=new Map();let revoked=false;
 const mocked=mock.method(globalThis,'fetch',async(url,init)=>{
  const token=init?.headers?.Authorization?.replace('Bearer ','');const actor=token?.endsWith('-b')?'b':'a';
  if(url.pathname==='/auth/v1/user')return revoked?Response.json({},{status:401}):Response.json({id:ids[actor],email:actor+'@example.test',email_confirmed_at:'confirmed',is_anonymous:false});
  const body=JSON.parse(init.body||'{}');
  if(url.pathname==='/auth/v1/otp')return Response.json({});
  if(url.pathname==='/auth/v1/verify'){const who=body.email[0];return Response.json({access_token:'access-'+who,refresh_token:'refresh-'+who,expires_in:3600,user:{id:ids[who],email:who+'@example.test',email_confirmed_at:'confirmed'}})}
  if(!url.pathname.endsWith('_private_workspace'))return Response.json(!revoked);
  calls.push({actor,body});const owner=ids[actor];
  if(body.operation==='status')return Response.json({ready:true});
  if(body.operation==='profile-get')return Response.json({record:profiles.get(owner)||null});
  if(body.operation==='profile-put'){const record={display_name:body.display_name,avatar_data:body.avatar_data,updated_at:'2026-12-20T14:00:00Z'};profiles.set(owner,record);return Response.json({record})}
  if(body.operation==='project-list')return Response.json({records:[...projects.values()].filter(p=>p.owner===owner).map(({owner:_,...p})=>p)});
  if(body.operation==='project-create'){const record={id:crypto.randomUUID(),title:body.project_title,document:body.project_document,revision:1,updated_at:'2026-12-20T14:00:00Z',owner};projects.set(record.id,record);const{owner:_,...safe}=record;return Response.json({record:safe})}
  const record=projects.get(body.project_id);if(!record||record.owner!==owner)return Response.json({error:body.operation==='project-update'?'revision-conflict':'not-found'});
  if(body.operation==='project-delete'){if(record.revision!==body.expected_revision)return Response.json({error:'revision-conflict'});projects.delete(record.id);return Response.json({record:{id:record.id}})}
  if(body.operation==='project-update'){if(record.revision!==body.expected_revision)return Response.json({error:'revision-conflict'});Object.assign(record,{title:body.project_title,document:body.project_document,revision:record.revision+1})}
  const{owner:_,...safe}=record;return Response.json({record:safe});
 });return{calls,projects,profiles,revoke:()=>{revoked=true},restore:()=>mocked.mock.restore()};
}
test('private CRUD binds every operation to verified UID/epoch; cross-user and same-user ABA cookies cannot redirect work',async()=>{const f=fixture();try{
 const a=await login('a'),b=await login('b');const create=await privateWorkspace(request('/api/projects',a,{method:'POST',body:{title:'Private A',document:native}}),env);assert.equal(create.status,200);const saved=(await create.json()).record;assert.equal(saved.title,'Private A');
 const before=f.calls.length;for(const path of ['/api/private/status','/api/account/profile','/api/projects','/api/projects/'+saved.id]){const wrong=await privateWorkspace(request(path,{...b,userID:a.userID,identityEpoch:a.identityEpoch}),env);assert.equal(wrong.status,409)}
 assert.equal(f.calls.length,before,'mismatched browser expectation never reaches private data RPC');
 const freshA=await login('a');assert.notEqual(freshA.identityEpoch,a.identityEpoch);const stale=await privateWorkspace(request('/api/projects',{...freshA,identityEpoch:a.identityEpoch},{method:'POST',body:{title:'late A1',document:native}}),env);assert.equal(stale.status,409);assert.equal(f.projects.size,1);
 const listing=await privateWorkspace(request('/api/projects',b),env);assert.deepEqual((await listing.json()).records,[]);assert.equal((await privateWorkspace(request('/api/projects/'+saved.id,b),env)).status,404);assert.equal((await privateWorkspace(request('/api/projects/'+saved.id,b,{method:'DELETE',body:{expectedRevision:1}}),env)).status,404);
 const update=await privateWorkspace(request('/api/projects/'+saved.id,freshA,{method:'PATCH',body:{title:'Renamed A',document:native,expectedRevision:1}}),env);assert.equal(update.status,200);assert.equal((await update.json()).record.revision,2);const conflict=await privateWorkspace(request('/api/projects/'+saved.id,freshA,{method:'PATCH',body:{title:'Lost update',document:native,expectedRevision:1}}),env);assert.equal(conflict.status,409);assert.equal(f.projects.get(saved.id).title,'Renamed A');const staleDelete=await privateWorkspace(request('/api/projects/'+saved.id,freshA,{method:'DELETE',body:{expectedRevision:1}}),env);assert.equal(staleDelete.status,409);assert.equal(f.projects.get(saved.id).title,'Renamed A');assert.equal((await privateWorkspace(request('/api/projects/'+saved.id,freshA,{method:'DELETE',body:{}}),env)).status,400);
 await privateWorkspace(request('/api/account/profile',a,{method:'POST',body:{displayName:'A own profile',avatar:null}}),env);assert.equal((await (await privateWorkspace(request('/api/account/profile',b),env)).json()).record,null);
 f.revoke();const denied=await privateWorkspace(request('/api/projects',freshA),env);assert.equal(denied.status,401);assert.match(denied.headers.get('Cache-Control'),/no-store/);
 }finally{f.restore()}});
test('private routes truthfully stay disabled, reject owner injection, malformed native snapshots and non-raster avatars',async()=>{const f=fixture();try{const a=await login('a');const status=await privateWorkspace(request('/api/private/status',a),{...env,PRIVATE_PROJECTS_ENABLED:'false'});assert.equal((await status.json()).cloudAvailable,false);assert.equal(f.calls.length,0);assert.equal((await privateWorkspace(request('/api/projects',a),{...env,PRIVATE_PROJECTS_ENABLED:'false'})).status,503);
 for(const body of [{title:'bad',document:{}},{title:'bad',document:{...native,version:2}},{title:'bad',document:{...native,study:{...native.study,schemaVersion:9}}},{title:'bad',document:native,owner_id:ids.b}])assert.equal((await privateWorkspace(request('/api/projects',a,{method:'POST',body}),env)).status,400);
 for(const avatar of ['data:image/svg+xml;base64,PHN2Zz4=','data:image/png;base64,AAAA','https://outside.example/image.png'])assert.equal((await privateWorkspace(request('/api/account/profile',a,{method:'POST',body:{displayName:'A',avatar}}),env)).status,400);
 assert.equal((await privateWorkspace(request('/api/projects',a,{method:'POST',body:{title:'bad',document:native},headers:{Origin:'https://other.example'}}),env)).status,403);assert.equal(f.calls.length,0);
 }finally{f.restore()}});
test('streamed project limits cancel missing or forged length bodies before private persistence',async()=>{const f=fixture();try{const a=await login('a');for(const declared of [null,'1']){let cancelled=false;const stream=new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(600000))},cancel(){cancelled=true}});const source=request('/api/projects',a,{method:'POST',body:{}});const headers=new Headers(source.headers);if(declared)headers.set('Content-Length',declared);const req=new Request(source.url,{method:'POST',headers,body:stream,duplex:'half'});const reply=await privateWorkspace(req,env);assert.equal(reply.status,413);assert.equal(cancelled,true)}assert.equal(f.calls.length,0)}finally{f.restore()}});
