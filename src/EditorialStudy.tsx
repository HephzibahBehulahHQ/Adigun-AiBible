import { useEffect, useMemo, useState } from 'react';
import { getQuran } from './data';
import { isValidatedPublication, quranEvidenceMatches, readQuranPassage, selectComparisons, selectExplanation, selectPassageCoverage } from './publication';
import type { PublishedEditorial, QuranCorpus, QuranExcerpt } from './publication';
import type { ComparisonLink, PassageRef, UiLocale } from './editorial';
import type { Locale, Reference } from './types';

const languages: Record<UiLocale, string> = { en: 'English', de: 'German', yo: 'Yoruba', pcm: 'Nigerian Pidgin' };
function citation(ref: PassageRef) {
  const start = `${ref.start.chapter}:${ref.start.unit}`;
  const end = ref.end ? `–${ref.end.chapter === ref.start.chapter ? ref.end.unit : `${ref.end.chapter}:${ref.end.unit}`}` : '';
  return `${ref.corpus === 'quran' ? 'Quran' : ref.workId} ${start}${end}`;
}
function safeSource(value: string): string | null {
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null; } catch { return null; }
}
function Sources({ ids }: { ids: string[] }) {
  return <details className="comparison-source"><summary>Sources and evidence</summary><ul>{ids.map(id => { const url = safeSource(id); return <li key={id}>{url ? <a href={url} target="_blank" rel="noreferrer">{id}</a> : id}</li>; })}</ul></details>;
}
function BibleReferences({ refs }: { refs: PassageRef[] }) {
  return <div className="comparison-links" aria-label="Reviewed Bible references">{refs.map((ref, index) => {
    const query = new URLSearchParams({ verse: ref.start.unit, edition: ref.editionId });
    if (ref.end?.chapter === ref.start.chapter) query.set('end', ref.end.unit);
    return <a key={`${citation(ref)}-${index}`} href={`#/read/${encodeURIComponent(ref.workId)}/${ref.start.chapter}?${query}`}><strong>{citation(ref)}</strong> </a>;
  })}</div>;
}
function QuranQuote({ refToRead, link, corpus, loading, error, onOpen }: { refToRead: PassageRef; link: ComparisonLink; corpus: QuranCorpus | null; loading: boolean; error: string; onOpen?: (ref: PassageRef) => void }) {
  const excerpt = useMemo(() => readQuranPassage(corpus, refToRead), [corpus, refToRead]);
  const [checked, setChecked] = useState<{ excerpt: QuranExcerpt; valid: boolean } | null>(null);
  useEffect(() => {
    if (!excerpt) return;
    let active = true;
    quranEvidenceMatches(excerpt, link).then(valid => { if (active) setChecked({ excerpt, valid }); }).catch(() => { if (active) setChecked({ excerpt, valid: false }); });
    return () => { active = false; };
  }, [excerpt, link]);
  const verified = excerpt && checked?.excerpt === excerpt ? checked.valid : null;
  let unavailable = '';
  if (corpus && corpus.edition.id !== refToRead.editionId) unavailable = `This comparison cites ${refToRead.editionId}. That edition is not installed here; another translation has not been substituted.`;
  else if (corpus && !excerpt) unavailable = 'The cited range is unavailable in the installed edition. No replacement text is shown.';
  else if (verified === false) unavailable = 'The installed wording could not be verified against the reviewed reference and source evidence. This quotation is unavailable until its evidence is revalidated.';
  else if (error) unavailable = error;
  const source = excerpt && safeSource(excerpt.edition.sourceUrl);
  return <article className="comparison-source"><h4>{citation(refToRead)}</h4>{unavailable ? <p className="availability-note">{unavailable}</p> : loading || !excerpt || verified === null ? <p className="muted small" role="status">Opening the cited source and checking its reviewed wording…</p> : <>
    <p className="source-label">{excerpt.edition.name} · {languages[excerpt.edition.language as UiLocale] || excerpt.edition.language}</p>
    <div lang={excerpt.edition.language}>{excerpt.verses.map(verse => <p key={`${verse.chapter}:${verse.number}`}><sup>{verse.chapter}:{verse.number}</sup> {verse.text}</p>)}</div>
    <details><summary>Surrounding source context</summary><div lang={excerpt.edition.language}>{[...excerpt.before, ...excerpt.verses, ...excerpt.after].map(verse => <p key={`${verse.chapter}:${verse.number}`}><sup>{verse.chapter}:{verse.number}</sup> {verse.text}</p>)}</div></details>
    <div className="comparison-links">{onOpen && <button className="text-button" onClick={() => onOpen(refToRead)}>Open Quran context</button>}{source && <a href={source} target="_blank" rel="noreferrer">Edition source</a>}</div>
  </>}</article>;
}
function ComparisonRecord({ link, publication, locale, corpus, loading, error, onOpenQuran }: { link: ComparisonLink; publication: PublishedEditorial; locale: Locale; corpus: QuranCorpus | null; loading: boolean; error: string; onOpenQuran?: (ref: PassageRef) => void }) {
  const explanation = selectExplanation(publication, link, locale);
  if (!explanation) return null;
  return <article className="panel comparison-record">
    <h3 lang={link.sourceLocale}>{link.proposition}</h3>
    {link.relationship === 'thematic' && <p className="muted small">A thematic connection does not establish agreement on a specific claim.</p>}
    <BibleReferences refs={link.bibleRefs}/>
    <div className="comparison-quran-passages">{link.quranRefs.map((ref, index) => <QuranQuote key={`${ref.editionId}:${citation(ref)}:${index}`} refToRead={ref} link={link} corpus={corpus} loading={loading} error={error} onOpen={onOpenQuran}/>)}</div>
    {explanation.isFallback && <p className="availability-note">A reviewed {languages[locale]} explanation is unavailable. Showing the reviewed {languages[explanation.locale]} source explanation.</p>}
    <div lang={explanation.locale}><h4>Reviewed explanation</h4><p>{explanation.explanation.text}</p></div>
    {locale !== link.sourceLocale && <p className="muted small">Claim wording and interpretive qualifications remain in {languages[link.sourceLocale]}.</p>}
    {link.interpretationNote && <p className="muted" lang={link.sourceLocale}>{link.interpretationNote}</p>}
    {link.relationship === 'mixed' && <div className="two-columns" lang={link.sourceLocale}><div><h4>Shared points</h4><ul>{link.sharedPoints?.map((point, index) => <li key={index}>{point}</li>)}</ul></div><div><h4>Differing points</h4><ul>{link.differingPoints?.map((point, index) => <li key={index}>{point}</li>)}</ul></div></div>}
    <Sources ids={link.sourceIds}/>
  </article>;
}

export function VerseComparison({ reference, locale, publication, onOpenQuran }: { reference: Reference; locale: Locale; publication: PublishedEditorial | null; onOpenQuran?: (ref: PassageRef) => void }) {
  const links = useMemo(() => selectComparisons(publication, reference), [publication, reference]);
  const coverage = useMemo(() => selectPassageCoverage(publication, reference), [publication, reference]);
  const [corpus, setCorpus] = useState<QuranCorpus | null>(null), [error, setError] = useState('');
  const needsQuran = links.length > 0;
  useEffect(() => {
    if (!needsQuran) return;
    let active = true;
    getQuran().then(data => { if (active) setCorpus(data); }).catch(() => { if (active) setError('The cited Quran source could not be loaded. Reconnect or download that edition; no quotation has been invented.'); });
    return () => { active = false; };
  }, [needsQuran]);
  const reviewedRows = coverage.rows.filter(row => row.status === 'reviewed_no_match' || row.status === 'disputed');
  return <section className="comparison-panel" aria-label={`Comparison review for ${reference.bookId} ${reference.chapter}:${reference.verse}`}>
    {!links.length && !reviewedRows.length && <p>No comparisons to show.</p>}
    {reviewedRows.map((row, index) => <article className="comparison-source" key={`${citation(row.bibleRef)}-${index}`}><h4>{citation(row.bibleRef)}</h4><p>{row.reviewScope}</p>{row.status === 'disputed' && row.positions?.map((position, i) => <div key={i}><h5>{position.label}</h5><p>{position.explanation}</p><Sources ids={position.evidenceIds}/></div>)}</article>)}
    {isValidatedPublication(publication) && links.map(link => <ComparisonRecord key={link.id} link={link} publication={publication} locale={locale} corpus={corpus} loading={needsQuran && !corpus && !error} error={error} onOpenQuran={onOpenQuran}/>)}
  </section>;
}
