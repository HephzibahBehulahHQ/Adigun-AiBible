import {useEffect,useRef,useState} from 'react';
import type {Locale} from './types';
import type {NamedStudyDocument} from './named-study-document';
import {validateNamedStudyDocument} from './named-study-document.ts';
import {deleteNamedStudy,listNamedStudies,nativeStudyFile,readNativeStudyFile,saveNamedStudy,validateNamedStudyProject} from './named-study-storage.ts';
import type {NamedStudyProject} from './named-study-storage';
import {privateOwnerIdentity,privateOwnerVersion} from './private-owner.ts';
import {privateRequest} from './private-workspace-client.ts';
import {privateWorkspaceCopy} from './private-workspace-copy.ts';
import {downloadBlob} from './media';
import './private-workspace.css';

type Destination='browser'|'device'|'cloud';
interface CloudRow {id:string;title:string;revision:number;updated_at:string;document?:unknown}
const fromCloud=(row:CloudRow)=>validateNamedStudyProject({id:row.id,title:row.title,document:row.document,revision:row.revision,updatedAt:row.updated_at});
type FileWindow=Window&{showSaveFilePicker?:(options:{suggestedName:string;types:{description:string;accept:Record<string,string[]>}[]})=>Promise<{createWritable:()=>Promise<{write:(data:Blob)=>Promise<void>;close:()=>Promise<void>;abort?:()=>Promise<void>}>}>};

export default function PrivateWorkspace({locale,getDocument,onRestore,ready,onAvatarChange}:{locale:Locale;ready:boolean;onAvatarChange:(avatar:string|null)=>void;getDocument:()=>NamedStudyDocument;onRestore:(document:NamedStudyDocument)=>Promise<void>}){
 const t=privateWorkspaceCopy(locale),dialog=useRef<HTMLDialogElement>(null);
 const [tab,setTab]=useState<'projects'|'profile'>('projects'),[title,setTitle]=useState(''),[destination,setDestination]=useState<Destination>('device');
 const [actor,setActor]=useState(privateOwnerIdentity),[cloud,setCloud]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [browserRecords,setBrowserRecords]=useState<NamedStudyProject[]>([]),[cloudRecords,setCloudRecords]=useState<CloudRow[]>([]),[selected,setSelected]=useState<NamedStudyProject|null>(null),[renameOnly,setRenameOnly]=useState(false),[browserAvailable,setBrowserAvailable]=useState(true);
 const [displayName,setDisplayName]=useState(''),[avatar,setAvatar]=useState<string|null>(null),profileDirty=useRef(false);
 const draft=useRef<{owner:string;title:string;displayName:string;avatar:string|null;profileDirty:boolean;selected:NamedStudyProject|null;destination:Destination;renameOnly:boolean}|null>(null);
 useEffect(()=>{
  const suspend=()=>{if(actor)draft.current={owner:actor.userID,title,displayName,avatar,profileDirty:profileDirty.current,selected,destination,renameOnly};dialog.current?.close();setActor(null);onAvatarChange(null);setBrowserRecords([]);setCloudRecords([]);setSelected(null);setCloud(false);setDisplayName('');setAvatar(null);setTitle('');setBusy(false);setMessage('')};
  const denied=()=>{draft.current=null;profileDirty.current=false;suspend();draft.current=null};
  document.addEventListener('aibible:private-suspended',suspend);document.addEventListener('aibible:private-signed-out',denied);document.addEventListener('aibible:owner-denied',denied);
  return()=>{document.removeEventListener('aibible:private-suspended',suspend);document.removeEventListener('aibible:private-signed-out',denied);document.removeEventListener('aibible:owner-denied',denied)};
 },[actor,title,displayName,avatar,onAvatarChange,selected,destination,renameOnly]);
 async function refresh(){
  const identity=privateOwnerIdentity(),ticket=privateOwnerVersion();setActor(identity);setBrowserRecords([]);setCloudRecords([]);setCloud(false);
  if(!identity)return;
  try{const browser=await listNamedStudies();if(ticket!==privateOwnerVersion())return;setBrowserRecords(browser);setBrowserAvailable(true)}catch{if(ticket!==privateOwnerVersion())return;setBrowserAvailable(false);setMessage(t.failed)}
  try{const state=await privateRequest('/api/private/status');if(ticket!==privateOwnerVersion())return;setCloud(state.cloudAvailable===true);if(!state.cloudAvailable)return;
   const [projects,profile]=await Promise.all([privateRequest('/api/projects'),privateRequest('/api/account/profile')]);if(ticket!==privateOwnerVersion())return;
   setCloudRecords(projects.records);if(!profileDirty.current){setDisplayName(profile.record?.display_name||'');setAvatar(profile.record?.avatar_data||null);onAvatarChange(profile.record?.avatar_data||null)}
  }catch{if(ticket===privateOwnerVersion())setMessage(t.unavailable)}
 }
 function open(which:'projects'|'profile'='projects'){
  const identity=privateOwnerIdentity();setActor(identity);setTab(which);setMessage('');
  // Closing a dialog is not a new project or an instruction to discard a draft.
  if(identity?.userID===actor?.userID&&identity?.identityEpoch===actor?.identityEpoch){/* retain this verified document's live editor state */}
  else if(identity&&draft.current?.owner===identity.userID){setTitle(draft.current.title);setDisplayName(draft.current.displayName);setAvatar(draft.current.avatar);setSelected(draft.current.selected);setDestination(draft.current.destination);setRenameOnly(draft.current.renameOnly);profileDirty.current=draft.current.profileDirty}
  else{setTitle('');setDisplayName('');setAvatar(null);setSelected(null);setRenameOnly(false);setDestination('device');profileDirty.current=false;draft.current=null}
  dialog.current?.showModal();void perform(refresh);
 }
 useEffect(()=>{const listener=()=>open('profile');document.addEventListener('aibible:open-profile',listener);return()=>document.removeEventListener('aibible:open-profile',listener)});
 async function perform(action:()=>Promise<void>){const ticket=privateOwnerVersion();setBusy(true);try{await action()}catch(error){if(ticket===privateOwnerVersion())setMessage(error instanceof Error&&error.name==='AbortError'?t.cancelled:t.failed)}finally{if(ticket===privateOwnerVersion())setBusy(false)}}
 async function save(copy=false){
  if(!title.trim()){setMessage(t.chooseName);return}
  const ticket=privateOwnerVersion(),document=renameOnly&&selected?selected.document:validateNamedStudyDocument(structuredClone(getDocument()));
  const project=validateNamedStudyProject({id:!copy&&selected?selected.id:crypto.randomUUID(),title,document,revision:!copy&&selected?selected.revision:1,updatedAt:new Date().toISOString()});
  if(destination==='device'){
   const name=title.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g,'-').slice(0,80)+'.adigun-study.json',blob=nativeStudyFile(project),picker=(window as FileWindow).showSaveFilePicker;
   // Invoke the native chooser directly from the user gesture, before any await.
   if(picker){const handle=await picker.call(window,{suggestedName:name,types:[{description:'Adigun-AiBible study project',accept:{'application/json':['.json']}}]});if(ticket!==privateOwnerVersion())throw Error('account-changed');const writable=await handle.createWritable();try{await writable.write(blob);if(ticket!==privateOwnerVersion())throw Error('account-changed');await writable.close()}catch(error){await writable.abort?.();throw error}setMessage(t.savedFile)}else{downloadBlob(blob,name);setMessage(t.downloaded)}return;
  }
  if(destination==='browser'){
   const result=await saveNamedStudy({title,document,...(!copy&&selected?{id:selected.id,expectedRevision:selected.revision}:{})});if(ticket!==privateOwnerVersion())return;setSelected(result);setRenameOnly(false);setMessage(t.savedBrowser);setBrowserRecords(await listNamedStudies());return;
  }
  if(!cloud)throw Error('workspace-unavailable');const result=await privateRequest('/api/projects'+(!copy&&selected?'/'+selected.id:''),!copy&&selected?'PATCH':'POST',{title,document,...(!copy&&selected?{expectedRevision:selected.revision}:{})});if(ticket!==privateOwnerVersion())return;setSelected(fromCloud(result.record));setRenameOnly(false);setMessage(t.savedCloud);const list=await privateRequest('/api/projects');if(ticket===privateOwnerVersion())setCloudRecords(list.records);
 }
 async function load(row:NamedStudyProject|CloudRow,source:'browser'|'cloud',rename=false){
  const ticket=privateOwnerVersion(),project=source==='cloud'?fromCloud((await privateRequest('/api/projects/'+row.id)).record):validateNamedStudyProject(row);if(ticket!==privateOwnerVersion())return;
  if(rename){setSelected(project);setTitle(project.title);setDestination(source);setRenameOnly(true);return}
  if(!confirm(t.replace))return;await onRestore(project.document);if(ticket!==privateOwnerVersion())return;setSelected(project);setTitle(project.title);setDestination(source);setRenameOnly(false);dialog.current?.close();
 }
 async function remove(row:NamedStudyProject|CloudRow,source:'browser'|'cloud'){
  if(!confirm(t.deleteConfirm))return;const ticket=privateOwnerVersion();if(source==='cloud')await privateRequest('/api/projects/'+row.id,'DELETE',{expectedRevision:row.revision});else await deleteNamedStudy(row.id,row.revision);if(ticket!==privateOwnerVersion())return;if(selected?.id===row.id)setSelected(null);await refresh();
 }
 async function choosePicture(file:File){
  const ticket=privateOwnerVersion();if(file.size>2*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){setMessage(t.imageError);return}
  const bitmap=await createImageBitmap(file);try{if(ticket!==privateOwnerVersion())return;const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas-unavailable');const scale=Math.min(128/bitmap.width,128/bitmap.height),width=bitmap.width*scale,height=bitmap.height*scale;ctx.drawImage(bitmap,(128-width)/2,(128-height)/2,width,height);setAvatar(canvas.toDataURL('image/png'));profileDirty.current=true}finally{bitmap.close()}
 }
 const rows=(records:(NamedStudyProject|CloudRow)[],source:'browser'|'cloud')=><section aria-label={source==='browser'?t.browserList:t.cloudList}><h3>{source==='browser'?t.browserList:t.cloudList}</h3>{source==='browser'&&!browserAvailable?<p role="alert">{t.failed}</p>:records.length?<ul>{records.map(row=><li key={row.id}><strong>{row.title}</strong><div><button disabled={busy} onClick={()=>void perform(()=>load(row,source))}>{t.open}</button><button disabled={busy} onClick={()=>void perform(()=>load(row,source,true))}>{t.rename}</button><button disabled={busy} onClick={()=>void perform(()=>remove(row,source))}>{t.remove}</button></div></li>)}</ul>:<p>{t.empty}</p>}</section>;
 return <><button type="button" className="icon-button named-study-trigger" disabled={!ready} onClick={()=>open()} aria-label={t.save} title={t.save}>↧</button><dialog ref={dialog} className="private-workspace-dialog" aria-labelledby="private-workspace-title"><header><h2 id="private-workspace-title">{tab==='projects'?t.projects:t.profile}</h2><button onClick={()=>dialog.current?.close()}>{t.close}</button></header><nav aria-label={t.projects}><button aria-pressed={tab==='projects'} onClick={()=>setTab('projects')}>{t.projects}</button><button aria-pressed={tab==='profile'} onClick={()=>setTab('profile')}>{t.profile}</button></nav><p role="status">{busy?t.busy:message}</p>{!actor&&<p>{t.signIn}</p>}{tab==='projects'?<><p>{t.scope}</p><label>{t.title}<input value={title} maxLength={160} onChange={event=>setTitle(event.target.value)}/></label><label>{t.destination}<select aria-label={t.destination} value={destination} disabled={renameOnly} onChange={event=>{setDestination(event.target.value as Destination);setSelected(null)}}><option value="device">{typeof (window as FileWindow).showSaveFilePicker==='function'?t.device:t.download}</option><option value="browser" disabled={!actor||!browserAvailable}>{t.browser}</option><option value="cloud" disabled={!actor||!cloud}>{t.cloud}</option></select></label>{!cloud&&<p>{t.preview}</p>}<div className="private-workspace-actions"><button data-project-save disabled={busy||!ready} onClick={()=>void perform(()=>save())}>{renameOnly?t.rename:t.submit}</button><button disabled={busy||renameOnly||!ready} onClick={()=>void perform(()=>save(true))}>{t.copy}</button><button disabled={busy||!actor} onClick={()=>void perform(refresh)}>{t.refresh}</button><label className="private-file-label">{t.importFile}<input disabled={busy||!ready} type="file" accept="application/json,.json" onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void perform(async()=>{const ticket=privateOwnerVersion(),project=await readNativeStudyFile(file);if(ticket!==privateOwnerVersion()||!confirm(t.replace))return;await onRestore(project.document);if(ticket===privateOwnerVersion()){setTitle(project.title);setSelected(null);dialog.current?.close()}})}}/></label></div>{actor&&<>{rows(browserRecords,'browser')}{cloud&&rows(cloudRecords,'cloud')}</>}</>:<section>{avatar&&<img className="private-profile-picture" src={avatar} alt={t.picture}/>}<label>{t.displayName}<input disabled={!actor} value={displayName} maxLength={80} onChange={event=>{setDisplayName(event.target.value);profileDirty.current=true}}/></label><label>{t.picture}<input disabled={!actor} type="file" accept="image/png,image/jpeg,image/webp" onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void perform(()=>choosePicture(file))}}/></label><div className="private-workspace-actions"><button disabled={!actor||busy} onClick={()=>{setAvatar(null);profileDirty.current=true}}>{t.clearPicture}</button><button disabled={!actor||!cloud||busy} onClick={()=>void perform(async()=>{const ticket=privateOwnerVersion();await privateRequest('/api/account/profile','POST',{displayName,avatar});if(ticket===privateOwnerVersion()){profileDirty.current=false;draft.current=null;onAvatarChange(avatar);setMessage(t.savedProfile)}})}>{t.saveProfile}</button></div>{!cloud&&<p>{t.unavailable}</p>}</section>}</dialog></>;
}
