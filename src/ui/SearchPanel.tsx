import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { foldAccents, foldGreekSearch } from '@/domain/normalize';
import { booksOf } from '@/io/books';
import { loadGreekLexicon } from '@/io/greekLexicon';
import { LXX_BOOKS, LXX_SOURCE } from '@/io/lxxBooks';
import { loadStrongs } from '@/io/strongs';
import {
  buildAlphaRailItems,
  buildRawGreekLexemes,
  buildRawHebrewLexemes,
  formatLemmaPreview,
  formatStrongsPrefix,
  mergeEnglishGlosses,
  mergeOriginalLexemes,
  queryForEnglishGloss,
  queryForOriginalLexeme,
  type MergedEnglishGloss,
  type MergedOriginalLexeme,
  type RawLexemeItem,
} from '@/search/lexemes';
import {
  searchAllGreek,
  searchScope,
  searchTestament,
  type SearchHit,
  type SearchProgress,
  type SearchQuery,
  type SearchResult,
} from '@/search/morphology';
import { useAppStore } from '@/state/store';
import { displayGloss, morphChips } from './morph';
import { useSheetDrag } from './useSheetDrag';

/**
 * Morphology/concordance search over the current book, testament, or (for
 * Greek) all OT (LXX) + NT, plus an alphabetical Lexeme browser with a frozen
 * top filter pane and a left-hand A–Z / Α–Ω / א–ת quick-jump scroller.
 */

const CASES = ['nominative', 'genitive', 'dative', 'accusative', 'vocative'];
const GENDERS = ['masculine', 'feminine', 'neuter', 'common', 'both'];
const NUMBERS = ['singular', 'dual', 'plural'];
const PERSONS = ['first', 'second', 'third'];
const TENSES = ['present', 'imperfect', 'future', 'aorist', 'perfect', 'pluperfect'];
const VOICES = ['active', 'middle', 'passive', 'middlepassive'];
const MOODS = ['indicative', 'subjunctive', 'optative', 'imperative', 'infinitive', 'participle'];
const POS = [
  'noun',
  'propernoun',
  'pronoun',
  'verb',
  'participle',
  'infinitive',
  'adjective',
  'adverb',
  'article',
  'preposition',
  'conjunction',
  'particle',
  'interjection',
  'numeral',
];

type SearchMode = 'word' | 'lexeme';
type SearchLang = 'grc' | 'hbo';
type LexemeOrder = 'original' | 'english';
type ScopeMode = 'book' | 'all-ot' | 'all-nt' | 'all-greek';

const ALPHA_SLOT_MIN_PX = 18;

function defaultGreekBookKey(testament: 'gnt' | 'ot', edition: string, bookNum: number): string {
  if (testament === 'gnt') return `gnt:${bookNum}`;
  if (testament === 'ot' && edition === 'lxx' && LXX_BOOKS.some((b) => b.num === bookNum)) {
    return `lxx:${bookNum}`;
  }
  return `gnt:${booksOf('gnt')[0]!.num}`;
}

function defaultHebrewBookNum(testament: 'gnt' | 'ot', edition: string, bookNum: number): number {
  if (testament === 'ot' && edition === 'hebrew' && booksOf('ot').some((b) => b.num === bookNum)) {
    return bookNum;
  }
  return booksOf('ot')[0]!.num;
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange(v: string): void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">any</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

export function SearchPanel() {
  const testament = useAppStore((s) => s.testament);
  const edition = useAppStore((s) => s.edition);
  const lxx = testament === 'ot' && edition === 'lxx';
  const currentGreek = testament === 'gnt' || lxx;
  const bookNum = useAppStore((s) => s.bookNum);
  const prefill = useAppStore((s) => s.searchPrefill);
  const consumeSearchPrefill = useAppStore((s) => s.consumeSearchPrefill);
  const openPanel = useAppStore((s) => s.openPanel);
  const navigate = useAppStore((s) => s.navigate);
  const selectToken = useAppStore((s) => s.selectToken);
  const { grabberProps, sheetStyle } = useSheetDrag(() => openPanel('none'));

  const [mode, setMode] = useState<SearchMode>('word');
  const [searchLang, setSearchLang] = useState<SearchLang>(currentGreek ? 'grc' : 'hbo');
  const [strongsOnly, setStrongsOnly] = useState(false);
  const [lexemeOrder, setLexemeOrder] = useState<LexemeOrder>('original');
  const [lexemeFilter, setLexemeFilter] = useState('');
  const [rawLexemes, setRawLexemes] = useState<RawLexemeItem[] | null>(null);
  const [lexemeError, setLexemeError] = useState(false);

  const [q, setQ] = useState<SearchQuery>({ field: 'any' });
  const [activeGroupLabel, setActiveGroupLabel] = useState<string | null>(null);
  const [scope, setScope] = useState<ScopeMode>('book');
  const [selectedGreekBookKey, setSelectedGreekBookKey] = useState<string>(() =>
    defaultGreekBookKey(testament, edition, bookNum),
  );
  const [selectedHebrewBookNum, setSelectedHebrewBookNum] = useState<number>(() =>
    defaultHebrewBookNum(testament, edition, bookNum),
  );
  const [result, setResult] = useState<SearchResult | null>(null);
  const [progress, setProgress] = useState<SearchProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [railMaxSlots, setRailMaxSlots] = useState<number>(30);
  const [scrubLetter, setScrubLetter] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lexemeScrollRef = useRef<HTMLDivElement | null>(null);
  const alphaNavRef = useRef<HTMLElement | null>(null);
  const cleanupRailDrag = useRef<(() => void) | null>(null);

  const greek = searchLang === 'grc';
  const gntBooks = useMemo(() => booksOf('gnt'), []);
  const otBooks = useMemo(() => booksOf('ot'), []);

  useEffect(() => {
    if (!greek && (scope === 'all-nt' || scope === 'all-greek')) setScope('all-ot');
  }, [greek, scope]);

  useEffect(() => {
    if (prefill) {
      setMode('word');
      setSearchLang(currentGreek ? 'grc' : 'hbo');
      setQ({ field: 'any', ...prefill });
      setActiveGroupLabel(null);
      setScope('book');
      if (currentGreek) {
        setSelectedGreekBookKey(defaultGreekBookKey(testament, edition, bookNum));
      } else {
        setSelectedHebrewBookNum(defaultHebrewBookNum(testament, edition, bookNum));
      }
      consumeSearchPrefill();
    }
  }, [prefill, currentGreek, testament, edition, bookNum, consumeSearchPrefill]);

  useEffect(() => {
    if (mode !== 'lexeme') return;
    let cancelled = false;
    setLexemeError(false);
    setRawLexemes(null);
    const loader = greek
      ? Promise.all([loadGreekLexicon(), loadStrongs('grc').catch(() => undefined)]).then(
          ([entries, strongsEntries]) => buildRawGreekLexemes(entries, strongsEntries),
        )
      : loadStrongs('hbo').then(buildRawHebrewLexemes);
    loader
      .then((rows) => {
        if (!cancelled) setRawLexemes(rows);
      })
      .catch(() => {
        if (!cancelled) setLexemeError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, greek]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      cleanupRailDrag.current?.();
    },
    [],
  );

  const scopedRawLexemes = useMemo(() => {
    if (!rawLexemes) return null;
    if (greek && strongsOnly) return rawLexemes.filter((item) => !!item.strong);
    return rawLexemes;
  }, [rawLexemes, greek, strongsOnly]);

  const filteredOriginalLexemes = useMemo(() => {
    if (!scopedRawLexemes || lexemeOrder !== 'original') return [];
    const merged = mergeOriginalLexemes(scopedRawLexemes, searchLang);
    const raw = lexemeFilter.trim();
    if (!raw) return merged;
    const folded = greek ? foldGreekSearch(raw) : foldAccents(raw);
    const lower = raw.toLowerCase();
    return merged.filter(
      (row) =>
        row.foldedLemma.includes(folded) ||
        row.foldedGloss.includes(lower) ||
        row.strongs.some((s) => s.toLowerCase().includes(lower)),
    );
  }, [scopedRawLexemes, lexemeOrder, searchLang, lexemeFilter, greek]);

  const filteredEnglishGlosses = useMemo(() => {
    if (!scopedRawLexemes || lexemeOrder !== 'english') return [];
    const merged = mergeEnglishGlosses(scopedRawLexemes, searchLang);
    const lower = lexemeFilter.trim().toLowerCase();
    if (!lower) return merged;
    return merged.filter((row) => row.foldedGloss.includes(lower));
  }, [scopedRawLexemes, lexemeOrder, searchLang, lexemeFilter]);

  const { letters, firstIndexByLetter } = useMemo(() => {
    const first = new Map<string, number>();
    const list = lexemeOrder === 'english' ? filteredEnglishGlosses : filteredOriginalLexemes;
    list.forEach((row, index) => {
      if (!first.has(row.letter)) first.set(row.letter, index);
    });
    return { letters: [...first.keys()], firstIndexByLetter: first };
  }, [filteredOriginalLexemes, filteredEnglishGlosses, lexemeOrder]);

  useEffect(() => {
    if (mode !== 'lexeme') return;
    const nav = alphaNavRef.current;
    if (!nav) return;
    const measure = () => {
      const h = nav.clientHeight;
      if (h > 0) setRailMaxSlots(Math.max(5, Math.floor((h - 8) / ALPHA_SLOT_MIN_PX)));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [mode, letters.length]);

  const railItems = useMemo(
    () => buildAlphaRailItems(letters, railMaxSlots),
    [letters, railMaxSlots],
  );

  const jumpToLetter = useCallback((letter: string) => {
    const el = lexemeScrollRef.current?.querySelector<HTMLElement>(
      `[data-letter="${CSS.escape(letter)}"]`,
    );
    el?.scrollIntoView({ block: 'start' });
  }, []);

  const letterAtClientY = useCallback(
    (nav: HTMLElement, clientY: number): string | undefined => {
      if (letters.length === 0) return undefined;
      const rect = nav.getBoundingClientRect();
      if (rect.height <= 0) return letters[0];
      const ratio = Math.max(0, Math.min(0.9999, (clientY - rect.top) / rect.height));
      return letters[Math.floor(ratio * letters.length)];
    },
    [letters],
  );

  const onRailPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!e.isPrimary || e.button !== 0 || letters.length === 0 || cleanupRailDrag.current) return;
    const nav = e.currentTarget;
    const { pointerId } = e;
    e.preventDefault();

    const targetBtn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-rail-target]');
    let lastLetter = targetBtn?.dataset.railTarget ?? letterAtClientY(nav, e.clientY);
    if (lastLetter) {
      setScrubLetter(lastLetter);
      jumpToLetter(lastLetter);
    }

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const next = letterAtClientY(nav, ev.clientY);
      if (next && next !== lastLetter) {
        lastLetter = next;
        setScrubLetter(next);
        jumpToLetter(next);
      }
    };

    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanupRailDrag.current?.();
      setScrubLetter(null);
    };

    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    nav.addEventListener('lostpointercapture', end);
    cleanupRailDrag.current = () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      nav.removeEventListener('lostpointercapture', end);
      cleanupRailDrag.current = null;
    };
    try {
      nav.setPointerCapture(pointerId);
    } catch {
      // Window listeners still track the active pointer.
    }
  };

  const patch = (p: Partial<SearchQuery>) => {
    if ('text' in p || 'strong' in p) {
      setActiveGroupLabel(null);
      setQ((prev) => ({ ...prev, strongs: undefined, lemmas: undefined, ...p }));
    } else {
      setQ((prev) => ({ ...prev, ...p }));
    }
  };

  async function runQuery(targetQuery: SearchQuery, targetScope: ScopeMode) {
    if (running) return;
    const effectiveQuery: SearchQuery =
      greek && strongsOnly ? { ...targetQuery, strongsOnly: true } : targetQuery;
    abortRef.current = new AbortController();
    setRunning(true);
    setResult(null);
    setProgress(null);
    try {
      let r: SearchResult;
      if (!greek) {
        if (targetScope === 'book') {
          const targetBook = otBooks.find((b) => b.num === selectedHebrewBookNum) ?? otBooks[0]!;
          r = await searchScope(
            {
              testament: 'ot',
              edition: 'hebrew',
              bookNum: targetBook.num,
              startChapter: 1,
              endChapter: targetBook.chapters,
            },
            effectiveQuery,
            { signal: abortRef.current.signal, onProgress: setProgress },
          );
        } else {
          r = await searchTestament('ot', effectiveQuery, {
            edition: 'hebrew',
            signal: abortRef.current.signal,
            onProgress: (p) => setProgress({ chaptersDone: p.chaptersDone, chaptersTotal: p.chaptersTotal }),
          });
        }
      } else if (targetScope === 'all-greek') {
        r = await searchAllGreek(effectiveQuery, {
          signal: abortRef.current.signal,
          onProgress: (p) => setProgress({ chaptersDone: p.chaptersDone, chaptersTotal: p.chaptersTotal }),
        });
      } else if (targetScope === 'all-ot') {
        r = await searchTestament('ot', effectiveQuery, {
          edition: 'lxx',
          signal: abortRef.current.signal,
          onProgress: (p) => setProgress({ chaptersDone: p.chaptersDone, chaptersTotal: p.chaptersTotal }),
        });
      } else if (targetScope === 'all-nt') {
        r = await searchTestament('gnt', effectiveQuery, {
          signal: abortRef.current.signal,
          onProgress: (p) => setProgress({ chaptersDone: p.chaptersDone, chaptersTotal: p.chaptersTotal }),
        });
      } else {
        const [prefix, numStr] = selectedGreekBookKey.split(':');
        const targetNum = Number(numStr);
        const targetIsLxx = prefix === 'lxx';
        const targetBook = targetIsLxx
          ? (LXX_BOOKS.find((b) => b.num === targetNum) ?? LXX_BOOKS[0]!)
          : (gntBooks.find((b) => b.num === targetNum) ?? gntBooks[0]!);
        r = await searchScope(
          {
            testament: targetIsLxx ? 'ot' : 'gnt',
            edition: targetIsLxx ? 'lxx' : 'hebrew',
            bookNum: targetBook.num,
            startChapter: 1,
            endChapter: targetBook.chapters,
          },
          effectiveQuery,
          { signal: abortRef.current.signal, onProgress: setProgress },
        );
      }
      setResult(r);
    } finally {
      setRunning(false);
    }
  }

  function selectOriginalLexeme(row: MergedOriginalLexeme) {
    const nextQuery = queryForOriginalLexeme(row);
    const isMulti = Boolean(nextQuery.strongs || nextQuery.lemmas);
    setActiveGroupLabel(
      isMulti
        ? `${row.lemma}${row.strongs.length > 0 ? ` (${formatStrongsPrefix(row.strongs)})` : ''}`
        : null,
    );
    setMode('word');
    setQ(nextQuery);
    void runQuery(nextQuery, scope);
  }

  function selectEnglishGloss(row: MergedEnglishGloss) {
    const nextQuery = queryForEnglishGloss(row);
    const isMulti = Boolean(nextQuery.strongs || nextQuery.lemmas);
    setActiveGroupLabel(
      isMulti ? `“${row.gloss}” (${row.lemmas.length} lexemes)` : null,
    );
    setMode('word');
    setQ(nextQuery);
    void runQuery(nextQuery, scope);
  }

  function openHit(hit: SearchHit) {
    selectToken(hit.token);
    const hitIsLxx = hit.token.sourceId === LXX_SOURCE;
    const verseTarget = hitIsLxx ? (hit.token.lxxAnnotation?.verseLabel ?? hit.token.verse) : hit.token.verse;
    navigate(
      hit.token.testament,
      hit.token.bookNum,
      hit.token.chapter,
      verseTarget,
      hitIsLxx ? 'lxx' : 'hebrew',
    );
  }

  const scopeSelector = (
    <div className="scope-controls" role="tablist" aria-label="Scope">
      <div className="scope-book-group">
        <button
          type="button"
          role="tab"
          aria-selected={scope === 'book'}
          className={`scope-pill${scope === 'book' ? ' on' : ''}`}
          onClick={() => setScope('book')}
        >
          Selected book
        </button>
        {scope === 'book' && (
          <select
            className="scope-book-select"
            aria-label="Book to search"
            value={greek ? selectedGreekBookKey : String(selectedHebrewBookNum)}
            onChange={(e) => {
              if (greek) setSelectedGreekBookKey(e.target.value);
              else setSelectedHebrewBookNum(Number(e.target.value));
            }}
          >
            {greek ? (
              <>
                <optgroup label="Old Testament (LXX)">
                  {LXX_BOOKS.map((b) => (
                    <option key={`lxx:${b.num}`} value={`lxx:${b.num}`}>
                      {b.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="New Testament">
                  {gntBooks.map((b) => (
                    <option key={`gnt:${b.num}`} value={`gnt:${b.num}`}>
                      {b.name}
                    </option>
                  ))}
                </optgroup>
              </>
            ) : (
              otBooks.map((b) => (
                <option key={b.num} value={String(b.num)}>
                  {b.name}
                </option>
              ))
            )}
          </select>
        )}
      </div>
      <div className="segmented compact">
        <button
          type="button"
          role="tab"
          aria-selected={scope === 'all-ot'}
          className={scope === 'all-ot' ? 'on' : ''}
          onClick={() => setScope('all-ot')}
        >
          All OT
        </button>
        {greek && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'all-nt'}
              className={scope === 'all-nt' ? 'on' : ''}
              onClick={() => setScope('all-nt')}
            >
              All NT
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'all-greek'}
              className={scope === 'all-greek' ? 'on' : ''}
              onClick={() => setScope('all-greek')}
            >
              All Greek OT/NT
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="sheet-backdrop" onClick={() => openPanel('none')}>
      <section
        className="panel-sheet search-sheet"
        role="dialog"
        aria-label="Morphology search"
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grabber" {...grabberProps} />
        <div className="panel-desktop-actions">
          <button
            type="button"
            className="close"
            aria-label="Close search"
            onClick={() => openPanel('none')}
          >
            ✕
          </button>
        </div>

        <div className="search-frozen">
          <div className="field-row">
            <div className="segmented compact" role="tablist" aria-label="Search mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'word'}
                className={mode === 'word' ? 'on' : ''}
                onClick={() => setMode('word')}
              >
                By word
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'lexeme'}
                className={mode === 'lexeme' ? 'on' : ''}
                onClick={() => setMode('lexeme')}
              >
                By lexeme
              </button>
            </div>
            <div className="segmented compact" role="tablist" aria-label="Search language">
              <button
                type="button"
                role="tab"
                aria-selected={searchLang === 'grc'}
                className={searchLang === 'grc' ? 'on' : ''}
                onClick={() => setSearchLang('grc')}
              >
                Greek
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={searchLang === 'hbo'}
                className={searchLang === 'hbo' ? 'on' : ''}
                onClick={() => setSearchLang('hbo')}
              >
                Hebrew (OT only)
              </button>
            </div>
          </div>

          {mode === 'lexeme' && (
            <>
              <div className="field-row">
                <div className="segmented compact" role="tablist" aria-label="Lexeme order">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={lexemeOrder === 'original'}
                    className={lexemeOrder === 'original' ? 'on' : ''}
                    onClick={() => setLexemeOrder('original')}
                  >
                    {greek ? 'Greek A–Ω' : 'Hebrew א–ת'}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={lexemeOrder === 'english'}
                    className={lexemeOrder === 'english' ? 'on' : ''}
                    onClick={() => setLexemeOrder('english')}
                  >
                    English gloss
                  </button>
                </div>
                <label className="field grow">
                  <span>Filter</span>
                  <input
                    type="search"
                    value={lexemeFilter}
                    placeholder={
                      lexemeOrder === 'english'
                        ? 'Filter English gloss…'
                        : greek
                          ? 'Filter G-number, root, or gloss…'
                          : 'Filter H-number, root, or gloss…'
                    }
                    onChange={(e) => setLexemeFilter(e.target.value)}
                  />
                </label>
              </div>
              <div className="field-row">
                {scopeSelector}
                {greek && (
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={strongsOnly}
                      onChange={(e) => setStrongsOnly(e.target.checked)}
                    />
                    <span>Strong’s words only</span>
                  </label>
                )}
              </div>
              {greek && scope === 'all-greek' && (
                <p className="search-scope-note">
                  Download all books to cache in{' '}
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => openPanel('settings')}
                  >
                    Settings
                  </button>{' '}
                  to speed up search.
                </p>
              )}
            </>
          )}
        </div>

        <div className="search-body">
          {mode === 'word' ? (
            <div className="search-scroll">
              <form
                className="search-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runQuery(q, scope);
                }}
              >
                <div className="field-row">
                  <label className="field grow">
                    <span>Text</span>
                    <input
                      type="search"
                      value={q.text ?? ''}
                      placeholder={greek ? 'λογος, λέγω, word…' : 'ברא, אלהים, God…'}
                      onChange={(e) => patch({ text: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>In</span>
                    <select
                      value={q.field ?? 'any'}
                      onChange={(e) => patch({ field: e.target.value as SearchQuery['field'] })}
                    >
                      <option value="any">any</option>
                      <option value="surface">surface</option>
                      <option value="lemma">lemma</option>
                      <option value="gloss">gloss</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Strong’s</span>
                    <input
                      type="search"
                      className="narrow"
                      value={q.strong ?? ''}
                      placeholder={greek ? 'G3056' : 'H430'}
                      onChange={(e) => patch({ strong: e.target.value })}
                    />
                  </label>
                </div>

                <div className="field-row">
                  <Select label="POS" value={q.pos ?? ''} options={POS} onChange={(v) => patch({ pos: v || undefined })} />
                  {greek && (
                    <>
                      <Select label="Case" value={q.case ?? ''} options={CASES} onChange={(v) => patch({ case: v || undefined })} />
                      <Select label="Tense" value={q.tense ?? ''} options={TENSES} onChange={(v) => patch({ tense: v || undefined })} />
                      <Select label="Voice" value={q.voice ?? ''} options={VOICES} onChange={(v) => patch({ voice: v || undefined })} />
                      <Select label="Mood" value={q.mood ?? ''} options={MOODS} onChange={(v) => patch({ mood: v || undefined })} />
                    </>
                  )}
                  <Select label="Gender" value={q.gender ?? ''} options={GENDERS} onChange={(v) => patch({ gender: v || undefined })} />
                  <Select label="Number" value={q.number ?? ''} options={NUMBERS} onChange={(v) => patch({ number: v || undefined })} />
                  <Select label="Person" value={q.person ?? ''} options={PERSONS} onChange={(v) => patch({ person: v || undefined })} />
                </div>

                <div className="field-row">
                  {scopeSelector}
                  {greek && (
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={strongsOnly}
                        onChange={(e) => setStrongsOnly(e.target.checked)}
                      />
                      <span>Strong’s words only</span>
                    </label>
                  )}
                  <div className="grow" />
                  {running ? (
                    <button type="button" className="button" onClick={() => abortRef.current?.abort()}>
                      Stop
                    </button>
                  ) : (
                    <button type="submit" className="button primary">
                      Search
                    </button>
                  )}
                </div>
              </form>

              {activeGroupLabel && (
                <div className="notice" role="status">
                  Searching merged entry: <strong>{activeGroupLabel}</strong>{' '}
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      setActiveGroupLabel(null);
                      setQ((prev) => ({ ...prev, strongs: undefined, lemmas: undefined }));
                    }}
                  >
                    Clear
                  </button>
                </div>
              )}

              {running && progress && (
                <div className="progress" role="status">
                  <progress value={progress.chaptersDone} max={progress.chaptersTotal} />{' '}
                  {progress.chaptersDone}/{progress.chaptersTotal} chapters
                </div>
              )}

              {result && (
                <div className="results">
                  <p className="results-count" role="status">
                    {result.hits.length}
                    {result.capped ? '+' : ''} result{result.hits.length === 1 ? '' : 's'}
                    {result.failedChapters.length > 0 &&
                      ` · ${result.failedChapters.length} chapter(s) unavailable`}
                  </p>
                  <ul className="hit-list">
                    {result.hits.map((hit) => (
                      <li key={hit.token.id}>
                        <button type="button" className="hit" onClick={() => openHit(hit)}>
                          <span className="hit-ref">{hit.ref}</span>
                          <span className={`hit-surface ${hit.token.language}`}>{hit.token.surface}</span>
                          <span className="hit-meta">
                            <span className={hit.token.language}>{hit.token.lemma}</span>
                            {' · '}
                            {displayGloss(hit.token)}
                          </span>
                          <span className="chips">
                            {morphChips(hit.token).map((c, i) => (
                              <span key={i} className="chip">
                                {c}
                              </span>
                            ))}
                          </span>
                          <span className={`hit-context ${hit.token.language}`}>{hit.context}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="lexeme-pane">
              {letters.length > 0 && (
                <nav
                  ref={alphaNavRef}
                  className={`alpha-scroller${scrubLetter ? ' scrubbing' : ''}`}
                  aria-label="Jump to letter"
                  onPointerDown={onRailPointerDown}
                >
                  {railItems.map((item, idx) => (
                    <button
                      key={`${item.kind}:${item.target}:${idx}`}
                      type="button"
                      className={`alpha-btn${item.kind === 'dot' ? ' alpha-dot' : ''}${scrubLetter === item.target ? ' active' : ''}`}
                      data-rail-target={item.target}
                      aria-label={item.kind === 'dot' ? `Jump near ${item.target}` : item.label}
                      onClick={() => jumpToLetter(item.target)}
                    >
                      {item.label}
                    </button>
                  ))}
                  {scrubLetter && (
                    <div className="alpha-scrub-badge" aria-hidden="true">
                      {scrubLetter}
                    </div>
                  )}
                </nav>
              )}
              <div className="search-scroll" ref={lexemeScrollRef}>
                {lexemeError && (
                  <p className="notice" role="alert">
                    Lexeme list is unavailable offline.
                  </p>
                )}
                {!rawLexemes && !lexemeError && <p className="notice">Loading lexemes…</p>}
                {rawLexemes && (
                  <div className="results">
                    <p className="results-count" role="status">
                      {lexemeOrder === 'english'
                        ? `${filteredEnglishGlosses.length.toLocaleString()} gloss${filteredEnglishGlosses.length === 1 ? '' : 'es'}`
                        : `${filteredOriginalLexemes.length.toLocaleString()} lexeme${filteredOriginalLexemes.length === 1 ? '' : 's'}`}
                    </p>
                    <ul className="hit-list lexeme-list">
                      {lexemeOrder === 'english'
                        ? filteredEnglishGlosses.map((row, idx) => {
                            const isFirst = firstIndexByLetter.get(row.letter) === idx;
                            return (
                              <li key={row.id} data-letter={isFirst ? row.letter : undefined}>
                                <button type="button" className="hit" onClick={() => selectEnglishGloss(row)}>
                                  <span>{row.gloss}</span>
                                  <span className={`hit-meta ${greek ? 'grc' : 'hbo'}`}>
                                    {formatLemmaPreview(row.lemmas)}
                                  </span>
                                </button>
                              </li>
                            );
                          })
                        : filteredOriginalLexemes.map((row, idx) => {
                            const isFirst = firstIndexByLetter.get(row.letter) === idx;
                            const strongPrefix = formatStrongsPrefix(row.strongs);
                            return (
                              <li key={row.id} data-letter={isFirst ? row.letter : undefined}>
                                <button type="button" className="hit" onClick={() => selectOriginalLexeme(row)}>
                                  <span>
                                    {strongPrefix ? `${strongPrefix} - ` : ''}
                                    <span className={greek ? 'grc' : 'hbo'}>{row.lemma}</span>
                                    {row.gloss ? ` - ${row.gloss}` : ''}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
