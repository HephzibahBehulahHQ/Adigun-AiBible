import { lazy, Suspense, useState } from 'react';
import { BookOpen, ArrowRight } from 'lucide-react';
import type { Reference } from './types';
import { historicalCatalog as records } from './historical/catalog';

const HistoricalReader = lazy(() => import('./historical/HistoricalReader'));


export default function HistoricalLibrary({onOpen}:{onOpen:(ref:Reference)=>void}) {
  const [filter,setFilter]=useState('');
  const shown=records.filter(record=>`${record.title} ${record.alternative} ${record.classification}`.toLocaleLowerCase().includes(filter.toLocaleLowerCase()));
  return <section className="historical-library" aria-labelledby="historical-title"><div className="page-heading"><h2 id="historical-title">Historical &amp; Additional Texts</h2><p>Sometimes called “lost books”, these works belong to different periods and traditions. There is no single definitive collection. Catalog records and imported readable texts are counted separately.</p></div>
    <div className="context-notice"><BookOpen size={22}/><div><h3>The five books of the Torah / Pentateuch</h3><p>Genesis, Exodus, Leviticus, Numbers and Deuteronomy are available in the main Bible reader.</p><button className="text-button" onClick={()=>onOpen({bookId:'GEN',chapter:1,verse:1})}>Open Genesis <ArrowRight size={15}/></button></div></div>

    <Suspense fallback={<p role="status">Opening the historical reader…</p>}><HistoricalReader/></Suspense>
    <h3>External historical catalogs</h3>
    <label>Find a historical catalog record<input type="search" value={filter} onChange={event=>setFilter(event.target.value)} placeholder="Moses, Clement, Hermas…"/></label>
    <div className="historical-grid">{shown.map(record=><article className="panel" key={record.id}><h3>{record.title}</h3><p className="muted">{record.alternative}</p><dl className="metadata"><dt>Attribution</dt><dd>{record.attribution}</dd><dt>Edition</dt><dd>{record.edition}</dd><dt>Translator</dt><dd>{record.translator}</dd><dt>Dating</dt><dd>{record.dating}</dd><dt>Canonical scope</dt><dd>{record.canon}</dd><dt>Rights evidence</dt><dd>{record.rights}</dd></dl><p>{record.availability}</p><a className="secondary" href={record.source} target="_blank" rel="noreferrer">Open {record.sourceName} edition <ArrowRight size={15}/></a></article>)}</div>{!shown.length&&<p role="status">No catalog record matches that title.</p>}

  </section>;
}
