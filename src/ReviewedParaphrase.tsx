import { useEffect, useMemo, useState } from 'react';
import { refKey } from './domain';
import { paraphraseEvidenceMatches, selectApprovedParaphrase } from './publication';
import type { PublishedEditorial } from './publication';
import type { EditorialContent } from './editorial';
import type { Preferences, Reference } from './types';

export default function ReviewedParaphrase({reference,sourceText,preset,publication}:{reference:Reference;sourceText:string;preset:Preferences['preset'];publication:PublishedEditorial|null}) {
  const entry=useMemo(()=>preset==='pcm'?selectApprovedParaphrase(publication,reference,'pcm','pidgin_study'):null,[publication,reference,preset]);
  const key=refKey(reference);
  const [verified,setVerified]=useState<{entry:EditorialContent;key:string;sourceText:string;valid:boolean}|null>(null);
  useEffect(()=>{if(!entry)return;let active=true;paraphraseEvidenceMatches(reference,[{number:reference.verse,text:sourceText}],entry).then(valid=>{if(active)setVerified({entry,key,sourceText,valid});}).catch(()=>{if(active)setVerified({entry,key,sourceText,valid:false});});return()=>{active=false;};},[entry,key,sourceText,reference]);
  if(!entry||!verified?.valid||verified.entry!==entry||verified.key!==key||verified.sourceText!==sourceText)return null;
  const sources = entry.sourceIds.filter(id => /^https:\/\//.test(id));
  return <aside className="reviewed-paraphrase" aria-label="Nigerian Pidgin study text"><p lang={entry.locale}>{entry.text}</p>{entry.interpretiveQualification&&<p lang={entry.locale}>{entry.interpretiveQualification}</p>}{sources.length > 0 && <details><summary>Sources</summary><ul>{sources.map(id => <li key={id}><a href={id} target="_blank" rel="noreferrer">{id}</a></li>)}</ul></details>}</aside>;
}
