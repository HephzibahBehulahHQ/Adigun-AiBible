import {privateKey} from './private-owner.ts';
import { ensureSourceFont } from './source-typography';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, BookMarked, Bookmark, Check, ChevronDown, ChevronRight, Compass, Download, Focus, Globe, LayoutGrid, Library, ListChecks, LoaderCircle, Menu, MessageCircle, Moon, NotebookPen, Pause, Play, Search, Settings2, Share2, ShieldCheck, Sparkles, Square, Sun, Upload, UserRound, Volume2, Wifi, WifiOff, X } from 'lucide-react';
import type { Book, Edition, Manifest, Preferences, Reference, SearchResult, StudyState, View } from './types';
import { emptyStudy, fold, localDate, mergeStudy, parseReference, refKey, validateReference, validateStudy } from './domain';
import { assetUrl, getBook, getManifest, getEditionCatalog, editionDataPath, editionPreset, presetEditionId, sourceCredit } from './data';
import { READING_POSITION_KEY, readReadingPosition, resolveReadingPosition, serializeReadingPosition } from './reading-position';
import { downloadOfflineFiles, getOfflineManifest, inspectOfflineDownloads, removeOfflineDownloads } from './offline';
import { loadStudy, saveStudy } from './storage';
import { localeNames, translator } from './i18n';
import { dailyRefs, moods, plans, questionPrompts, reference } from './curation';
import { cloneCanvas, downloadBlob, drawShareCard, palettes, recordCard, saveCanvas } from './media';
import type { CardSize } from './media';
import Copilot from './Copilot';
import OfflineUpdate from './OfflineUpdate';
import { getPublication } from './publication';
import type { PublishedEditorial } from './publication';
import type { PassageRef } from './editorial';
import { VerseComparison } from './EditorialStudy';
import QuranReader from './QuranReader';
import EditionSources from './EditionSources';
import HistoricalLibrary from './HistoricalLibrary';
import { buildNotebook } from './notebook';
import ReviewedParaphrase from './ReviewedParaphrase';
import { defaultSearchOptions } from './search-query';
import type { SearchOptions } from './search-query';
import { loadSavedSearches, persistSavedSearches, saveSearch, removeSavedSearch } from './saved-search';
import type { SavedSearch } from './saved-search';
import { clearSearchHistory, loadSearchHistory, persistSearchHistory, recordSearchHistory, removeSearchHistory } from './search-history';
import type { SearchHistoryItem } from './search-history';
import { requirePermission } from './permissions';
// Source editions backing the reader's language choices.
const preferredReadingIds = ['eng-web', 'adigun-edition', 'deu1912', 'yor'];
const sourceReadingLanguages = [
  { id: 'eng-web', label: 'English' },
  { id: 'deu1912', label: 'Deutsch' },
  { id: 'yor', label: 'Yorùbá' },
  { id: 'spaonbv', label: 'Español' },
  { id: 'fra-lsg1910', label: 'Français' },
  { id: 'hausa2020', label: 'Hausa' },
  { id: 'igbo2020', label: 'Igbo' },
  { id: 'arb-vandyck', label: 'العربية' },
  { id: 'mya-judson1840', label: 'မြန်မာ' },
  { id: 'ces-kralicka1613', label: 'Čeština' },
  { id: 'hrv-saric', label: 'Hrvatski' },
  { id: 'nld-1917', label: 'Nederlands' },
  { id: 'ldb-duya2024', label: 'Duya' },
  { id: 'epo-londona', label: 'Esperanto' },
  { id: 'hat-1985', label: 'Kreyòl ayisyen' },
  { id: 'haw-1868', label: 'ʻŌlelo Hawaiʻi' },
  { id: 'ita-diodati1885', label: 'Italiano' },
  { id: 'lat-clementine1598', label: 'Latina' },
  { id: 'mdyeth', label: 'Male' },
  { id: 'rus-synodal', label: 'Русский' },
  { id: 'srp-danicic-karadzic', label: 'Српски' },
  { id: 'spa-simple2026', label: 'Español (Latinoamérica)' },
  { id: 'tdx-tandroy', label: 'Tandroy' },
  { id: 'thafb', label: 'ไทย' },
  { id: 'ton-revised-west', label: 'Lea faka-Tonga' },
  { id: 'ukr-kulish1905', label: 'Українська' },
  { id: 'vie-cadman', label: 'Tiếng Việt' },
];

const PersonalWorkspace = lazy(() => import('./workspace/PersonalWorkspace'));
const EditionWorkspace = lazy(() => import('./EditionWorkspace'));
const EvidenceScanner = lazy(() => import('./evidence/EvidenceScanner'));
const Projection = lazy(() => import('./Projection'));
const VerseDrop = lazy(() => import('./VerseDrop'));
import { assertCompletePassage, printPassage } from './print';
import ToolDirectory from './ToolDirectory';
import { parseRoute, routeHref } from './routing';
import './continuation.css';
import PrivateWorkspace from './PrivateWorkspace';
const FamilyArchive = lazy(() => import('./family/FamilyArchive'));
const AudioReader = lazy(() => import('./audio/AudioReader'));
const SupportResources = lazy(() => import('./SupportResources'));
const LawDiary = lazy(() => import('./LawDiary'));
const ContextCard = lazy(() => import('./context/ContextCard'));
const MinistryWorkspace = lazy(() => import('./ministry/MinistryWorkspace'));
const WidgetCard = lazy(() => import('./widget/WidgetCard'));
const SpeakerExplorer = lazy(() => import('./speakers/SpeakerExplorer'));
const editorialToolsEnabled = import.meta.env.DEV || import.meta.env.MODE === 'editorial';
const EditorialWorkbench = editorialToolsEnabled ? lazy(() => import('./editorial-workbench/EditorialWorkbench')) : null;
const LinguisticsWorkspace = lazy(() => import('./linguistics/LinguisticsWorkspace'));
const TimeTravel = lazy(() => import('./time-travel/TimeTravel'));
const NearbyRoom = lazy(() => import('./nearby/NearbyRoom'));
const BlindInterpretationWorkspace = lazy(() => import('./interpretation/BlindInterpretationWorkspace'));
const ConcordanceWorkspace = lazy(() => import('./concordance/ConcordanceWorkspace'));
const HebrewStudyWorkspace = lazy(() => import('./original-language/HebrewStudyWorkspace'));
const GreekStudyWorkspace = lazy(() => import('./greek-language/GreekStudyWorkspace'));
const GospelWorkspace = lazy(() => import('./gospels/GospelWorkspace'));
const MultiPassageCards = lazy(() => import('./sharing/MultiPassageCards'));
import SourceChapter from './reader/SourceChapter';
import ReadingSession from './reading-session/ReadingSession';
import CommandPalette from './commands/CommandPalette';
import type { PaletteCommand } from './commands/model';
import ReaderLayouts from './reader-layouts/ReaderLayouts';
import type { ComparisonPane, ReaderLayoutSettings, SourceAppearance } from './reader-layouts/model';
import { initialSourceAppearance, SOURCE_APPEARANCE_KEY } from './reader-layouts/appearance';
import { validateLayoutSources } from './reader-layouts/sources';

const defaultPrefs: Preferences = { locale:'en',preset:'en',theme:'observatory',fontSize:20,lineHeight:1.8,focus:false };
function initialPrefs(): Preferences { try { const p = JSON.parse(localStorage.getItem('adigun-bible-preferences') || '{}') as Partial<Preferences>; return { locale: ['en','de','yo','pcm'].includes(p.locale || '') ? p.locale! : 'en', preset:['en','de','yo','pcm'].includes(p.preset || '') ? p.preset! : 'en', theme:['observatory','light','parchment','night','retro'].includes(p.theme || '') ? p.theme! : 'observatory', fontSize:typeof p.fontSize === 'number' ? Math.min(28,Math.max(16,p.fontSize)) : 20, lineHeight:typeof p.lineHeight === 'number' ? Math.min(2.2,Math.max(1.5,p.lineHeight)) : 1.8,focus:p.focus === true }; } catch { return defaultPrefs; } }
function routeState() {
  const route = parseRoute(location.hash);
  return route.view === 'editorial-workbench' && !editorialToolsEnabled
    ? { ...route, view: 'tools' as const }
    : route;
}
function savedReference(r:Reference):Reference {return {...r,editionId:r.editionId||'eng-web'};}
function referenceLabel(r: Reference, manifest: Manifest | null) { return `${manifest?.books.find(b => b.id === r.bookId)?.name || r.bookId} ${r.chapter}:${r.verse}${r.endVerse && r.endVerse !== r.verse ? `–${r.endVerse}` : ''}`; }
function bibleDownloadPaths(manifest:Manifest, bookId:string, all:boolean) {
  const id=manifest.edition.id;
  const paths=(all?manifest.books.map(book=>editionDataPath(id,`books/${book.id}.json`)):[editionDataPath(id,`books/${bookId}.json`)]);
  paths.push(editionDataPath(id,'manifest.json'),'data/manifest.json','data/editions/catalog.json','data/editions/rights-register.json','data/editorial.json');
  if(manifest.edition.noticePath)paths.push(`data/editions/${manifest.edition.noticePath}`);
  if(all)paths.push(editionDataPath(id,'search-index.json'));
  return [...new Set(paths)];
}
const downloadSize=(bytes:number|null)=>bytes===null?'Size unavailable':bytes<1048576?`${Math.ceil(bytes/1024)} KB`:`${(bytes/1048576).toFixed(1)} MB`;
const navigation = [{id:'home',icon:LayoutGrid},{id:'read',icon:BookOpen},{id:'compare',icon:Globe},{id:'law-diary',icon:BookMarked},{id:'discover',icon:Compass},{id:'plans',icon:ListChecks},{id:'saved',icon:Bookmark},{id:'tools',icon:NotebookPen},{id:'questions',icon:MessageCircle},{id:'library',icon:Library},{id:'atlas',icon:BookMarked}] as const;
function PassagePreview({ passage, manifest, onOpen }: { passage: Reference; manifest: Manifest; onOpen:(r:Reference)=>void }) {
  const [text, setText] = useState(''), [error, setError] = useState(''), [source, setSource] = useState(manifest);
  const editionId = passage.editionId || manifest.edition.id;
  useEffect(() => { let active = true; setText(''); setError(''); Promise.all([getBook(passage.bookId,editionId),getManifest(editionId)]).then(([b,m]) => { if (active) { setSource(m); setText(b.chapters.find(c => c.number === passage.chapter)?.verses.filter(v => v.number >= passage.verse && v.number <= (passage.endVerse || passage.verse)).map(v => v.text).join(' ') || 'This reference has no source wording in this edition.'); } }).catch(e => { if(active)setError(e.message); }); return () => {active=false;}; }, [editionId,passage.bookId,passage.chapter,passage.verse,passage.endVerse]);
  return <button className="passage-preview" onClick={() => onOpen({...passage,editionId})}><span className="reference-label">{referenceLabel(passage,source)} <ArrowRight size={15}/></span><p lang={source.edition.language}>{error || text || 'Opening passage…'}</p><small>{source.edition.name}</small></button>;
}
export default function App() {
  useEffect(() => { const update=()=>document.documentElement.classList.add('hb-reading-studio'); update(); window.addEventListener('hashchange',update); return()=>{window.removeEventListener('hashchange',update);document.documentElement.classList.remove('hb-reading-studio');}; }, []);
  const [homeView,setHomeView] = useState<'overview'|'guide'|'films'>('overview');
  const [sampleOffset,setSampleOffset] = useState(0);
  const homeFilm = useRef<HTMLVideoElement>(null);
  useEffect(()=>{if(homeView!=='films')homeFilm.current?.pause();},[homeView]);
  const [route, setRoute] = useState(routeState), [manifest,setManifest] = useState<Manifest|null>(null), [book,setBook] = useState<Book|null>(null);
  const [error,setError] = useState(''), [loading,setLoading] = useState(true), [prefs,setPrefs] = useState<Preferences>(initialPrefs);
  // The entrance uses the same native preference state; it never mounts a second reader.
  useEffect(() => {
    const update = (event: Event) => {
      const detail = (event as CustomEvent<{locale?: string;theme?: string}>).detail;
      if (!detail || typeof detail !== 'object') return;
      setPrefs(previous => ({...previous,
        ...(['en','de','yo','pcm'].includes(detail.locale || '') ? {locale:detail.locale as Preferences['locale']} : {}),
        ...(['observatory','light','parchment','night','retro'].includes(detail.theme || '') ? {theme:detail.theme as Preferences['theme']} : {})}));
    };
    window.addEventListener('adigunaibible:cinema-preferences', update);
    return () => window.removeEventListener('adigunaibible:cinema-preferences', update);
  }, []);
  const [availableEditions,setAvailableEditions] = useState<Edition[]>([]);
  const [study,setStudy] = useState<StudyState>(emptyStudy), [storageReady,setStorageReady] = useState(false), [saveStatus,setSaveStatus] = useState('Opening device storage…');
  const [accountAvatar,setAccountAvatar]=useState<string|null>(null);
  const studyRevision=useRef(0);
  const latestStudy=useRef(study);
  const pendingStudyReplacement=useRef<Promise<void> | null>(null);
  const [commandOpen,setCommandOpen] = useState(false), [layoutsOpen,setLayoutsOpen] = useState(false);
  const [shareFontPending, setShareFontPending] = useState(false);
  const [sourceAppearance,setSourceAppearance] = useState<SourceAppearance>(initialSourceAppearance);
  const [appearanceWarning,setAppearanceWarning] = useState('');
  const [sidebar,setSidebar] = useState(false), [bookFilter,setBookFilter] = useState(''), [testament,setTestament] = useState<'old'|'new'>('old');
  const [compact,setCompact] = useState(()=>window.matchMedia('(max-width:1050px)').matches);
  const [inspector,setInspector] = useState<'context'|'source'|'notes'>('context'), [showInspector,setShowInspector] = useState(()=>!window.matchMedia('(max-width:1050px)').matches);
  const [publication,setPublication] = useState<PublishedEditorial|null>(null), [quranRef,setQuranRef] = useState<PassageRef|null>(null);
  const [toast,setToast] = useState(''), [query,setQuery] = useState(''), [searchOpen,setSearchOpen] = useState(false), [searchResults,setSearchResults] = useState<SearchResult[]>([]), [searchTotal,setSearchTotal] = useState(0), [searchBusy,setSearchBusy] = useState(false), [searchError,setSearchError] = useState('');
  const [searchOptions,setSearchOptions]=useState<SearchOptions>(defaultSearchOptions);
  const [savedSearches,setSavedSearches]=useState<SavedSearch[]>([]),[searchHistory,setSearchHistory]=useState<SearchHistoryItem[]>([]),[privateSearchResults,setPrivateSearchResults]=useState<{kind:string;label:string;text:string;ref?:Reference}[]>([]),[privateSearchMessage,setPrivateSearchMessage]=useState('');
  const historyWrite=useRef<Promise<void>>(Promise.resolve());
  const downloadAbort=useRef<AbortController|null>(null);
  const [downloadBusy,setDownloadBusy]=useState(false),[downloadSizes,setDownloadSizes]=useState<{book:number|null;all:number|null}>({book:null,all:null});
  const [online,setOnline] = useState(navigator.onLine), [downloadStatus,setDownloadStatus] = useState(''), [downloaded,setDownloaded] = useState<string[]>([]);
  const [mood,setMood] = useState('anxious'), [planId,setPlanId] = useState('steady'), [savedTab,setSavedTab] = useState<'bookmarks'|'notes'>('bookmarks'), [journalText,setJournalText] = useState('');
  const [shareSize,setShareSize] = useState<CardSize>('story'), [sharePalette,setSharePalette] = useState<keyof typeof palettes>('gold'), [shareError,setShareError] = useState(''), [videoProgress,setVideoProgress] = useState<number|null>(null);
  const speechGeneration = useRef(0);
  const [voices,setVoices] = useState<SpeechSynthesisVoice[]>([]), [voiceIndex,setVoiceIndex] = useState(0), [speechRate,setSpeechRate] = useState(1), [speechOpen,setSpeechOpen] = useState(false), [speaking,setSpeaking] = useState(false), [paused,setPaused] = useState(false);
  const [importPreview,setImportPreview] = useState<StudyState|null>(null), [info,setInfo] = useState<'privacy'|'accessibility'|'help'|null>(null);
  const shareRevision = useRef(0), sharePrepared = useRef<{revision:number;identity:string;canvas:HTMLCanvasElement}|null>(null);
  const canvas = useRef<HTMLCanvasElement>(null), videoAbort = useRef<AbortController|null>(null), searchInput = useRef<HTMLInputElement>(null), importInput = useRef<HTMLInputElement>(null), worker = useRef<Worker|null>(null), searchId = useRef(0);
  const inspectorIsModal = compact && showInspector && ['read','compare'].includes(route.view);
  const modalOpen = searchOpen || !!importPreview || !!info || inspectorIsModal || commandOpen || layoutsOpen;
  const resumed = useRef(false), pendingScroll = useRef<number|null>(null);
  const [positionWarning,setPositionWarning] = useState('');
  const [preferredEdition, setPreferredEdition] = useState(() => {
    try { return localStorage.getItem(privateKey('adigun-reading-edition')); } catch { return null; }
  });
  const activeEditionId = route.ref.editionId || preferredEdition || presetEditionId(prefs.preset);
  useEffect(() => {
    if (!route.ref.editionId) return;
    setPreferredEdition(route.ref.editionId);
    try { localStorage.setItem(privateKey('adigun-reading-edition'), route.ref.editionId); } catch { /* session preference still works */ }
  }, [route.ref.editionId]);
  useEffect(() => {
    if (!modalOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = document.querySelector<HTMLElement>('.dialog-backdrop [role="dialog"]') || document.querySelector<HTMLElement>('.inspector[role="dialog"]');
    if (!dialog) return;
    const oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
    const focusable = () => [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')].filter(el => el.getClientRects().length > 0);
    (dialog.querySelector<HTMLElement>('[data-command-search], [data-layout-name]:not(:disabled)') || focusable()[0] || dialog).focus();
    const trap = (event: KeyboardEvent) => {
      if (event.isComposing || event.key === 'Process') return;
      if (event.key === 'Escape' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) { event.preventDefault(); setCommandOpen(false); setLayoutsOpen(false); setSearchOpen(false); setImportPreview(null); setInfo(null); if(inspectorIsModal)setShowInspector(false); }
      if (event.key !== 'Tab') return;
      const controls = focusable(), first = controls[0], last = controls.at(-1);
      if (!first) { event.preventDefault(); dialog.focus(); return; }
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', trap, true);
    return () => { document.removeEventListener('keydown', trap, true); document.body.style.overflow=oldOverflow; if (previous?.isConnected) previous.focus(); };
  }, [modalOpen, searchOpen, info, importPreview, inspectorIsModal, commandOpen, layoutsOpen]);
  const t = translator(prefs.locale);
  const current = useMemo(() => ({...route.ref,editionId:activeEditionId}),[route.ref,activeEditionId]);
  const [comparisonPanes,setComparisonPanes] = useState<ComparisonPane[]>(() => [{id:activeEditionId,linked:true,bookId:current.bookId,chapter:current.chapter},{id:'deu1912',linked:true,bookId:current.bookId,chapter:current.chapter}]);
  const chapter = book?.id === current.bookId ? book.chapters.find(c => c.number === current.chapter) : undefined;
  const selectedVerses = useMemo(() => chapter?.verses.filter(v => (v.endNumber ?? v.number) >= current.verse && v.number <= (current.endVerse || current.verse)) || [], [chapter,current.verse,current.endVerse]);
  const selectedLabel = referenceLabel(current,manifest), selectedText = selectedVerses.map(v => v.text).join(' ');
  const chapterEnd = (chapter?.verses.at(-1)?.endNumber ?? chapter?.verses.at(-1)?.number) || 1;
  const currentNote = study.notes.find(n => refKey(n.ref) === refKey(current));
  const readingView = route.view === 'read' || route.view === 'compare';
  const notify = useCallback((message: string) => setToast(message), []);
  const permittedHash = useRef(location.hash);
  const requestedHash = useRef<string | null>(null);
  const navigate = useCallback((view: View, r:Reference = current) => {
    const nextHash = routeHref(view, r, activeEditionId);
    if (nextHash !== location.hash && !window.dispatchEvent(new Event('adigun:before-navigation', { cancelable: true }))) return false;
    requestedHash.current = nextHash;
    location.hash = nextHash;
    setSidebar(false);
    return true;
  }, [current,activeEditionId]);
  const openPassage = useCallback((r:Reference) => navigate(route.view === 'compare' && !r.editionId ? 'compare' : 'read',r),[navigate,route.view]);
  useEffect(() => {
    const request = (event: Event) => {
      const detail = (event as CustomEvent<{view?:unknown}>).detail;
      if (!detail || typeof detail !== 'object' || Object.keys(detail).length !== 1 || typeof detail.view !== 'string') return;
      if (['read','compare','concordance','hebrew-study','greek-study','saved','sources'].includes(detail.view)) navigate(detail.view as View,current);
    };
    window.addEventListener('adigunaibible:cinema-navigate',request);
    return () => window.removeEventListener('adigunaibible:cinema-navigate',request);
  },[navigate,current]);

  useEffect(() => { let active=true; getEditionCatalog().then(catalog=>{if(active)setAvailableEditions(catalog.editions.filter(edition=>edition.corpus==='bible'));}).catch(()=>{if(active)setAvailableEditions([]);}); return()=>{active=false;}; },[]);
  const readingSelection = useRef(0);
  async function changeEdition(editionId:string) {
    const selection = ++readingSelection.current;
    try {
      const next=await getManifest(editionId), selected=next.books.find(item=>item.id===current.bookId) || next.books[0];
      if (selection !== readingSelection.current) return;
      if(!selected) throw new Error('This edition has no available books.');
      const chapterNumber=Math.min(current.chapter,selected.chapters), verseCount=selected.verseCounts[chapterNumber-1] || 1;
      const oldTestamentCount=next.edition.canonProfile?.oldTestamentBookCount??39;
      setTestament(next.books.some((_,index)=>index<oldTestamentCount)?'old':'new');
      setError(''); setPrefs(p=>({...p,preset:editionPreset(editionId)}));
      if (navigate('read',{bookId:selected.id,chapter:chapterNumber,verse:Math.min(current.verse,verseCount),editionId})) setReadingTone(null);
    } catch (cause) {
      if (selection === readingSelection.current) notify(cause instanceof Error?cause.message:'That Bible version is not available.');
    }
  }
  const [readingTranslation, setReadingTranslation] = useState<{ passage: string; rows: { number: number; text: string }[] } | null>(null);
  const [translationError, setTranslationError] = useState<{ key: string; limited: boolean } | null>(null);
  const [translationAttempt, setTranslationAttempt] = useState(0);
  const translationCache = useRef(new Map<string, { number: number; text: string }[]>());
  const [readingTone, setReadingTone] = useState<string | null>(() => {
    try { const tone = localStorage.getItem(privateKey('adigun-reading-tone')); return tone === 'pcm' ? tone : null; } catch { return null; }
  });
  useEffect(() => { try { localStorage.setItem(privateKey('adigun-reading-tone'), readingTone ?? ''); } catch { /* session preference still works */ } }, [readingTone]);
  const readingPidgin = readingTone === 'pcm' && activeEditionId === 'eng-web' && route.view === 'read';
  const editionLanguage = availableEditions.find(edition => edition.id === activeEditionId)?.language;
  const selectedLanguage = readingPidgin ? 'pcm'
    : activeEditionId === 'adigun-edition' || editionLanguage === 'en' ? 'eng-web'
    : editionLanguage === 'de' ? 'deu1912'
    : editionLanguage === 'yo' ? 'yor'
    : sourceReadingLanguages.some(language => language.id === activeEditionId) ? activeEditionId : '';
  const translationPassage = refKey(current);
  const { bookId, chapter: translationChapter, verse, endVerse } = current;
  useEffect(() => {
    if (!readingPidgin || (endVerse ?? verse) - verse >= 8) return;
    const controller = new AbortController();
    setTranslationError(null);
    const key = translationPassage;
    const cached = translationCache.current.get(key);
    setReadingTranslation({ passage: translationPassage, rows: cached ?? [] });
    if (cached) return;
    fetch('/api/reader-translation', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookId, chapter: translationChapter, verse, endVerse, tone: 'pcm' }),
      signal: controller.signal,
    }).then(response => {
      if (!response.ok) throw response;
      return response.json();
    }).then(rows => {
      if (controller.signal.aborted) return;
      const cache = translationCache.current;
      if (cache.size >= 100) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      cache.set(key, rows);
      setReadingTranslation({ passage: translationPassage, rows });
    }).catch(error => {
      if (!controller.signal.aborted) {
        setReadingTranslation(null);
        setTranslationError({ key, limited: error instanceof Response && error.status === 429 });
      }
    });
    return () => controller.abort();
  }, [bookId, translationChapter, verse, endVerse, translationPassage, readingPidgin, translationAttempt]);

  async function changeReadingLanguage(languageId: string) {
    const selection = ++readingSelection.current;
    const fromHash = location.hash;
    const editionId = languageId === 'pcm' ? 'eng-web' : languageId;
    try {
      const next = await getManifest(editionId);
      if (selection !== readingSelection.current || fromHash !== location.hash) return;
      const passage = { ...current, editionId };
      if (!validateReference(passage, next.books, editionId)) {
        notify('This passage is unavailable in that language or tone.');
        return;
      }
      if (navigate('read', passage)) setReadingTone(languageId === 'pcm' ? 'pcm' : null);
    } catch {
      if (selection === readingSelection.current) notify('Could not open that language.');
    }
  }
  function openQuran(ref:PassageRef){setQuranRef(ref);navigate('library',current);}
  useEffect(() => {
    try { localStorage.setItem(SOURCE_APPEARANCE_KEY, JSON.stringify(sourceAppearance)); }
    catch { setAppearanceWarning('Reading appearance could not be saved on this device. These choices still apply for this visit.'); }
  }, [sourceAppearance]);
  useEffect(()=>{getPublication().then(setPublication);},[]);
  useEffect(()=>{const query=window.matchMedia('(max-width:1050px)');const change=()=>{setCompact(query.matches);if(query.matches)setShowInspector(false);};query.addEventListener('change',change);return()=>query.removeEventListener('change',change);},[]);
  useEffect(()=>{if(showInspector&&inspector==='notes'&&!commandOpen&&!layoutsOpen&&!searchOpen&&!info&&!importPreview)document.getElementById('verse-note')?.focus();},[showInspector,inspector,current.bookId,current.chapter,current.verse]);
  useEffect(() => {
    const onHash = () => {
      const nextHash = location.hash;
      if (requestedHash.current !== nextHash && !window.dispatchEvent(new Event('adigun:before-navigation', { cancelable: true }))) {
        history.replaceState(history.state, '', `${location.pathname}${location.search}${permittedHash.current}`);
        return;
      }
      requestedHash.current = null;
      permittedHash.current = nextHash;
      setRoute(routeState());
    };
    window.addEventListener('hashchange', onHash);
    const onGospelSelection = () => { if (routeState().view === 'gospels') permittedHash.current = location.hash; };
    window.addEventListener('adigun:gospel-selection', onGospelSelection);
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener('adigun:gospel-selection', onGospelSelection); };
  }, []);
  useEffect(() => { loadStudy().then(s => { latestStudy.current=s;setStudy(s);setStorageReady(true);setSaveStatus('Saved on this device'); }).catch(e => setSaveStatus(e.message)); }, []);
  useEffect(() => { loadSavedSearches().then(setSavedSearches).catch(e => setPrivateSearchMessage(e instanceof Error ? e.message : 'Saved searches are unavailable.')); loadSearchHistory().then(setSearchHistory).catch(e => setPrivateSearchMessage(e instanceof Error ? e.message : 'Search history is unavailable.')); }, []);
  useEffect(() => { let active=true; setLoading(true); setError(''); setBook(null); setManifest(null); getManifest(activeEditionId).then(m => { if(active)setManifest(m); }).catch(e => { if(active){setError(e.message);setLoading(false);} }); return () => {active=false;}; },[activeEditionId]);
  useEffect(() => { if(route.ref.editionId && presetEditionId(prefs.preset)!==activeEditionId && ['eng-web','deu1912','yor'].includes(activeEditionId)) setPrefs(p => ({...p,preset:editionPreset(activeEditionId)})); },[route.ref.editionId,activeEditionId,prefs.preset]);
  useEffect(() => { if(!manifest || manifest.edition.id!==activeEditionId || resumed.current)return; resumed.current=true; let raw:string|null=null; try{raw=localStorage.getItem(privateKey(READING_POSITION_KEY));}catch{setPositionWarning('This browser cannot save your reading position.');} const saved=readReadingPosition(raw,manifest.books,activeEditionId); const selected=resolveReadingPosition(location.hash,saved,manifest.books,activeEditionId); if(selected.source==='saved' && selected.position){setRoute(r=>({...r,ref:selected.position!.ref})); if(['read','compare'].includes(route.view))pendingScroll.current=selected.position.scrollY??null;} },[manifest,activeEditionId,route.view]);
  useEffect(() => { if (!manifest || manifest.edition.id!==activeEditionId) return; if (!validateReference(current,manifest.books,activeEditionId)) { setError('That reference does not exist in this edition. Choose an available book and chapter.');setLoading(false);return; } let active = true; setLoading(true);setError('');getBook(current.bookId,activeEditionId).then(b => { if (active) { setBook(b);setLoading(false); } }).catch(e => { if (active) { setError(e.message);setLoading(false); } }); return () => { active = false; }; }, [manifest,activeEditionId,current.bookId,current.chapter,current.verse,current.endVerse]);
  useEffect(() => { if(loading || !readingView || !chapter)return; const frame=requestAnimationFrame(()=>{if(pendingScroll.current!==null){window.scrollTo({top:pendingScroll.current,behavior:'auto'});pendingScroll.current=null;}else document.getElementById(`verse-${current.verse}`)?.scrollIntoView({block:'nearest',behavior:'auto'});}); return()=>cancelAnimationFrame(frame); },[loading,readingView,chapter,current.verse]);
  useEffect(() => { if(!manifest || manifest.edition.id!==activeEditionId || !readingView || !validateReference(current,manifest.books,activeEditionId))return; let timer:ReturnType<typeof setTimeout>|undefined; const persist=()=>{const raw=serializeReadingPosition({schemaVersion:1,ref:current,preset:prefs.preset,scrollY:window.scrollY},manifest.books,activeEditionId);try{if(raw)localStorage.setItem(privateKey(READING_POSITION_KEY),raw);}catch{setPositionWarning('This browser cannot save your reading position.');}}; const onScroll=()=>{clearTimeout(timer);timer=setTimeout(persist,150);}; persist(); window.addEventListener('scroll',onScroll,{passive:true});window.addEventListener('pagehide',persist);return()=>{clearTimeout(timer);persist();window.removeEventListener('scroll',onScroll);window.removeEventListener('pagehide',persist);}; },[manifest,activeEditionId,readingView,current,prefs.preset]);
  useEffect(() => { document.documentElement.dataset.theme = prefs.theme; document.documentElement.lang = prefs.locale; try { localStorage.setItem('adigun-bible-preferences',JSON.stringify(prefs)); } catch { setAppearanceWarning('Reading appearance could not be saved on this device. These choices still apply for this visit.'); } }, [prefs]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''),5000); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => {
    const status = () => setOnline(navigator.onLine);
    window.addEventListener('online',status); window.addEventListener('offline',status);
    // A network change can arrive between the first render and effect subscription.
    status();
    return () => { window.removeEventListener('online',status); window.removeEventListener('offline',status); };
  }, []);
  useEffect(() => {
    const shortcut = (event:KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || event.shiftKey) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        if (!commandOpen && (modalOpen || document.querySelector('[role="dialog"]'))) return;
        event.preventDefault(); setCommandOpen(open => !open); setSidebar(false);
      } else if (event.key === 'Escape' && !event.ctrlKey && !event.metaKey && !modalOpen) setSidebar(false);
    };
    window.addEventListener('keydown',shortcut);
    return () => window.removeEventListener('keydown',shortcut);
  }, [commandOpen,modalOpen]);
  useEffect(() => { worker.current = new Worker(new URL('./search.worker.ts',import.meta.url),{type:'module'}); worker.current.onmessage = ({data}) => { if (data.id !== searchId.current) return;setSearchBusy(false);setSearchResults(data.results || []);setSearchTotal(data.total || 0);setSearchError(data.error || ''); };return () => worker.current?.terminate(); }, []);
  useEffect(() => { if (!('speechSynthesis' in window)) return; const update = () => { const available = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().split('-')[0] === (manifest?.edition.language || 'en').toLowerCase().split('-')[0]); setVoices(available); setVoiceIndex(previous => previous < available.length ? previous : 0); };update();speechSynthesis.addEventListener('voiceschanged',update);return () => { speechSynthesis.removeEventListener('voiceschanged',update);speechSynthesis.cancel(); }; }, [manifest?.edition.language]);
  useEffect(() => { speechGeneration.current++; if ('speechSynthesis' in window) speechSynthesis.cancel();setSpeaking(false);setPaused(false); return () => { speechGeneration.current++; if ('speechSynthesis' in window) speechSynthesis.cancel(); }; }, [current.bookId,current.chapter,current.verse,current.endVerse,current.editionId,route.view]);
  const inspectDownloads = useCallback(async () => { if(!('caches' in window))return;const prefix=editionDataPath(activeEditionId,'books/');const paths=await inspectOfflineDownloads(assetUrl(''));setDownloaded(paths.filter(path=>path.startsWith(prefix)&&path.endsWith('.json')).map(path=>path.slice(prefix.length,-5))); },[activeEditionId]);
  useEffect(() => { inspectDownloads().catch(() => undefined); }, [inspectDownloads,book]);
  const shareIdentity = [activeEditionId,manifest?.edition.sha256,current.bookId,current.chapter,current.verse,current.endVerse,shareSize,sharePalette].join(':');
  useEffect(() => {
    const revision = ++shareRevision.current; sharePrepared.current = null; videoAbort.current?.abort();
    if (route.view !== 'share' || !canvas.current || !manifest) return;
    let active = true; const target = canvas.current;
    target.getContext('2d')?.clearRect(0, 0, target.width, target.height);
    setShareFontPending(true); setShareError('');
    void (async () => {
      try {
        assertCompletePassage(selectedVerses, current);
        await ensureSourceFont(manifest.edition.language, selectedVerses.map(verse => verse.text).join(' '));
        if (!active) return;
        drawShareCard(target, selectedVerses, selectedLabel, manifest.edition.name, shareSize, sharePalette, sourceCredit(manifest.edition), manifest.edition.language);
        sharePrepared.current = { revision, identity: shareIdentity, canvas: target };
      } catch (error) {
        if (active) { target.getContext('2d')?.clearRect(0, 0, target.width, target.height); setShareError(error instanceof Error ? error.message : 'Cannot prepare card.'); }
      } finally { if (active) setShareFontPending(false); }
    })();
    return () => { active = false; sharePrepared.current = null; videoAbort.current?.abort(); };
  }, [route.view,selectedVerses,selectedLabel,manifest,shareSize,sharePalette,current,shareIdentity]);
  useEffect(() => () => videoAbort.current?.abort(), []);
  function publishStudy(next: StudyState) {
    latestStudy.current = next;
    setStudy(next);
  }
  function persistStudy(next: StudyState) {
    const revision = ++studyRevision.current;
    setSaveStatus('Saving…');
    return saveStudy(next).then(() => {
      if (revision === studyRevision.current) setSaveStatus('Saved on this device');
    }).catch(error => {
      if (revision === studyRevision.current) setSaveStatus(error.message);
      throw error;
    });
  }
  async function replaceStudy(next: StudyState) {
    if (pendingStudyReplacement.current) throw new Error('A study backup or deletion is already being saved.');
    const replacement = persistStudy(next).then(() => publishStudy(next));
    pendingStudyReplacement.current = replacement;
    try {
      await replacement;
    } finally {
      pendingStudyReplacement.current = null;
    }
  }
  function updateStudy(action: (current: StudyState) => StudyState) {
    if (!storageReady) {
      notify('Device study storage is still opening or unavailable. Wait for its status before saving.');
      return false;
    }
    if (pendingStudyReplacement.current) {
      notify('Wait for the current study backup or deletion to finish.');
      return false;
    }
    const next = action(latestStudy.current);
    publishStudy(next);
    void persistStudy(next).catch(() => { /* The save status reports the error. */ });
    return true;
  }
  function toggleBookmark(r:Reference = current) { const saved=savedReference(r);return updateStudy(s => ({...s,bookmarks:s.bookmarks.some(b => refKey(b) === refKey(saved)) ? s.bookmarks.filter(b => refKey(b) !== refKey(saved)) : [...s.bookmarks,saved]})); }
  function toggleHighlight(r:Reference) { const key = refKey(r);updateStudy(s => ({...s,highlights:s.highlights.includes(key) ? s.highlights.filter(k => k !== key) : [...s.highlights,key]})); }
  function writeNote(text:string) { updateStudy(s => { const old = s.notes.find(n => refKey(n.ref) === refKey(current));const n = {id:old?.id || crypto.randomUUID(),ref:current,text,updatedAt:new Date().toISOString()};return {...s,notes:[...s.notes.filter(n => refKey(n.ref) !== refKey(current)),n]}; }); }
  async function persistSearches(next:SavedSearch[]) { await persistSavedSearches(next);setSavedSearches(next); }
  function queueHistoryChange(change:(items:SearchHistoryItem[])=>SearchHistoryItem[]) { historyWrite.current=historyWrite.current.then(async()=>{const current=await loadSearchHistory();const next=change(current);await persistSearchHistory(next);setSearchHistory(next);}).catch(error=>{setPrivateSearchMessage(error instanceof Error?error.message:'Search history could not be updated.');});return historyWrite.current; }
  function rememberSearch(text:string,options:SearchOptions) { const item:SearchHistoryItem={id:crypto.randomUUID(),query:text,editionId:activeEditionId,options,searchedAt:new Date().toISOString()};void queueHistoryChange(items=>recordSearchHistory(items,item)); }
  async function saveCurrentSearch() { if(!manifest||!query.trim())return;const name=window.prompt('Name this saved search (up to 80 characters):');if(name===null)return;const now=new Date().toISOString();const item:SavedSearch={id:crypto.randomUUID(),name,query,editionId:activeEditionId,options:searchOptions,createdAt:now,updatedAt:now};try{await persistSearches(saveSearch(savedSearches,item));notify('Search saved privately on this device.');}catch(error){notify(error instanceof Error?error.message:'Could not save this search.');} }
  function searchPrivateStudy(text:string) { const needle=fold(text.trim());if(!needle){setPrivateSearchResults([]);setPrivateSearchMessage('Enter words to search your private study.');return;}const matches:{kind:string;label:string;text:string;ref?:Reference}[]=[];for(const note of study.notes)if(fold(note.text).includes(needle))matches.push({kind:'Note',label:referenceLabel(note.ref,manifest),text:note.text,ref:note.ref});for(const entry of study.journal)if(fold(entry.text).includes(needle))matches.push({kind:'Question',label:new Date(entry.createdAt).toLocaleDateString(),text:entry.text});for(const ref of study.bookmarks)if(fold(referenceLabel(ref,manifest)).includes(needle))matches.push({kind:'Bookmark',label:referenceLabel(ref,manifest),text:'Saved passage',ref});setPrivateSearchResults(matches.slice(0,100));setPrivateSearchMessage(matches.length?`${matches.length} private matches${matches.length>100?' · showing first 100':''}.`:'No matching private notes, questions, or bookmarks.'); }
  function search(text:string, options:SearchOptions=searchOptions) { if (!manifest || !text.trim()) return;setPrivateSearchResults([]);setPrivateSearchMessage('');setQuery(text); const parsed = parseReference(text,manifest.books);if(parsed){openPassage(parsed);setSearchOpen(false);return;}rememberSearch(text,options);setSearchOpen(true);setSearchError('');setSearchResults([]);setSearchBusy(true);searchId.current++;worker.current?.postMessage({query:text,bookId:options.bookId,id:searchId.current,base:assetUrl(''),editionId:activeEditionId,options}); }
  function openReference(text:string) { const parsed = manifest && parseReference(text,manifest.books);if(parsed) openPassage(parsed);else notify('Enter an available reference, such as Genesis 1:1 or John 3:16.'); }
  function turnChapter(direction:number) { if(!manifest) return;const i = manifest.books.findIndex(b => b.id === current.bookId); const next = current.chapter + direction;if(next < 1 && i>0) openPassage(reference(manifest.books[i-1].id,manifest.books[i-1].chapters));else if(next > manifest.books[i].chapters && i<manifest.books.length-1) openPassage(reference(manifest.books[i+1].id,1));else if(next>=1 && next<=manifest.books[i].chapters) openPassage(reference(current.bookId,next)); }
  async function copyPassage() { try{if(!manifest)return;assertCompletePassage(selectedVerses,current);await requirePermission(manifest.edition,'documentExport');}catch(error){notify(error instanceof Error?error.message:'Copy permission is unavailable.');return;} if(!selectedText.trim()){notify('This reference has no source wording to copy.');return;} const text = `${selectedText}\n\n${selectedLabel} — ${manifest?.edition.name}\n${manifest ? sourceCredit(manifest.edition) : ''}`;try { await navigator.clipboard.writeText(text);notify('Passage and attribution copied.'); }catch { downloadBlob(new Blob([text],{type:'text/plain;charset=utf-8'}),'Bible-passage.txt');notify('Clipboard unavailable. Downloaded the passage as text.'); } }
  useEffect(()=>{let active=true;setDownloadSizes({book:null,all:null});if(!manifest)return;getOfflineManifest(assetUrl('')).then(meta=>{const size=(all:boolean)=>bibleDownloadPaths(manifest,current.bookId,all).reduce((total,path)=>total+(meta.files[path]?.bytes||0),0);if(active)setDownloadSizes({book:size(false),all:size(true)});}).catch(()=>undefined);return()=>{active=false;};},[manifest,current.bookId]);
  async function downloadBooks(all = false) {
    if(downloadBusy)return;
    if(!manifest || !('caches' in window)){notify('Offline downloads are unavailable in this browser.');return;}
    try{await requirePermission(manifest.edition,'offline');}catch(error){notify(error instanceof Error?error.message:'Offline permission is unavailable.');return;}
    const controller=new AbortController();downloadAbort.current=controller;setDownloadBusy(true);setDownloadStatus('Preparing verified download…');
    try { await downloadOfflineFiles(assetUrl(''),bibleDownloadPaths(manifest,current.bookId,all),{packId:`${activeEditionId}:${all?'complete':current.bookId}`,signal:controller.signal,onProgress:(done,total)=>setDownloadStatus(`Verified ${done} of ${total} files`)});setDownloadStatus(all?`${manifest.edition.name} and its search index are available offline.`:`${book?.name||current.bookId} is available offline.`);await inspectDownloads(); }
    catch(e){setDownloadStatus(e instanceof Error?e.message:'Download failed. Previous downloads were preserved.');}
    finally{downloadAbort.current=null;setDownloadBusy(false);}
  }
  function exportBackup() { if(!storageReady){notify('Wait until saved study data has loaded before exporting.');return;} downloadBlob(new Blob([JSON.stringify(study,null,2)],{type:'application/json'}),`Adigun-AiBible-backup-${localDate()}.json`); }
  async function exportNotebook() { if(!storageReady){notify('Wait until saved study data has loaded before exporting.');return;} try{const text=await buildNotebook(study,{manifest:async(id)=>{const source=await getManifest(id);await requirePermission(source.edition,'documentExport');return source;},book:getBook});downloadBlob(new Blob([text],{type:'text/markdown;charset=utf-8'}),'Adigun-AiBible-notebook.md');notify('Notebook exported with private writing and available source attribution.');}catch(e){notify(e instanceof Error?e.message:'Notebook export failed.');} }
  async function readBackup(file?:File) { if(!file)return;try{if(file.size>5_000_000)throw new Error('Backup exceeds the 5 MB limit.');const data=validateStudy(JSON.parse(await file.text()));for(const r of [...data.bookmarks,...data.notes.map(n=>n.ref)]){const source=await getManifest(r.editionId||'eng-web');if(!validateReference(r,source.books,source.edition.id))throw new Error('A backup reference does not exist in its named edition.');}setImportPreview(data);}catch(e){notify(e instanceof Error?e.message:'Invalid backup. Your current data was not changed.');} }
  async function speak() {
    const run = ++speechGeneration.current;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    setSpeaking(false); setPaused(false);
    try {
      if (!manifest) return;
      assertCompletePassage(selectedVerses, current);
      await requirePermission(manifest.edition, 'tts');
      if (run !== speechGeneration.current) return;
      if (!('speechSynthesis' in window) || !voices[voiceIndex] || !selectedText) { notify('No matching voice for this edition is available on this device.'); return; }
      const utterance = new SpeechSynthesisUtterance(selectedText);
      utterance.voice = voices[voiceIndex]; utterance.rate = speechRate;
      utterance.onstart = () => { if (run === speechGeneration.current) setSpeaking(true); };
      utterance.onend = () => { if (run === speechGeneration.current) { setSpeaking(false); setPaused(false); } };
      utterance.onerror = () => { if (run === speechGeneration.current) { setSpeaking(false); setPaused(false); notify('Speech playback was interrupted or is unavailable.'); } };
      speechSynthesis.speak(utterance);
    } catch (error) { if (run === speechGeneration.current) notify(error instanceof Error ? error.message : 'Speech permission is unavailable.'); }
  }
  const plan = plans.find(p=>p.id===planId) || plans[0];
  const currentMood = moods.find(m=>m.id===mood) || moods[0];
  const dayPassage = dailyRefs[(Math.floor(Date.now()/86400000)+sampleOffset)%dailyRefs.length];
  const layoutSettings: ReaderLayoutSettings = {
    theme:prefs.theme, fontSize:prefs.fontSize, lineHeight:prefs.lineHeight, focus:prefs.focus,
    inspector, showInspector, source:sourceAppearance, panes:comparisonPanes
  };
  async function applyReaderLayout(settings:ReaderLayoutSettings, signal:AbortSignal) {
    const startHash = location.hash;
    const validated = await validateLayoutSources(settings);
    if (signal.aborted || location.hash !== startHash) throw new Error('The reader changed before this layout could be applied.');
    setPrefs(previous => ({...previous,theme:validated.theme,fontSize:validated.fontSize,lineHeight:validated.lineHeight,focus:validated.focus}));
    setSourceAppearance(validated.source); setComparisonPanes(validated.panes);
    setInspector(validated.inspector); setShowInspector(!compact && validated.showInspector);
    notify(compact && validated.showInspector ? 'Layout applied. Open the passage inspector when you need it on this screen.' : 'Reader layout applied.');
  }
  function openCommands() {
    if (modalOpen || document.querySelector('[role="dialog"]')) return;
    setSidebar(false); setCommandOpen(true);
  }
  function openLayouts() {
    if (document.querySelector('[role="dialog"]:not(.command-dialog)')) return;
    setCommandOpen(false); setSidebar(false); setLayoutsOpen(true);
  }
  function commandNavigate(view:View) {
    if (navigate(view,current)) requestAnimationFrame(() => document.getElementById('main')?.focus());
  }
  const cinemaReturnLabel={en:'Return to cinema',de:'Zurück zum Film',yo:'Padà sí fídíò',pcm:'Go back to cinema'}[prefs.locale];
  const selectedBookIndex = manifest?.books.findIndex(item => item.id === current.bookId) ?? -1;
  const readyToRead = !!manifest && !loading && !error && selectedBookIndex >= 0;
  const commands:PaletteCommand[] = [
    {id:'read',label:'Read Scripture',description:'Return to the current passage and its source edition.',keywords:'bible passage reader',disabled:!readyToRead,run:()=>commandNavigate('read')},
    {id:'search',label:'Search source text',description:'Find a reference or words in the selected edition.',keywords:'find verse reference',disabled:!manifest,run:()=>requestAnimationFrame(()=>searchInput.current?.focus())},
    {id:'law-diary',label:'Law Diary',description:'Open source-linked law, teaching and history studies.',keywords:'law Moses money apostles sermons',run:()=>commandNavigate('law-diary')},
    {id:'linguistics',label:'Original-language study',description:'Explore licensed historical lexicons and private wording experiments.',keywords:'Greek Hebrew Aramaic Strong lexicon',run:()=>commandNavigate('linguistics')},
    {id:'hebrew-study',label:'Hebrew and Aramaic source study',description:'Inspect exact source words, supplied morphology and reading alternatives.',keywords:'Hebrew Aramaic OSHB morphology lemma qere ketiv',run:()=>commandNavigate('hebrew-study')},
    {id:'greek-study',label:'Greek source study',description:'Inspect exact Greek source tokens, supplied parsing and literal lemma occurrences.',keywords:'Greek MorphGNT SBLGNT morphology parsing lemma',run:()=>commandNavigate('greek-study')},
    {id:'gospels',label:'Gospel comparison',description:'Read linked or independent Gospel passages with exact source wording.',keywords:'Matthew Mark Luke John Sower parallel synopsis',run:()=>commandNavigate('gospels')},
    {id:'concordance',label:'Edition concordance',description:'Count exact source words and phrases and follow their passages.',keywords:'concordance occurrences word phrase distribution',run:()=>commandNavigate('concordance')},
    {id:'time-travel',label:'Athens time travel',description:'Explore a source-linked schematic tour with a 2D alternative.',keywords:'Athens Acts history tour 3D',run:()=>commandNavigate('time-travel')},
    {id:'interpretation',label:'Blind interpretation workspace',description:'Read two historical interpretations, record reasons, then reveal their sources.',keywords:'blind study interpretation reflection traditions',run:()=>commandNavigate('interpretation')},
    {id:'nearby',label:'Nearby study room',description:'Try an explicitly approved local two-person study connection.',keywords:'offline peer room WebRTC',run:()=>commandNavigate('nearby')},
    {id:'speakers',label:'Speaker Explorer',description:'Browse exact publisher red-letter spans and prepare source-bound corrections.',keywords:'Jesus words speaker red letter',run:()=>commandNavigate('speakers')},
    {id:'support',label:'Support resources',description:'Find official crisis, listening and health services.',keywords:'help crisis emergency',run:()=>commandNavigate('support')},
    {id:'layouts',label:'Saved reader layouts',description:'Save, restore and manage your reading workspace.',keywords:'appearance workspace display',run:openLayouts},
    {id:'settings',label:'Reading settings',description:'Adjust text size, spacing, language and theme.',keywords:'appearance font',run:()=>commandNavigate('settings')},
    {id:'editions',label:'Bible editions',description:'Open the installed edition catalog and comparison panes.',keywords:'versions translations compare',run:()=>commandNavigate('editions')},
    {id:'study',label:'Personal study',description:'Open private bookmarks and notes.',keywords:'saved notes bookmark',run:()=>commandNavigate('saved')},
    {id:'focus',label:'Toggle focus mode',description:prefs.focus?'Show the full reader workspace.':'Read with fewer surrounding panels.',keywords:'distraction free',disabled:!readingView,run:()=>setPrefs(previous=>({...previous,focus:!previous.focus}))},
    {id:'inspector',label:'Toggle passage inspector',description:'Show or hide context, source details and notes.',keywords:'context notes',disabled:!readingView,run:()=>{if(prefs.focus){setPrefs(previous=>({...previous,focus:false}));setShowInspector(true);}else setShowInspector(visible=>!visible);}},
    {id:'theme',label:'Toggle light and dark theme',description:'Switch between light and Observatory Dark.',keywords:'appearance night',run:()=>setPrefs(previous=>({...previous,theme:previous.theme==='light'?'observatory':'light'}))},
    {id:'next',label:'Next chapter',description:'Continue in the selected source edition.',disabled:!readyToRead || !manifest || selectedBookIndex===manifest.books.length-1 && current.chapter===manifest.books[selectedBookIndex]?.chapters,run:()=>turnChapter(1)},
    {id:'previous',label:'Previous chapter',description:'Return one chapter in the selected source edition.',disabled:!readyToRead || selectedBookIndex===0 && current.chapter===1,run:()=>turnChapter(-1)}
  ];
  return <div className={`app ${prefs.focus&&readingView?'focus-mode':''}`} style={{'--reading-size':`${prefs.fontSize}px`,'--reading-line':prefs.lineHeight} as React.CSSProperties}>
    <a className="skip-link" href="#main" onClick={e=>{e.preventDefault();document.getElementById('main')?.focus();}}>{t('skip')}</a>
    <header className="hb-product-masthead"><a className="hb-company-mark" href="https://hephzibahbehulah.com/" aria-label="Hephzibah Behulah company home"><img src={assetUrl('assets/hephzibah-behulah-official.jpg')} alt="Hephzibah Behulah"/></a><nav className="hb-five-brands" aria-label="Our five brands"><a href="https://hephzibahbehulah.com/products?brand=Elektroniker" aria-label="Elektroniker" title="Elektroniker"><span aria-hidden="true">⚡</span><span className="hb-brand-label"> Elektroniker</span></a><a href="https://hephzibahbehulah.com/products?brand=Trading" aria-label="Trading" title="Trading"><span aria-hidden="true">📈</span><span className="hb-brand-label"> Trading</span></a><a href="https://hephzibahbehulah.com/products?brand=AI" aria-label="AI" title="AI"><span aria-hidden="true">🤖</span><span className="hb-brand-label"> AI</span></a><a href="https://hephzibahbehulah.com/products?brand=Evangelist" aria-label="Evangelist" title="Evangelist"><span aria-hidden="true">✝️</span><span className="hb-brand-label"> Evangelist</span></a><a href="https://hephzibahbehulah.com/products?brand=Politics" aria-label="Politics" title="Politics"><span aria-hidden="true">🏛️</span><span className="hb-brand-label"> Politics</span></a></nav><button className="hb-open-studio" onClick={()=>navigate(route.view==='home'?'read':'home',current)}>{route.view==='home'?'Open Studio →':'← Overview'}</button></header>
    <aside className={`sidebar ${sidebar?'open':''}`}><div className="brand"><img src={assetUrl('assets/hephzibah-behulah-official.jpg')} alt="Hephzibah Behulah"/><div className="product-wordmark">Adigun<span>AiBible</span><span className="wordmark-dot">✦</span></div><small>READING & STUDY</small></div><nav aria-label="Main navigation">{navigation.map(({id,icon:Icon})=><button key={id} className={`nav-item ${route.view===id?'active':''}`} onClick={()=>navigate(id,current)} aria-current={route.view===id?'page':undefined}><Icon size={18}/><span>{t(id)}</span></button>)}</nav>
      <div className="sidebar-bottom"><button className={`nav-item ${route.view==='sources'?'active':''}`} onClick={()=>navigate('sources',current)}><ShieldCheck size={18}/>{t('sources')}</button><button className={`nav-item ${route.view==='settings'?'active':''}`} onClick={()=>navigate('settings',current)}><Settings2 size={18}/>{t('settings')}</button><div className="sidebar-footer"><span className="status-dot"/>{online?t('online'):t('offlineNow')}</div></div>
    </aside>{sidebar&&<button className="sidebar-scrim" aria-label="Close navigation" onClick={()=>setSidebar(false)}/>}
    <div className="main-shell"><header className="topbar"><button className="icon-button mobile-menu" onClick={()=>setSidebar(true)} aria-label={t('menu')}><Menu size={21}/></button><form className="global-search" onSubmit={e=>{e.preventDefault();search(query);}}><Search size={18}/><input ref={searchInput} aria-label={t('search')} placeholder={t('searchShort')} value={query} onChange={e=>setQuery(e.target.value)}/><button className="search-submit" aria-label="Submit search"><ArrowRight size={16}/></button></form><div className="topbar-actions"><button type="button" className="icon-button command-trigger" aria-label="Open command palette" title="Commands (Ctrl/⌘ K)" aria-keyshortcuts="Control+k Meta+k" onClick={openCommands}><LayoutGrid size={19}/></button><label className="locale-control"><Globe size={16}/><select aria-label={t('interfaceLanguage')} value={prefs.locale} onChange={e=>setPrefs(p=>({...p,locale:e.target.value as Preferences['locale']}))}>{Object.entries(localeNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><span className="topbar-divider"/><button className="icon-button" aria-label="Toggle light and dark theme" onClick={()=>setPrefs(p=>({...p,theme:p.theme==='light'?'observatory':'light'}))}>{prefs.theme==='light'?<Moon size={19}/>:<Sun size={19}/>}</button><PrivateWorkspace onAvatarChange={setAccountAvatar} ready={storageReady} locale={prefs.locale} getDocument={()=>({format:'Adigun-AiBible/named-study',version:1,study:latestStudy.current})} onRestore={document=>replaceStudy(validateStudy(document.study))}/><button type="button" className="avatar" onClick={()=>document.dispatchEvent(new Event('aibible:open-account'))} aria-label="Account" aria-haspopup="dialog">{accountAvatar?<img src={accountAvatar} alt="" onError={()=>setAccountAvatar(null)} style={{width:24,height:24,borderRadius:'50%',objectFit:'contain'}}/>:<UserRound size={17} aria-hidden="true"/>}</button></div></header>
    <main id="main" tabIndex={-1}>{!online&&<div className="offline-banner" role="status" lang="en"><WifiOff size={18} aria-hidden="true"/><span>Offline — showing cached chapters. Chapters not downloaded need a connection.</span></div>}{appearanceWarning&&<p className="availability-note" role="status">{appearanceWarning}</p>}{positionWarning&&<p className="availability-note" role="status">{positionWarning}</p>}<OfflineUpdate saveBeforeUpdate={async()=>{if(!storageReady)throw new Error('Device storage is unavailable. Export your study before updating.');await pendingStudyReplacement.current;await persistStudy(latestStudy.current);}}/>
      {route.view==='support'?<Suspense fallback={<p role="status">Opening support resources…</p>}><SupportResources/></Suspense>:!manifest?<div className="page-loading"><BookOpen size={40}/><h1>Adigun-AiBible</h1><p>{error||t('loading')}</p>{error&&<div className="button-row"><button className="primary" onClick={()=>location.reload()}>{t('retry')}</button><button className="secondary" onClick={()=>{setPrefs(p=>({...p,preset:'en'}));navigate('read',{bookId:'GEN',chapter:1,verse:1,editionId:'eng-web'});}}>Open English source</button></div>}</div>:<>
      {route.view==='home'&&<div className="page home-page"><nav className="home-tabs" aria-label="Explore Adigun-AiBible">{document.getElementById('aibible-cinema-host')&&<button type="button" className="aic-native-return" aria-label={cinemaReturnLabel} title={cinemaReturnLabel} onClick={()=>window.dispatchEvent(new Event('adigunaibible:cinema-home'))}><ArrowLeft size={18}/></button>}{(['overview','guide','films'] as const).map(view=><button type="button" key={view} aria-pressed={homeView===view} onClick={()=>setHomeView(view)}>{view==='overview'?'Read & explore':view==='guide'?'Your study guide':'Product film'}</button>)}</nav>
      <section className="hero home-view" hidden={homeView!=='overview'}><div className="hero-copy"><span className="hb-studio-eyebrow">SCRIPTURE / SOURCES / YOUR STUDY SPACE</span><h1>Read deeply.<br/> <em>Keep the source.</em></h1><p>Read a named source, follow its reference and compare editions side by side. Keep your own notes as you study.</p><div className="hero-actions"><button className="primary" onClick={()=>openPassage(current)}><BookOpen size={18}/>{t('continueReading')}<ArrowRight size={17}/></button><button className="secondary" onClick={()=>navigate('editions',current)}>Compare editions<Globe size={17}/></button></div><div className="hero-trust"><span><ShieldCheck size={14}/> Named editions & source rights</span><span><Check size={14}/> Private study notes</span></div></div><article className="daily-card"><div className="section-overline"><span><Sparkles size={15}/>{t('today')}</span><span>{new Date().toLocaleDateString(prefs.locale,{month:'short',day:'numeric'})}</span></div><PassagePreview passage={dayPassage} manifest={manifest} onOpen={openPassage}/><div className="card-bottom"><button className="text-button" onClick={()=>setSampleOffset(n=>n+1)}>Next passage →</button><span>SOURCE SCRIPTURE</span><button className="text-button" onClick={()=>{openPassage(dayPassage);setShowInspector(true);setInspector('context');}}>{t('context')}<ArrowRight size={14}/></button></div></article></section><div className="home-reference home-view" hidden={homeView!=='guide'}><article className="journey-card"><div className="section-overline"><span><BookMarked size={16}/>{t('personal')}</span></div><h2>Make it your daily rhythm.</h2><p className="muted">A verse worth keeping. A question worth asking. Your study, at your own pace.</p><div className="study-stats"><button onClick={()=>navigate('saved',current)}><strong>{study.bookmarks.length}</strong><span>saved verses</span></button><button onClick={()=>{setSavedTab('notes');navigate('saved',current);}}><strong>{study.notes.filter(n=>n.text.trim()).length}</strong><span>personal notes</span></button><button onClick={()=>navigate('plans',current)}><strong>{study.completedSessions.length}</strong><span>sessions read</span></button></div><button className="text-button gold" onClick={()=>navigate('plans',current)}>Find your reading rhythm<ArrowRight size={15}/></button></article><section className="home-section"><div className="section-title"><div><h2>Where are you today?</h2></div><button className="text-button" onClick={()=>navigate('discover',current)}>Explore all<ArrowRight size={15}/></button></div><div className="mood-grid">{moods.slice(0,6).map(m=><button key={m.id} className="mood-card" onClick={()=>{setMood(m.id);navigate('discover',current);}}><span className="mood-symbol">{m.symbol}</span><span>{m.name}</span><ChevronRight size={15}/></button>)}</div></section>
      <section className="foundation-bar"><div><span className="foundation-icon"><Library size={22}/></span><div><strong>One complete foundation. Every source visible.</strong><p>{manifest.edition.name} · {manifest.totals.books} books · {manifest.totals.chapters.toLocaleString()} chapters · {manifest.totals.verses.toLocaleString()} verses</p></div></div><button className="text-button" onClick={()=>navigate('sources',current)}>Inspect the edition<ArrowRight size={16}/></button></section></div><section className="home-films home-view" hidden={homeView!=='films'} aria-labelledby="study-film-title"><h2 id="study-film-title">Read a passage. Compare its sources.</h2><p>Follow John 3 in the World English Bible and Adigun Edition, then open the native parallel reader. This is the actual reading workspace.</p><video ref={homeFilm} controls playsInline preload="none" poster={assetUrl('media/adigun-aibible-source-study.jpg')} aria-label="Adigun-AiBible native reading and source comparison"><source src={assetUrl('media/adigun-aibible-source-study.mp4')} type="video/mp4"/><track kind="captions" src={assetUrl('media/adigun-aibible-source-study.en.vtt')} srcLang="en" label="English" default/></video><a href={assetUrl('media/adigun-aibible-source-study.mp4')} download="Adigun-AiBible-source-study.mp4">Download the complete film ↓</a></section></div>}
      {readingView&&<div className="reader-layout"><aside className="book-panel"><div className="panel-heading"><BookOpen size={17}/><strong>{t('browse')}</strong></div><input className="book-filter" aria-label="Filter books" placeholder="Find a book…" value={bookFilter} onChange={e=>setBookFilter(e.target.value)}/>{manifest.books.some((_,i)=>i<(manifest.edition.canonProfile?.oldTestamentBookCount??39))&&manifest.books.some((_,i)=>i>=(manifest.edition.canonProfile?.oldTestamentBookCount??39))&&<div className="segmented"><button className={testament==='old'?'selected':''} onClick={()=>setTestament('old')}>{t('old')}</button><button className={testament==='new'?'selected':''} onClick={()=>setTestament('new')}>{t('new')}</button></div>}<div className="book-list">{manifest.books.filter((b,i)=>(bookFilter?fold(b.name).includes(fold(bookFilter)):testament==='old'?i<(manifest.edition.canonProfile?.oldTestamentBookCount??39):i>=(manifest.edition.canonProfile?.oldTestamentBookCount??39))).map(b=><div key={b.id}><button className={`book-item ${b.id===current.bookId?'active':''}`} onClick={()=>openPassage(reference(b.id,1))}><span>{b.name}</span><small>{b.chapters}</small>{b.id===current.bookId?<ChevronDown size={14}/>:<ChevronRight size={14}/>}</button>{b.id===current.bookId&&<div className="chapter-grid">{Array.from({length:b.chapters},(_,i)=><button aria-label={`${b.name} chapter ${i+1}`} className={current.chapter===i+1?'selected':''} key={i} onClick={()=>openPassage(reference(b.id,i+1))}>{i+1}</button>)}</div>}</div>)}</div></aside><section className="reader"><div className="mobile-reader-selects"><label>Book<select aria-label="Choose book" value={current.bookId} onChange={e=>openPassage(reference(e.target.value,1))}>{manifest.books.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><label>Chapter<select aria-label="Choose chapter" value={current.chapter} onChange={e=>openPassage(reference(current.bookId,Number(e.target.value)))}>{Array.from({length:manifest.books.find(b=>b.id===current.bookId)?.chapters||1},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label></div><div className="reader-breadcrumb"><span>{manifest.books.findIndex(b=>b.id===current.bookId)<(manifest.edition.canonProfile?.oldTestamentBookCount??39)?t('old'):t('new')}</span><ChevronRight size={13}/><span>{book?.name||current.bookId}</span><ChevronRight size={13}/><span>{t('chapter')} {current.chapter}</span></div><header className="reader-title"><div><h1>{book?.name||current.bookId} <span>{current.chapter}</span></h1></div><div className="reader-tools"><button className="icon-button" onClick={()=>setSpeechOpen(!speechOpen)} aria-label={t('listen')}><Volume2 size={19}/></button><button className={`icon-button ${prefs.focus?'gold':''}`} onClick={()=>setPrefs(p=>({...p,focus:!p.focus}))} aria-label={t('focus')}><Focus size={19}/></button><button className="icon-button" onClick={()=>setShowInspector(!showInspector)} aria-label="Toggle passage inspector"><NotebookPen size={19}/></button></div></header><div className="edition-row"><label><select aria-label="Reading language" value={selectedLanguage} onChange={event=>void changeReadingLanguage(event.target.value)}><option value="" disabled>Language</option>{sourceReadingLanguages.slice(0,3).map(({id,label})=><option key={id} value={id}>{label}</option>)}<option value="pcm">Nigerian Pidgin</option>{sourceReadingLanguages.slice(3).map(({id,label})=><option key={id} value={id}>{label}</option>)}</select></label>
      {selectedLanguage==='eng-web'&&<label>English tone<select aria-label="English tone" value={activeEditionId==='adigun-edition'?'gen-z':'standard'} onChange={event=>void changeReadingLanguage(event.target.value==='gen-z'?'adigun-edition':'eng-web')}>
        <option value="standard">Standard</option><option value="gen-z">Gen Z</option>
      </select></label>}{!readingPidgin&&<label><select aria-label="Bible version" value={activeEditionId} onChange={e=>void changeEdition(e.target.value)}>{preferredReadingIds.map(id=>availableEditions.find(edition=>edition.id===id)).filter(edition=>edition!==undefined).map(edition=><option key={edition.id} value={edition.id}>{edition.name}</option>)}{availableEditions.filter(edition=>!preferredReadingIds.includes(edition.id)).map(edition=><option key={edition.id} value={edition.id}>{edition.name}</option>)}</select></label>}<button className="text-button" onClick={()=>navigate('editions',current)}>All editions</button><button className="text-button" onClick={()=>navigate(route.view==='compare'?'read':'compare',current)}><Globe size={15}/>{route.view==='compare'?'Reader':'Parallel versions'}</button></div>{readingPidgin&&route.view==='read'&&<section aria-label="Nigerian Pidgin passage" className="panel">
        <h2>Nigerian Pidgin · {selectedLabel}</h2>
        <p>AI translation from the World English Bible.</p>
        {(endVerse ?? verse) - verse >= 8 ? <p role="status">Select up to eight verses to translate.</p>
          : translationError?.key===translationPassage ? <div role="status"><p>{translationError.limited ? 'Too many requests. Wait a minute and try again.' : 'Could not translate this passage.'}</p><button type="button" className="secondary" onClick={()=>setTranslationAttempt(attempt=>attempt+1)}>Retry translation</button></div>
          : readingTranslation?.passage===translationPassage&&readingTranslation.rows.length>0
            ? <div aria-live="polite" lang="pcm">{readingTranslation.rows.map(row=><p key={row.number}><sup>{row.number}</sup> {row.text}</p>)}</div>
            : <p role="status">Translating passage…</p>}
      </section>}
      <div className="reader-layout-launcher"><button className="text-button" onClick={openLayouts} aria-label="Saved reader layouts"><LayoutGrid size={16}/>Saved reader layouts</button></div>
      {route.view==='compare'&&<Suspense fallback={null}><EditionWorkspace parallelOnly reference={current} onOpenReference={openPassage} panes={comparisonPanes} onPanesChange={setComparisonPanes}/></Suspense>}
      {manifest.edition.id===activeEditionId&&validateReference(current,manifest.books,activeEditionId)&&<details className="reader-session-panel"><summary>History and study tabs</summary><ReadingSession reference={current} manifest={manifest} onOpenReference={openPassage}/></details>}
      {speechOpen&&<div className="speech-controls"><div><strong>Browser speech · {manifest.edition.name}</strong><small>Device voices are separate from recorded narration.</small><button className="text-button" onClick={()=>navigate('audio',current)}>Open listening queue</button></div>{voices.length?<><select aria-label="Speech voice" value={voiceIndex} onChange={e=>setVoiceIndex(Number(e.target.value))}>{voices.map((v,i)=><option key={v.voiceURI} value={i}>{v.name} · {v.localService?'device':'network'}</option>)}</select><label>Speed<select value={speechRate} onChange={e=>setSpeechRate(Number(e.target.value))}>{[.75,1,1.25,1.5].map(v=><option key={v} value={v}>{v}×</option>)}</select></label><button className="icon-button" aria-label="Play selected passage" onClick={speak}><Play size={18}/></button>{speaking&&<button className="icon-button" aria-label={paused?'Resume speech':'Pause speech'} onClick={()=>{if(paused)speechSynthesis.resume();else speechSynthesis.pause();setPaused(!paused);}}>{paused?<Play size={18}/>:<Pause size={18}/>}</button>}<button className="icon-button" aria-label="Stop speech" onClick={()=>{speechGeneration.current++;speechSynthesis.cancel();setSpeaking(false);setPaused(false);}}><Square size={17}/></button></>:<p>No matching voice for this edition is available in this browser. The reader remains available.</p>}</div>}
      {error?<div className="empty-state"><WifiOff size={30}/><h2>{t('loadError')}</h2><p>{error}</p><button className="secondary" onClick={()=>location.reload()}>{t('retry')}</button><button className="text-button" onClick={()=>openPassage({...reference(manifest.books[0].id,1),editionId:activeEditionId})}>Open first chapter</button><button className="text-button" onClick={()=>navigate('settings',current)}>Manage downloads</button></div>:loading?<div className="loading-inline"><LoaderCircle size={22}/>{t('loading')}</div>:<>{chapter&&!chapter.verses.some(v=>v.number<=current.verse&&(v.endNumber??v.number)>=current.verse)&&<p className="availability-note" role="status">The publisher has no verse {current.verse} record in this chapter. Its numbering is preserved; read the surrounding source below.</p>}{chapter&&readingPidgin&&<h2>World English Bible source chapter</h2>}{chapter&&<Suspense fallback={<p role="status">Preparing the chapter…</p>}><SourceChapter key={`${activeEditionId}:${manifest.edition.sha256}:${current.bookId}:${current.chapter}`} appearance={sourceAppearance} onAppearanceChange={setSourceAppearance} chapter={chapter} manifest={manifest} reference={current} study={study} storageReady={storageReady} comparison={false} labels={{bookmark:t('bookmark'),removeBookmark:t('removeBookmark'),note:t('note'),highlight:t('highlight')}} onSelect={r=>navigate(route.view,{...r,editionId:activeEditionId})} onOpenReference={openPassage} onBookmark={toggleBookmark} onHighlight={toggleHighlight} onNote={r=>{navigate(route.view,r);setInspector('notes');setShowInspector(true);}} renderParaphrase={v=><ReviewedParaphrase reference={{...reference(current.bookId,current.chapter,v.number,v.endNumber),editionId:activeEditionId}} sourceText={v.text} preset={prefs.preset} publication={publication}/>} renderComparison={v=><VerseComparison reference={{...reference(current.bookId,current.chapter,v.number,v.endNumber),editionId:activeEditionId}} locale={prefs.locale} publication={publication} onOpenQuran={openQuran}/>}/></Suspense>}<div className="chapter-bottom"><button className="secondary" onClick={()=>turnChapter(-1)} disabled={selectedBookIndex===0&&current.chapter===1}><ArrowLeft size={16}/>{t('previous')}</button><button className="text-button" onClick={()=>updateStudy(s=>({...s,readingDays:[...new Set([...s.readingDays,localDate()])]}))}><Check size={16}/>{study.readingDays.includes(localDate())?'Read today':t('complete')}</button><button className="secondary" onClick={()=>turnChapter(1)} disabled={!!manifest&&selectedBookIndex===manifest.books.length-1&&current.chapter===manifest.books[selectedBookIndex]?.chapters}>{t('next')}<ArrowRight size={16}/></button></div></>}
      </section>{inspectorIsModal&&<button className="inspector-scrim" aria-label="Close passage inspector" onClick={()=>setShowInspector(false)}/>}{showInspector&&<aside className="inspector" role={compact?'dialog':undefined} aria-modal={compact||undefined} aria-label="Passage inspector"><div className="inspector-tabs">{(['context','source','notes'] as const).map(tab=><button className={inspector===tab?'active':''} key={tab} onClick={()=>setInspector(tab)}>{t(tab)}</button>)}<button className="inspector-close icon-button" onClick={()=>setShowInspector(false)} aria-label="Close inspector"><X size={16}/></button></div><div className="inspector-content"><h2>{selectedLabel}</h2>{inspector==='context'?<Suspense fallback={<p role="status">Opening passage context…</p>}><ContextCard reference={current} locale={prefs.locale} onOpenReference={openPassage}/></Suspense>:inspector==='source'?<><h3>{manifest.edition.name}</h3><a className="text-button gold" href={manifest.edition.sourceUrl} target="_blank" rel="noreferrer">Original source<ArrowRight size={15}/></a><a className="text-button" href={manifest.edition.licenseUrl} target="_blank" rel="noreferrer">License<ArrowRight size={15}/></a></>:<><label htmlFor="verse-note">{t('notePrompt')}</label><textarea id="verse-note" disabled={!storageReady} rows={10} maxLength={20000} value={currentNote?.text||''} onChange={e=>writeNote(e.target.value)} placeholder="Write your own reflection…"/><small>{t('notePrivacy')}</small><p className="save-status" role="status">{saveStatus}</p>{currentNote&&<button className="text-button danger" onClick={()=>{if(confirm('Delete this note? Export a backup first if you want to keep it.'))updateStudy(s=>({...s,notes:s.notes.filter(n=>n.id!==currentNote.id)}));}}>{t('delete')}</button>}</>}
      <div className="inspector-actions"><button className="secondary" onClick={()=>navigate('share',current)}><Share2 size={16}/>{t('share')}</button><button className="text-button" onClick={copyPassage}>{t('copy')}</button><button className="text-button" disabled={downloadBusy} onClick={()=>downloadBooks(false)}><Download size={15}/>{t('download')} {book?.name}</button></div>{downloadBusy&&<button className="text-button" onClick={()=>downloadAbort.current?.abort()}>Cancel download</button>}{downloadStatus&&<p className="small-status" role="status">{downloadStatus}</p>}</div></aside>}</div>}
      {route.view==='tools'&&<ToolDirectory onNavigate={view=>navigate(view,current)}/>}
      <Suspense fallback={<div className="page" role="status">Opening study tool…</div>}>
        {route.view==='study'&&<PersonalWorkspace reference={current} onOpenReference={openPassage}/>}
        {route.view==='evidence'&&<EvidenceScanner onNavigate={openPassage}/>}
        {route.view==='editions'&&<EditionWorkspace reference={current} onOpenReference={r=>{if(openPassage(r))setReadingTone(null);}} panes={comparisonPanes} onPanesChange={setComparisonPanes}/>}
        {route.view==='projection'&&<Projection reference={current}/>}
        {route.view==='family'&&<FamilyArchive reference={current} onOpenReference={openPassage}/>}
        {route.view==='audio'&&<AudioReader reference={current} onOpenReference={openPassage}/>}
        {route.view==='law-diary'&&<LawDiary editionId={activeEditionId} locale={prefs.locale} reference={current} onOpenReference={openPassage} onOpenGospels={()=>navigate('gospels',current)}/>}
        {route.view==='speakers'&&<SpeakerExplorer reference={current} locale={prefs.locale} onOpenReference={openPassage}/>}
        {EditorialWorkbench&&route.view==='editorial-workbench'&&<EditorialWorkbench reference={current} locale={prefs.locale} onOpenReference={openPassage}/>}
        {route.view==='linguistics'&&<LinguisticsWorkspace reference={current} locale={prefs.locale} onOpenReference={openPassage}/>}
        {route.view==='hebrew-study'&&<HebrewStudyWorkspace locale={prefs.locale}/>}
        {route.view==='greek-study'&&<GreekStudyWorkspace locale={prefs.locale}/>}
        {route.view==='gospels'&&<GospelWorkspace reference={current} editionId={activeEditionId} locale={prefs.locale} onOpenReference={openPassage}/>}
        {route.view==='concordance'&&<ConcordanceWorkspace reference={current} locale={prefs.locale} onOpenReference={openPassage}/>}
        {route.view==='time-travel'&&<TimeTravel reference={current} locale={prefs.locale} onOpenReference={openPassage}/>}
        {route.view==='interpretation'&&<BlindInterpretationWorkspace reference={current} locale={prefs.locale} onOpenReference={openPassage}/>}
        {route.view==='nearby'&&<NearbyRoom reference={current} locale={prefs.locale} onOpenReference={openPassage}/>}
        {route.view==='widget'&&<WidgetCard reference={current} locale={prefs.locale} onOpenReference={openPassage}/>}
        {route.view==='ministry'&&<MinistryWorkspace reference={current} locale={prefs.locale} onOpenReference={openPassage}/>}
        {route.view==='drop'&&<div className="page"><VerseDrop editionId={activeEditionId} onOpen={openPassage} onSave={toggleBookmark} onShare={ref=>navigate('share',ref)}/></div>}
      </Suspense>
      {route.view==='discover'&&<div className="page"><div className="page-heading"><h1>Discover Scripture</h1></div><Suspense fallback={<p role="status">Opening Verse Drop…</p>}><VerseDrop editionId={activeEditionId} onOpen={openPassage} onSave={toggleBookmark} onShare={ref=>navigate('share',ref)}/></Suspense><div className="mood-grid full">{moods.map(m=><button key={m.id} className={`mood-card ${m.id===mood?'selected':''}`} onClick={()=>setMood(m.id)}><span className="mood-symbol">{m.symbol}</span><span>{m.name}</span></button>)}</div><div className="section-title"><h2>Reading for {currentMood.name.toLowerCase()} moments</h2></div><div className="passage-grid">{currentMood.refs.map(r=><PassagePreview key={refKey(r)} passage={r} manifest={manifest} onOpen={openPassage}/>)}</div></div>}
      {route.view==='plans'&&<div className="page"><div className="page-heading"><h1>{t('plans')}</h1></div><div className="plan-options">{plans.map(p=><button key={p.id} className={`plan-option ${planId===p.id?'selected':''}`} onClick={()=>setPlanId(p.id)}><ListChecks size={24}/><div><strong>{p.title}</strong><small>{p.subtitle}</small></div>{planId===p.id&&<Check size={19}/>}</button>)}</div><section className="panel plan-detail"><div className="section-title"><div><h2>{plan.title}</h2><p className="muted">{plan.description}</p></div><span className="progress-label">{plan.sessions.filter((_,i)=>study.completedSessions.includes(`${plan.id}-${i}`)).length}/{plan.sessions.length}</span></div><progress max={plan.sessions.length} value={plan.sessions.filter((_,i)=>study.completedSessions.includes(`${plan.id}-${i}`)).length} aria-label="Reading plan progress"/><ol className="session-list">{plan.sessions.map((session,i)=>{const id=`${plan.id}-${i}`,done=study.completedSessions.includes(id);return <li key={id} className={done?'done':''}><span className="session-number">{done?<Check size={18}/>:String(i+1).padStart(2,'0')}</span><div><h3>{session.title}</h3><span className="gold">{referenceLabel(session.ref,manifest)}</span><p>{session.prompt}</p></div><div className="session-actions"><button className="secondary" onClick={()=>openPassage(session.ref)}>{t('read')}<ArrowRight size={15}/></button><button className="text-button" onClick={()=>updateStudy(s=>({...s,completedSessions:done?s.completedSessions.filter(v=>v!==id):[...s.completedSessions,id],readingDays:[...new Set([...s.readingDays,localDate()])]}))}>{done?'Mark unread':t('complete')}</button></div></li>;})}</ol><small>Progress is saved on this device.</small></section></div>}
      {route.view==='saved'&&<div className="page"><div className="page-heading heading-with-actions"><div><h1>{t('saved')}</h1><p role="status">{saveStatus}</p></div><div className="button-row"><button className="secondary" onClick={exportBackup}><Download size={16}/>{t('export')}</button><button className="secondary" disabled={!storageReady} onClick={()=>importInput.current?.click()}><Upload size={16}/>{t('import')}</button><button className="text-button" onClick={exportNotebook}>{t('notebook')}</button></div></div><div className="tabs"><button className={savedTab==='bookmarks'?'active':''} onClick={()=>setSavedTab('bookmarks')}>{t('savedLabel')} · {study.bookmarks.length}</button><button className={savedTab==='notes'?'active':''} onClick={()=>setSavedTab('notes')}>{t('notes')} · {study.notes.length}</button></div>{savedTab==='bookmarks'?study.bookmarks.length?<div className="passage-grid">{study.bookmarks.map(r=><article className="saved-card" key={refKey(r)}><PassagePreview passage={savedReference(r)} manifest={manifest} onOpen={openPassage}/><button className="text-button" onClick={()=>toggleBookmark(r)}>{t('removeBookmark')}</button></article>)}</div>:<div className="empty-state"><Bookmark size={36}/><h2>A place for the words you keep.</h2><p>{t('noBookmarks')}</p><button className="primary" onClick={()=>openPassage(current)}>{t('read')}</button></div>:study.notes.length?<div className="notes-grid">{study.notes.map(n=><article className="panel note-card" key={n.id}><button className="reference-label" onClick={()=>{openPassage(savedReference(n.ref));setInspector('notes');setShowInspector(true);}}>{referenceLabel(n.ref,manifest)}<ArrowRight size={15}/></button><p>{n.text||'Empty note'}</p><small>{new Date(n.updatedAt).toLocaleString(prefs.locale)}</small><button className="text-button" onClick={()=>{openPassage(savedReference(n.ref));setInspector('notes');setShowInspector(true);}}>{t('edit')}</button></article>)}</div>:<div className="empty-state"><NotebookPen size={36}/><h2>Make room for your thoughts.</h2><p>{t('noNotes')}</p><button className="primary" onClick={()=>{openPassage(current);setInspector('notes');setShowInspector(true);}}>{t('note')}</button></div>}</div>}
      {route.view==='questions'&&<div className="page narrow-page"><div className="page-heading"><h1>{t('questions')}</h1><p>A private question journal, saved on this device. Questions are not submitted to a group, counselor, or AI service.</p></div><div className="prompt-chips">{questionPrompts.map(p=><button key={p} onClick={()=>setJournalText(p)}>{p}</button>)}</div><form className="panel journal-form" onSubmit={e=>{e.preventDefault();if(!journalText.trim())return;updateStudy(s=>({...s,journal:[{id:crypto.randomUUID(),text:journalText.trim(),createdAt:new Date().toISOString()},...s.journal]}));setJournalText('');}}><label htmlFor="journal">What would you like to explore?</label><textarea id="journal" maxLength={20000} rows={5} value={journalText} onChange={e=>setJournalText(e.target.value)} placeholder="Write a question in your own words…"/><button className="primary" disabled={!storageReady||!journalText.trim()}>{t('save')}<ArrowRight size={16}/></button><small>{saveStatus}</small></form>{study.journal.map(j=><article className="panel journal-entry" key={j.id}><p>{j.text}</p><div><small>{new Date(j.createdAt).toLocaleDateString(prefs.locale)}</small><button className="text-button" onClick={()=>{if(confirm('Delete this private question?'))updateStudy(s=>({...s,journal:s.journal.filter(x=>x.id!==j.id)}));}}>{t('delete')}</button></div></article>)}<div className="context-notice"><ShieldCheck size={21}/><p>Reviewed teaching answers are not yet published. Your questions remain useful without invented replies. Discuss complex or personal questions with someone you trust.</p></div></div>}
      {(route.view==='library'||route.view==='atlas')&&<div className="page">{route.view==='library'&&<QuranReader initialRef={quranRef}/>}<div className="page-heading"><h1>{t(route.view)}</h1><p>{manifest.edition.name}. Explore the actual book and chapter inventory. All references open the corresponding source passage.</p></div><div className="inventory-stats"><div><strong>{manifest.totals.books}</strong><span>Books</span></div><div><strong>{manifest.totals.chapters.toLocaleString()}</strong><span>Chapters</span></div><div><strong>{manifest.totals.verses.toLocaleString()}</strong><span>Verses</span></div><div><strong>{downloaded.length}</strong><span>Downloaded books</span></div></div>{[['Old Testament',manifest.books.slice(0,39)],['New Testament',manifest.books.slice(39)]] .map(([title,items])=><section className="library-section" key={title as string}><h2>{title as string}</h2><div className="library-grid">{(items as Manifest['books']).map(b=><button key={b.id} className="library-book" onClick={()=>openPassage(reference(b.id,1))}><BookOpen size={20}/><strong>{b.name}</strong><small>{b.chapters} chapters · {(b.verseRecordCounts||b.verseCounts).reduce((a,v)=>a+v,0)} source records</small>{downloaded.includes(b.id)&&<span className="downloaded-tag"><Check size={12}/> Offline</span>}</button>)}</div></section>)}{route.view==='library'&&<HistoricalLibrary onOpen={openPassage}/>}</div>}
      {route.view==='sources'&&<div className="page"><h1>{t('sources')}</h1><EditionSources/></div>}
      {route.view==='settings'&&<div className="page narrow-page"><div className="page-heading"><h1>{t('settings')}</h1></div><section className="panel"><h2>Reader layouts and commands</h2><p>Save your display and comparison-pane choices, or find actions with Control/Command + K.</p><div className="button-row"><button className="secondary" onClick={openLayouts}>Saved reader layouts</button><button className="secondary" onClick={openCommands}>Open command palette</button></div></section><section className="panel settings-panel"><h2>Reading appearance</h2><label>{t('theme')}<select aria-label={t('theme')} value={prefs.theme} onChange={e=>setPrefs(p=>({...p,theme:e.target.value as Preferences['theme']}))}><option value="observatory">Observatory Dark</option><option value="light">Minimal Light</option><option value="parchment">Warm Parchment</option><option value="night">Moody Night</option><option value="retro">Retro Paper</option></select></label><label>{t('fontSize')} · {prefs.fontSize}px<input type="range" min="16" max="28" step="1" value={prefs.fontSize} onChange={e=>setPrefs(p=>({...p,fontSize:Number(e.target.value)}))}/></label><label>Line spacing · {prefs.lineHeight}<input type="range" min="1.5" max="2.2" step="0.1" value={prefs.lineHeight} onChange={e=>setPrefs(p=>({...p,lineHeight:Number(e.target.value)}))}/></label><label>{t('interfaceLanguage')}<select value={prefs.locale} onChange={e=>setPrefs(p=>({...p,locale:e.target.value as Preferences['locale']}))}>{Object.entries(localeNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><label className="checkbox-label"><input type="checkbox" checked={prefs.focus} onChange={e=>setPrefs(p=>({...p,focus:e.target.checked}))}/>{t('focus')}</label><p className="reading-sample" style={{fontSize:prefs.fontSize,lineHeight:prefs.lineHeight}}>Your reading preferences are applied to the passage itself.</p></section><section className="panel"><div className="section-title"><h2>{t('offline')}</h2>{online?<Wifi size={21}/>:<WifiOff size={21}/>}</div><p>{downloaded.length} of {manifest.totals.books} books are downloaded. Opening a book also makes it available offline after the application’s service worker is active.</p><div className="button-row"><button className="primary" disabled={downloadBusy} onClick={()=>downloadBooks(true)}><Download size={17}/>Download complete Bible</button><button className="secondary" disabled={downloadBusy} onClick={()=>downloadBooks(false)}>Download current book</button></div><p className="small muted">Current book: {downloadSize(downloadSizes.book)} · Complete selected edition and search: {downloadSize(downloadSizes.all)} before browser compression.</p>{downloadBusy&&<button className="secondary" onClick={()=>downloadAbort.current?.abort()}>Cancel download</button>}<p role="status">{downloadStatus}</p><button disabled={downloadBusy} className="text-button danger" onClick={async()=>{if(confirm('Remove downloaded Bible books? Your private notes and bookmarks will remain.')){await removeOfflineDownloads(assetUrl(''),{prefix:editionDataPath(activeEditionId,'books/')});setDownloaded([]);setDownloadStatus('Bible downloads removed. Personal study data was preserved.');}}}>Remove downloaded books</button><p className="small muted">Install from your browser’s app menu when supported. Downloads need device storage; export personal notes regularly because browsers can remove stored data.</p></section><section className="panel"><h2>Personal data</h2><p>{saveStatus}</p><p className="small muted">These backup and deletion controls cover core reader notes, bookmarks, highlights, questions and reading-day progress. Personal workspace, family archive, listening queues and reading history have their own backup and deletion controls.</p><div className="button-row"><button className="secondary" onClick={exportBackup}>{t('export')}</button><button className="secondary" disabled={!storageReady} onClick={()=>importInput.current?.click()}>{t('import')}</button><button className="text-button" onClick={exportNotebook}>{t('notebook')}</button></div><button className="text-button danger" disabled={!storageReady} onClick={async()=>{if(!confirm('Delete core reader notes, bookmarks, highlights, private questions and reading-day progress on this device? This cannot be undone without an exported backup. Other local workspaces have their own deletion controls. Scripture downloads and other applications are unaffected.'))return;const cleared=emptyStudy();try{await replaceStudy(cleared);localStorage.removeItem(privateKey(READING_POSITION_KEY));navigate('settings',{bookId:'GEN',chapter:1,verse:1,editionId:activeEditionId});setSaveStatus('Personal study deleted on this device.');}catch(e){setSaveStatus(e instanceof Error?e.message:'Deletion could not be saved.');}}}>Delete personal study on this device</button></section></div>}
      {route.view==='share'&&<div className="page"><div className="page-heading"><h1>{t('share')}</h1><p>Create a real image with the passage, reference, and edition. Sharing never includes your private notes.</p></div><div className="share-layout"><section className="panel share-controls"><h2>{selectedLabel}</h2><label>First verse<input type="number" min="1" max={chapterEnd} value={current.verse} onChange={e=>{const v=Number(e.target.value);if(chapter&&Number.isInteger(v)&&v>=1&&v<=chapterEnd)navigate('share',{...current,verse:v,endVerse:Math.max(v,current.endVerse||v)});}}/></label><label>Last verse<input type="number" min={current.verse} max={chapterEnd} value={current.endVerse||current.verse} onChange={e=>{const v=Number(e.target.value);if(chapter&&Number.isInteger(v)&&v>=current.verse&&v<=chapterEnd)navigate('share',{...current,endVerse:v});}}/></label><label>Canvas size<select aria-label="Canvas size" value={shareSize} onChange={e=>setShareSize(e.target.value as CardSize)}><option value="story">Story · 1080 × 1920</option><option value="square">Square · 1080 × 1080</option><option value="portrait">Portrait · 1080 × 1350</option></select></label><label>Template<select value={sharePalette} onChange={e=>setSharePalette(e.target.value as keyof typeof palettes)}><option value="gold">Observatory Gold</option><option value="ivory">Minimal Ivory</option><option value="paper">Warm Paper</option><option value="night">Quiet Night</option></select></label>{shareFontPending&&<p role="status">Loading the source font…</p>}{shareError&&<p className="error-message" role="alert">{shareError}</p>}<button className="primary" disabled={shareFontPending||!!shareError||!selectedText.trim()} onClick={async()=>{const prepared=sharePrepared.current;if(!prepared||prepared.identity!==shareIdentity){notify('Prepare the current source preview before exporting.');return;}const snapshot=cloneCanvas(prepared.canvas);try{assertCompletePassage(selectedVerses,current);await requirePermission(manifest.edition,'imageExport');if(prepared.revision!==shareRevision.current)throw new Error('The passage or template changed. Export the current preview.');await saveCanvas(snapshot);notify('PNG exported with its source attribution.');}catch(error){notify(error instanceof Error?error.message:'Image export permission is unavailable.');}finally{snapshot.width=0;snapshot.height=0;}}}><Download size={17}/>Download PNG</button><button className="secondary" onClick={copyPassage}>{t('copy')}</button><button className="secondary" onClick={()=>printPassage(manifest.edition,selectedVerses,selectedLabel,current).catch(error=>notify(error.message))}>Print passage</button><button className="secondary" disabled={shareFontPending||!!shareError||videoProgress!==null||!selectedText.trim()} onClick={async()=>{const prepared=sharePrepared.current;if(!prepared||prepared.identity!==shareIdentity){notify('Prepare the current source preview before exporting.');return;}const snapshot=cloneCanvas(prepared.canvas),controller=new AbortController();videoAbort.current=controller;setVideoProgress(0);try{assertCompletePassage(selectedVerses,current);await requirePermission(manifest.edition,'videoExport');if(controller.signal.aborted||prepared.revision!==shareRevision.current)throw new Error('The passage or template changed. Export the current preview.');await recordCard(snapshot,setVideoProgress,controller.signal);notify('15-second silent WebM exported.');}catch(e){notify(e instanceof Error?e.message:'Video export failed.');}finally{snapshot.width=0;snapshot.height=0;if(videoAbort.current===controller){setVideoProgress(null);videoAbort.current=null;}}}}>Export 15-second WebM</button>{videoProgress!==null&&<div role="status">Recording {videoProgress}/15 seconds <button className="text-button" onClick={()=>videoAbort.current?.abort()}>{t('cancel')}</button></div>}<small>Video export uses the browser’s supported WebM encoder. No music, recorded narration, or automatic social posting is included.</small></section><div className="share-preview"><canvas ref={canvas} aria-label={`Share card preview for ${selectedLabel}`}/></div></div><Suspense fallback={<p role="status">Opening passage cards…</p>}><MultiPassageCards reference={current}/></Suspense></div>}
      </>}
    </main><footer className="footer"><span className="hb-footer-identity"><strong>HB · Evangelist</strong><span className="hb-copyright"> · © {new Date().getFullYear()} Hephzibah Behulah</span></span><div><button onClick={()=>navigate('sources',current)}>{t('sources')}</button><button onClick={()=>navigate('support',current)}>Support resources</button><button onClick={()=>setInfo('privacy')}>{t('privacy')}</button><button onClick={()=>setInfo('accessibility')}>{t('accessibility')}</button><button onClick={()=>setInfo('help')}>{t('help')}</button></div><span id="product-trial-clock" className="product-trial-clock" aria-live="off"/><div className="hb-workspace-dock"><div id="hb-copilot-dock"/><div className="hb-support-dock"><button className="crisis-quick-access" type="button" lang="en" onClick={()=>navigate('support',current)} aria-label="When you’re in crisis: support resources"><ShieldCheck size={18} aria-hidden="true"/><span>Need support?</span></button></div></div><details className="hb-company-menu"><summary>Company & contact</summary><nav aria-label="Company and social links"><a href="https://hephzibahbehulah.com/about" target="_blank" rel="noopener noreferrer">About</a><a href="https://github.com/HephzibahBehulah" target="_blank" rel="noopener noreferrer">GitHub</a><a href="https://hephzibahbehulah.com/contact" target="_blank" rel="noopener noreferrer">Contact</a><a href="https://hephzibahbehulah.com/" target="_blank" rel="noopener noreferrer">Website</a><a href="https://www.facebook.com/Hephzibahbehulah/" target="_blank" rel="noopener noreferrer">Facebook</a><a href="https://x.com/HephzibaBehulah" target="_blank" rel="noopener noreferrer">X</a><a href="https://www.instagram.com/hephzibahbehulah/" target="_blank" rel="noopener noreferrer">Instagram</a><a href="https://www.tiktok.com/@hephzibahbhehulah" target="_blank" rel="noopener noreferrer">TikTok</a><a href="https://www.linkedin.com/in/isaacoluwoleadigun/" target="_blank" rel="noopener noreferrer">LinkedIn</a></nav></details></footer></div>

    {manifest&&<Copilot selected={selectedLabel} onReference={openReference} onSearch={search} onBookmark={()=>toggleBookmark()} onNote={()=>{openPassage(current);setInspector('notes');setShowInspector(true);}} onSources={()=>navigate('sources',current)} onNavigate={(view,section)=>{if(!section)return navigate(view,current);const hash=`${routeHref(view,current,activeEditionId)}&tab=${encodeURIComponent(section)}`;if(!window.dispatchEvent(new Event('adigun:before-navigation',{cancelable:true})))return false;requestedHash.current=hash;location.hash=hash;setSidebar(false);return true;}} onContext={()=>{if(openPassage(current)){setInspector('context');setShowInspector(true);setPrefs(previous=>({...previous,focus:false}));}}}/>}
    {toast&&<div className="toast" role="status"><Check size={17}/>{toast}<button className="icon-button" onClick={()=>setToast('')} aria-label="Dismiss message"><X size={15}/></button></div>}
    {commandOpen&&<CommandPalette commands={commands} onClose={()=>setCommandOpen(false)}/>}
    {layoutsOpen&&<ReaderLayouts settings={layoutSettings} onApply={applyReaderLayout} onClose={()=>setLayoutsOpen(false)}/>}
    {searchOpen&&<div className="dialog-backdrop" onClick={()=>setSearchOpen(false)}><section className="search-dialog" role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby="search-title" onClick={e=>e.stopPropagation()}><header><div><h2 id="search-title">Results for “{query}”</h2></div><button className="icon-button" aria-label="Close search" onClick={()=>setSearchOpen(false)}><X size={21}/></button></header><form className="search-options" onSubmit={e=>{e.preventDefault();search(query);}}><label>Search query<input aria-label="Search query" value={query} onChange={e=>setQuery(e.target.value)}/></label><label>Match<select value={searchOptions.mode} onChange={e=>setSearchOptions(options=>({...options,mode:e.target.value as SearchOptions['mode']}))}><option value="phrase">Exact phrase</option><option value="all">All words</option><option value="any">Any word</option><option value="boolean">Boolean (AND / OR / NOT)</option></select></label><label>Book<select value={searchOptions.bookId} onChange={e=>setSearchOptions(options=>({...options,bookId:e.target.value}))}><option value="">All installed books</option>{manifest?.books.map(book=><option key={book.id} value={book.id}>{book.name}</option>)}</select></label><label>Testament<select value={searchOptions.testament} onChange={e=>setSearchOptions(options=>({...options,testament:e.target.value as SearchOptions['testament']}))}><option value="">Both</option><option value="old">Old Testament</option><option value="new">New Testament</option></select></label><label>Exclude words<input value={searchOptions.exclude} onChange={e=>setSearchOptions(options=>({...options,exclude:e.target.value}))}/></label><div className="button-row"><button className="primary" type="submit">Search source</button><button className="secondary" type="button" onClick={saveCurrentSearch}>Save search</button><button className="secondary" type="button" onClick={()=>searchPrivateStudy(query)}>Search my private study</button></div><p className="muted">Scope: {manifest?.edition.name}; source text only. Boolean operators are uppercase; quotation marks group a phrase. Download this edition’s full search index for offline search.</p></form>{searchHistory.length>0&&<section className="search-history"><header><h3>Recent searches · this device</h3><button className="text-button danger" type="button" onClick={()=>void queueHistoryChange(()=>clearSearchHistory())}>Clear history</button></header><div className="search-results">{searchHistory.map(item=><div className="saved-search-row" key={item.id}><button type="button" onClick={()=>{setSearchOptions(item.options);if(item.editionId!==activeEditionId)notify('This search belongs to another edition. Select that edition before running it.');else search(item.query,item.options);}}><strong>{item.query}</strong><small>{item.editionId} · {item.options.mode} · {new Date(item.searchedAt).toLocaleString()}</small></button><button className="text-button danger" type="button" aria-label={`Remove recent search ${item.query}`} onClick={()=>void queueHistoryChange(items=>removeSearchHistory(items,item.id))}>Remove</button></div>)}</div></section>}{savedSearches.length>0&&<section className="saved-searches"><h3>Saved searches · this device</h3><div className="search-results">{savedSearches.map(saved=><div className="saved-search-row" key={saved.id}><button onClick={()=>{setSearchOptions(saved.options);if(saved.editionId!==activeEditionId)notify('This saved search belongs to another edition. Select that edition before running it.');else search(saved.query,saved.options);}}><strong>{saved.name}</strong><small>{saved.editionId} · {saved.options.mode}</small><p>{saved.query}</p></button><button className="text-button danger" aria-label={`Delete saved search ${saved.name}`} onClick={async()=>{try{await persistSearches(removeSavedSearch(savedSearches,saved.id));}catch(error){notify(error instanceof Error?error.message:'Could not delete saved search.');}}}>Delete</button></div>)}</div></section>}{privateSearchMessage&&<section className="private-search-results"><h3>My private study</h3><p className="muted" role="status">{privateSearchMessage}</p>{privateSearchResults.map((item,index)=><button key={`${item.kind}-${index}`} onClick={()=>item.ref&&openPassage(item.ref)}><strong>{item.kind} · {item.label}</strong><p>{item.text}</p></button>)}</section>}{searchBusy?<div className="loading-inline"><LoaderCircle size={20}/>Searching the imported corpus…</div>:searchError?<p className="error-message">{searchError}</p>:<><p className="muted">{searchTotal.toLocaleString()} matches{searchTotal>100?' · showing the first 100':''}. Accent-insensitive search; source spelling is preserved.</p><div className="search-results">{searchResults.map(r=><button key={refKey(r)} onClick={()=>{openPassage(r);setSearchOpen(false);}}><strong>{referenceLabel(r,manifest)}</strong><small>{manifest?.edition.name} · source verse · open for chapter context</small><p lang={manifest?.edition.language}>{r.text}</p></button>)}{!searchResults.length&&<p>No matching source text. Try another word or an exact reference such as John 3:16.</p>}</div></>}</section></div>}
    <input ref={importInput} className="visually-hidden" type="file" accept="application/json,.json" aria-label="Import study backup" onChange={e=>{readBackup(e.target.files?.[0]);e.target.value='';}}/>
    {importPreview&&<div className="dialog-backdrop"><section className="info-dialog" role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby="import-title"><h2 id="import-title">Review this backup</h2><p>{importPreview.bookmarks.length} bookmarks, {importPreview.notes.length} notes, and {importPreview.journal.length} questions.</p><p>Import merges entries. Matching note IDs use the newest modification time; existing unrelated entries are retained.</p><div className="button-row"><button className="primary" disabled={!storageReady} onClick={async()=>{try{const merged=mergeStudy(latestStudy.current,importPreview);await replaceStudy(merged);setImportPreview(null);notify('Backup merged and saved on this device.');}catch(e){notify(e instanceof Error?e.message:'Import failed; existing data was retained.');}}}>Merge backup</button><button className="secondary" onClick={()=>setImportPreview(null)}>{t('cancel')}</button></div></section></div>}
    {info&&<div className="dialog-backdrop" onClick={()=>setInfo(null)}><section className="info-dialog" role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby="info-title" onClick={e=>e.stopPropagation()}><header><h2 id="info-title">{t(info)}</h2><button className="icon-button" aria-label="Close information" onClick={()=>setInfo(null)}><X size={20}/></button></header>{info==='privacy'?<><p>Notes, bookmarks, questions, highlights, reading progress, saved searches, and recent search history are stored in this browser’s device storage. They are not uploaded to an account or sent to an AI provider. This app does not encrypt that local storage. Other applications on the same GitHub Pages origin share the browser security boundary.</p><p>The host receives ordinary requests for application and scripture files. This application adds no analytics, advertising trackers, or mood-history collection. External source links open only when you choose them.</p><p>Downloaded images contain the selected source passage and attribution. JSON and Markdown backups include your private study data; keep them somewhere you trust.</p><p>Browser speech may use a network voice. The voice selector identifies device-local versus network voices when the browser provides that information.</p></>:info==='accessibility'?<><p>Use the skip link to reach the main content. All primary controls are available by keyboard, with visible focus indicators. Press Escape to close overlays, or Control/Command + K to open the command palette. Filter actions, use arrow keys to move, and press Enter to run one.</p><p>Adjust reading size, line spacing, and theme in Settings. Reduced-motion preferences are respected. Source scripture retains its language and spelling.</p><p>Automated and manual checks are recorded in the repository. This is not a claim of independent accessibility certification.</p></>:<><p>Open Read Scripture, choose a book and chapter, then select a verse number. Use the passage inspector for surrounding context, source details, or a private note.</p><p>Search an exact reference such as John 3:16 or a word from the selected source edition. Notes save automatically when device storage is available. Check the displayed save status and export backups regularly.</p><p>Download the complete Bible in Settings for offline access. If a book was not downloaded, reconnect to retrieve it.</p><p>English, German, and Yorùbá open installed editions. The Gen Z English tone opens the Adigun Edition. Nigerian Pidgin translates the selected passage from the World English Bible.</p></>}</section></div>}
  </div>;
}
