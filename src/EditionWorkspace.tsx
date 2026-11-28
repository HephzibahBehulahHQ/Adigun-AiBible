import { sourceDirection } from './source-typography';
import { useEffect, useRef, useState } from 'react';
import { getBook, getEditionCatalog, getManifest } from './data';
import { fold, validateReference } from './domain';
import type { Edition, Manifest, Reference, Verse } from './types';
import './tools.css';
import type { Dispatch, SetStateAction } from 'react';
import type { ComparisonPane } from './reader-layouts/model';

type PaneState = ComparisonPane;
const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });
function languageName(code: string): string { try { return languageNames.of(code) || code; } catch { return code; } }
const editionPageSize = 12;
function EditionPane({pane,reference,onChange,onOpen}:{pane:PaneState;reference:Reference;onChange:(next:PaneState)=>void;onOpen:(ref:Reference)=>void}) {
  const requestedBookId=pane.linked?reference.bookId:pane.bookId,requestedChapter=pane.linked?reference.chapter:pane.chapter;
  const [manifest,setManifest]=useState<Manifest|null>(null),[verses,setVerses]=useState<Verse[]>([]),[error,setError]=useState('');
  const [sourceLocation,setSourceLocation]=useState<{paneId:string;bookId:string;chapter:number}|null>(null);
  useEffect(()=>{let active=true;setVerses([]);setManifest(null);setSourceLocation(null);setError('');getManifest(pane.id).then(async meta=>{
    const book=meta.books.find(book=>book.id===requestedBookId);
    if(!book)throw new Error('Choose a book included in this edition.');
    const actualChapter=requestedChapter;
    const source=await getBook(book.id,pane.id),section=source.chapters.find(row=>row.number===actualChapter);
    if(!section)throw new Error('This chapter is absent from this edition.');
    if(active){setManifest(meta);setSourceLocation({paneId:pane.id,bookId:book.id,chapter:actualChapter});setVerses(section.verses);}
  }).catch(error=>{if(active)setError(error.message);});return()=>{active=false;};},[pane.id,pane.linked,requestedBookId,requestedChapter]);
  const bookId=sourceLocation?.paneId===pane.id?sourceLocation.bookId:requestedBookId;
  const chapter=sourceLocation?.paneId===pane.id?sourceLocation.chapter:requestedChapter;
  const aligned=bookId===reference.bookId&&chapter===reference.chapter;
  const start=aligned?reference.verse:1,end=aligned?(reference.endVerse||reference.verse):0;
  const selected=aligned?verses.filter(verse=>(verse.endNumber??verse.number)>=start&&verse.number<=end):verses;
  const missing=aligned?Array.from({length:end-start+1},(_,index)=>start+index).filter(number=>!selected.some(verse=>verse.number<=number&&(verse.endNumber??verse.number)>=number&&verse.text.trim())):[];
  const label=(verse:Verse)=>`${verse.number}${verse.endNumber&&verse.endNumber!==verse.number?`–${verse.endNumber}`:''}`;
  const initialReference={bookId,chapter,verse:selected[0]?.number||1,...(selected[0]?.endNumber?{endVerse:selected[0].endNumber}:{}),editionId:pane.id};
  return <article className="panel edition-pane"><h3>{manifest?.edition.name||pane.id}</h3><label className="check-label"><input type="checkbox" checked={pane.linked} onChange={event=>onChange({...pane,linked:event.target.checked,bookId,chapter})}/>Follow selected chapter</label>{!pane.linked&&manifest&&<div className="tool-controls"><label>Book<select aria-label="Book" value={bookId} onChange={event=>onChange({...pane,bookId:event.target.value,chapter:1})}>{manifest.books.map(book=><option key={book.id} value={book.id}>{book.name}</option>)}</select></label><label>Chapter<input aria-label="Chapter" type="number" min="1" max={manifest.books.find(book=>book.id===bookId)?.chapters} value={chapter} onChange={event=>onChange({...pane,chapter:Number(event.target.value)})}/></label></div>}{error?<p role="alert">{error}</p>:<><div lang={manifest?.edition.language} dir={sourceDirection(manifest?.edition.language)}>{selected.map(verse=><p key={verse.number}><sup>{label(verse)}</sup> {verse.text||''}</p>)}</div>{missing.length>0&&<p role="status">Verse {missing.join(', ')} unavailable.</p>}<button className="secondary" onClick={()=>onOpen(initialReference)}>Open this edition</button></>}</article>;
}
export default function EditionWorkspace({reference,onOpenReference,panes,onPanesChange:setPanes,parallelOnly=false,onOpenPidgin}:{reference:Reference;onOpenReference:(ref:Reference)=>void;panes:ComparisonPane[];onPanesChange:Dispatch<SetStateAction<ComparisonPane[]>>;parallelOnly?:boolean;onOpenPidgin?:()=>void}) {
  const [editions,setEditions]=useState<Edition[]>([]),[query,setQuery]=useState(''),[language,setLanguage]=useState(''),[error,setError]=useState(''),[status,setStatus]=useState('');
  const [tab,setTab]=useState<'installed'|'compare'>(parallelOnly?'compare':'installed');
  const [page,setPage]=useState(0),[catalogLoading,setCatalogLoading]=useState(true);
  const openRequest=useRef(0);
  const [favorites,setFavorites]=useState<string[]>(()=>{try{const value=JSON.parse(localStorage.getItem('adigun-edition-favorites')||'[]');return Array.isArray(value)?value.filter(id=>typeof id==='string').slice(0,200):[];}catch{return[];}});
  const [recent,setRecent]=useState<string[]>(()=>{try{const value=JSON.parse(localStorage.getItem('adigun-edition-recent')||'[]');return Array.isArray(value)?value.filter(id=>typeof id==='string').slice(0,8):[];}catch{return[];}});
  useEffect(()=>{let active=true;getEditionCatalog().then(catalog=>{if(active)setEditions(catalog.editions.filter(edition=>edition.corpus==='bible'));}).catch(error=>{if(active)setError(error.message);}).finally(()=>{if(active)setCatalogLoading(false);});return()=>{active=false;openRequest.current++;};},[]);
  const persist=(key:string,value:string[])=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{setStatus('This browser could not retain edition preferences.');}};
  async function open(edition:Edition) {
    const request=++openRequest.current; setStatus('');
    try {
      const manifest=await getManifest(edition.id);
      if(request!==openRequest.current)return;
      const candidate={...reference,editionId:edition.id};
      const selected=validateReference(candidate,manifest.books,edition.id)?candidate:manifest.edition.scope==='new-testament'&&manifest.books[0]?{bookId:manifest.books[0].id,chapter:1,verse:1,editionId:edition.id}:null;
      if(!selected)throw new Error(`The selected passage is outside ${edition.name}'s numbered coverage. Choose another passage before opening this edition; the current selection has been retained.`);
      if(selected!==candidate)setStatus(`${edition.name} is a New Testament edition. Opening ${manifest.books[0].name} 1:1 because the current book is not included.`);
      const next=[edition.id,...recent.filter(id=>id!==edition.id)].slice(0,8);
      setRecent(next);persist('adigun-edition-recent',next);onOpenReference(selected);
    } catch(error) { if(request===openRequest.current)setStatus(error instanceof Error?error.message:'This edition could not be opened.'); }
  }
  const priority = ['eng-web', 'adigun-edition', 'deu1912', 'yor', 'pcm'];
  const rank = (id: string) => priority.includes(id) ? priority.indexOf(id) : priority.length;
  const pidgin: Edition = { id: 'pcm', name: 'Nigerian Pidgin', language: 'pcm', license: '', sourceUrl: '', licenseUrl: '' };
  const entries = onOpenPidgin ? [...editions, pidgin] : editions;
  const visible=entries.filter(edition=>(!language||edition.language===language)&&fold(`${edition.name} ${languageName(edition.language)} ${edition.language} ${edition.id}`).includes(fold(query))).sort((a,b)=>rank(a.id)-rank(b.id)||Number(favorites.includes(b.id))-Number(favorites.includes(a.id)));
  const languages=[...new Set(entries.map(edition=>edition.language))].sort((a,b)=>languageName(a).localeCompare(languageName(b)));
  const pageCount=Math.max(1,Math.ceil(visible.length/editionPageSize)), currentPage=Math.min(page,pageCount-1);
  return <div className="page tool-page"><div className="page-heading"><h1>{parallelOnly ? 'Parallel versions' : 'Bible editions'}</h1></div><div className="button-row" aria-label="Edition workspace">{!parallelOnly&&<button className={tab==='installed'?'primary':'secondary'} onClick={()=>setTab('installed')}>Installed editions</button>}<button className={tab==='compare'?'primary':'secondary'} onClick={()=>setTab('compare')}>Parallel versions</button></div>{error&&<p role="alert">{error}</p>}{status&&<p role="status">{status}</p>}
    {tab==='installed'&&<><div className="tool-controls"><label>Find an edition<input value={query} onChange={event=>{setQuery(event.target.value);setPage(0);}} placeholder="Title or language"/></label><label>Language<select aria-label="Language" value={language} onChange={event=>{setLanguage(event.target.value);setPage(0);}}><option value="">All installed languages</option>{languages.map(code=><option key={code} value={code}>{languageName(code)}</option>)}</select></label></div><div className="tool-grid" role="region" aria-label="Installed Bible editions">{visible.slice(currentPage*editionPageSize,(currentPage+1)*editionPageSize).map(edition=><article className="panel" key={edition.id}><h2>{edition.name}</h2><div className="button-row"><button className="primary" onClick={()=>edition.id==='pcm'?onOpenPidgin?.():void open(edition)}>Read edition</button><button className="secondary" aria-pressed={favorites.includes(edition.id)} onClick={()=>{const next=favorites.includes(edition.id)?favorites.filter(id=>id!==edition.id):[...favorites,edition.id];setFavorites(next);setPage(0);persist('adigun-edition-favorites',next);}}>{favorites.includes(edition.id)?'Remove favorite':'Favorite'}</button></div>{edition.id!=='pcm'&&<details><summary>Permissions, sources and conditions</summary><p>{edition.attribution}</p>{edition.canonProfile&&<p className="availability-note"><strong>{edition.canonProfile.label}</strong><br/>{edition.canonProfile.description} <a href={edition.canonProfile.sourceUrl} target="_blank" rel="noreferrer">Publisher book list and edition details</a></p>}<a href={edition.sourceUrl} target="_blank" rel="noreferrer">Edition source</a> · <a href={edition.licenseUrl} target="_blank" rel="noreferrer">Permission evidence</a>{edition.licenseDeedUrl&&<> · <a href={edition.licenseDeedUrl} target="_blank" rel="noreferrer">License terms</a></>}{!!edition.conditions?.length&&<ul aria-label="Edition conditions">{edition.conditions.map(condition=><li key={condition}>{condition}</li>)}</ul>}</details>}</article>)}</div>{!catalogLoading&&!visible.length&&<p role="status">No installed edition matches this search and language filter.</p>}{pageCount>1&&<nav className="button-row" aria-label="Installed edition pages"><button className="secondary" disabled={currentPage===0} onClick={()=>setPage(value=>Math.max(0,value-1))}>Previous editions</button><span>Page {currentPage+1} of {pageCount} · {visible.length} matching editions</span><button className="secondary" disabled={currentPage+1>=pageCount} onClick={()=>setPage(currentPage+1)}>Next editions</button></nav>}</>}
    {tab==='compare'&&<><div className="tool-controls">{panes.map((pane,index)=><label key={index}>Pane {index+1}<select aria-label={`Version ${index+1}`} value={pane.id} onChange={event=>setPanes(current=>current.map((value,i)=>i===index?{...value,id:event.target.value}:value))}>{editions.map(edition=><option key={edition.id} value={edition.id}>{edition.name}</option>)}</select></label>)}{panes.length<5&&<button className="secondary" onClick={()=>setPanes(current=>[...current,{id:'eng-web',linked:true,bookId:reference.bookId,chapter:reference.chapter}])}>Add version</button>}{panes.length>2&&<button className="secondary" onClick={()=>setPanes(current=>current.slice(0,-1))}>Remove last version</button>}</div><div className="tool-grid edition-panes">{panes.map((pane,index)=><EditionPane key={index} pane={pane} reference={reference} onOpen={onOpenReference} onChange={next=>setPanes(current=>current.map((value,i)=>i===index?next:value))}/>)}</div></>}

  </div>;
}
