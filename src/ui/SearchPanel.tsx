import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { foldAccents, foldGreekSearch } from '@/domain/normalize';
import { booksOf } from '@/io/books';
import { loadGreekHeadwords } from '@/io/greekHeadwords';
import { loadGreekLexicon } from '@/io/greekLexicon';
import { LXX_BOOKS, LXX_SOURCE } from '@/io/lxxBooks';
import { askedLetteredStrong, loadStrongs, strongsEntry } from '@/io/strongs';
import { preloadLexicons } from '@/io/preloadLexicons';
import {
  buildRawGreekLexemes,
  buildRawHebrewLexemes,
  formatLemmaPreview,
  formatStrongsPrefix,
  mergeEnglishGlosses,
  mergeOriginalLexemes,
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
import { loadFamilies, loadWords } from '@/io/roots';
import { isWord, searchFamilies, soundingOf, type WordFamily } from '@/search/families';
import { isLatinWord, transliterated, withTransliterated } from '@/search/transliteration';
import { useAppStore } from '@/state/store';
import { AlphaRail } from './AlphaRail';
import { ChunkedList } from './ChunkedList';
import { FamilyList, FamilyToggle } from './FamilyList';
import { DidYouMean } from './DidYouMean';
import { queryFor } from './wordQuery';
import { LexemeWindow, type Lexeme } from './LexemeWindow';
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
/** Clears a search for one merged entry, back to the plain fields. */
const withoutGroup = { strongs: undefined, lemmas: undefined, lexemes: undefined, lexemeBooks: undefined } satisfies SearchQuery;

type ScopeMode = 'book' | 'all-ot' | 'all-nt' | 'all-greek';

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

const MAX_CHOICES = 5;

/** The words that a spelling in Latin letters stands for; none if it is English or the dictionary is missing. */
const wordsFor = (language: SearchLang, spelling: string): Promise<WordFamily[]> => isLatinWord(spelling)
  ? loadWords(language).then((words) => transliterated(words, spelling, soundingOf).map((word) => ({ id: word.key, words: [word], others: [] })), () => [])
  : Promise.resolve([]);

export function SearchPanel() {
  const testament = useAppStore((s) => s.testament);
  const edition = useAppStore((s) => s.edition);
  const lxx = testament === 'ot' && edition === 'lxx';
  const currentGreek = testament === 'gnt' || lxx;
  const bookNum = useAppStore((s) => s.bookNum);
  const prefill = useAppStore((s) => s.searchPrefill);
  const [opened, setOpened] = useState<{ title: string; lexemes: Lexeme[] } | null>(null);
  const searchTarget = useAppStore((s) => s.searchTarget);
  const consumeSearchPrefill = useAppStore((s) => s.consumeSearchPrefill);
  const openPanel = useAppStore((s) => s.openPanel);
  const openStrongs = useAppStore((s) => s.openStrongs);
  const families = useAppStore((s) => s.wordFamilies);
  const navigate = useAppStore((s) => s.navigate);
  const selectToken = useAppStore((s) => s.selectToken);
  const { sheetProps } = useSheetDrag(() => openPanel('none'));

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
  const abortRef = useRef<AbortController | null>(null);
  /** What the text may stand for, while the reader is asked; then what the search took it for. */
  const [choices, setChoices] = useState<WordFamily[] | null>(null);
  const [taken, setTaken] = useState<{ option: WordFamily; options: WordFamily[] } | null>(null);
  const [familyError, setFamilyError] = useState(false);
  const resultScrollRef = useRef<HTMLDivElement | null>(null);
  /** Set while a search that a dictionary entry asked for has yet to show its results. */
  const revealResultsRef = useRef(false);
  const lexemeScrollRef = useRef<HTMLDivElement | null>(null);

  const greek = searchLang === 'grc';
  const gntBooks = useMemo(() => booksOf('gnt'), []);
  const otBooks = useMemo(() => booksOf('ot'), []);

  useEffect(() => {
    if (!greek && (scope === 'all-nt' || scope === 'all-greek')) setScope('all-ot');
  }, [greek, scope]);

  useEffect(() => {
    if (prefill && searchTarget) {
      setOpened(null);
      setTaken(null);
      setChoices(null);
      // From a dictionary entry: fill in the word and run it over one book or testament.
      const hebrew = searchTarget === 'all-hbo' || searchTarget.startsWith('hbo:');
      const whole: Record<string, ScopeMode> = { 'all-ot': 'all-ot', 'all-nt': 'all-nt', 'all-hbo': 'all-ot' };
      const target = whole[searchTarget] ?? 'book';
      const bookKey = target === 'book' && !hebrew ? searchTarget : selectedGreekBookKey;
      const hebrewBook = target === 'book' && hebrew ? Number(searchTarget.slice(4)) : selectedHebrewBookNum;
      setMode('word');
      setSearchLang(hebrew ? 'hbo' : 'grc');
      setQ({ field: 'any', ...prefill });
      setActiveGroupLabel(prefill.text ?? null);
      setScope(target);
      setSelectedGreekBookKey(bookKey);
      setSelectedHebrewBookNum(hebrewBook);
      consumeSearchPrefill();
      revealResultsRef.current = true;
      void runQuery(prefill, target, { greek: !hebrew, bookKey, hebrewBook });
    } else if (prefill) {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per prefill, with that render's runQuery
  }, [prefill, currentGreek, testament, edition, bookNum, consumeSearchPrefill]);

  useEffect(() => preloadLexicons(searchLang), [searchLang]);

  // A word is taken for the text as it stands, in this language, alone or with its family.
  useEffect(() => setTaken(null), [searchLang, families]);

  /** Searches for a word of the dictionary or a family, with the other fields of the form as they stand. */
  async function searchOption(option: WordFamily, options: WordFamily[]) {
    setChoices(null);
    setTaken({ option, options });
    revealResultsRef.current = true;
    await runQuery({ ...q, strong: undefined, ...await queryFor(option.words) }, scope);
  }

  function searchAsTyped() {
    setChoices(null);
    setTaken(null);
    return runQuery(q, scope);
  }

  async function submit() {
    setFamilyError(false);
    if (taken) return searchOption(taken.option, taken.options);
    const text = (q.text ?? '').trim();
    const asked = text || (q.strong ?? '').trim();
    if (q.lexemes || !asked) return searchAsTyped();
    if (!families) {
      // "In: gloss" keeps the text English.
      const options = q.field === 'gloss' ? [] : await wordsFor(searchLang, text);
      return options.length ? setChoices(options) : searchAsTyped();
    }
    let found: WordFamily[];
    try {
      found = searchFamilies(await loadFamilies(searchLang), asked);
    } catch {
      return setFamilyError(true);
    }
    const exact = /\p{Script=Latin}{2}/u.test(asked) ? [] : found.filter(({ words }) => words.some((word) => isWord(word, asked)));
    if (exact.length === 1) return searchOption(exact[0]!, exact);
    const options = (exact.length ? exact : found).slice(0, MAX_CHOICES);
    return options.length ? setChoices(options) : searchAsTyped();
  }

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

  useEffect(() => () => abortRef.current?.abort(), []);

  // On a phone the form fills the sheet: bring the progress bar, then the results, into view.
  const searching = progress !== null;
  useEffect(() => {
    if (!revealResultsRef.current) return;
    resultScrollRef.current?.querySelector(result ? '.results' : '.progress')?.scrollIntoView({ block: 'start' });
    if (result) revealResultsRef.current = false;
  }, [searching, result]);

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
    const lettered = greek ? undefined : askedLetteredStrong(raw);
    if (lettered !== undefined) return merged.filter((row) => row.strongs.includes(`H${lettered}`));
    const found = merged.filter(
      (row) =>
        row.foldedLemma.includes(folded) ||
        row.foldedGloss.includes(lower) ||
        row.strongs.some((s) => s.toLowerCase().includes(lower)),
    );
    return withTransliterated(found, merged, raw, (row) => ({
      lemma: row.lemma, meaning: row.gloss, name: /^\p{Lu}/u.test(row.gloss),
      translit: greek ? undefined : strongsEntry('hbo', row.strongs[0] ?? '')?.translit,
    }));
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

  const jumpToLetter = useCallback((letter: string) => {
    const el = lexemeScrollRef.current?.querySelector<HTMLElement>(
      `[data-letter="${CSS.escape(letter)}"]`,
    );
    el?.scrollIntoView({ block: 'start' });
  }, []);

  const patch = (p: Partial<SearchQuery>) => {
    if ('text' in p || 'strong' in p || 'field' in p) {
      setActiveGroupLabel(null);
      setTaken(null);
      setQ((prev) => ({ ...prev, ...withoutGroup, ...p }));
    } else {
      setQ((prev) => ({ ...prev, ...p }));
    }
  };

  async function runQuery(
    targetQuery: SearchQuery,
    targetScope: ScopeMode,
    { greek, bookKey, hebrewBook } = { greek: searchLang === 'grc', bookKey: selectedGreekBookKey, hebrewBook: selectedHebrewBookNum },
  ) {
    if (running) return;
    const effectiveQuery: SearchQuery =
      greek && strongsOnly ? { ...targetQuery, strongsOnly: true } : targetQuery;
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setResult(null);
    setProgress(null);
    try {
      let r: SearchResult;
      if (!greek) {
        if (targetScope === 'book') {
          const targetBook = otBooks.find((b) => b.num === hebrewBook) ?? otBooks[0]!;
          r = await searchScope(
            {
              testament: 'ot',
              edition: 'hebrew',
              bookNum: targetBook.num,
              startChapter: 1,
              endChapter: targetBook.chapters,
            },
            effectiveQuery,
            { signal: controller.signal, onProgress: setProgress },
          );
        } else {
          r = await searchTestament('ot', effectiveQuery, {
            edition: 'hebrew',
            signal: controller.signal,
            onProgress: (p) => setProgress({ chaptersDone: p.chaptersDone, chaptersTotal: p.chaptersTotal }),
          });
        }
      } else if (targetScope === 'all-greek') {
        r = await searchAllGreek(effectiveQuery, {
          signal: controller.signal,
          onProgress: (p) => setProgress({ chaptersDone: p.chaptersDone, chaptersTotal: p.chaptersTotal }),
        });
      } else if (targetScope === 'all-ot') {
        r = await searchTestament('ot', effectiveQuery, {
          edition: 'lxx',
          signal: controller.signal,
          onProgress: (p) => setProgress({ chaptersDone: p.chaptersDone, chaptersTotal: p.chaptersTotal }),
        });
      } else if (targetScope === 'all-nt') {
        r = await searchTestament('gnt', effectiveQuery, {
          signal: controller.signal,
          onProgress: (p) => setProgress({ chaptersDone: p.chaptersDone, chaptersTotal: p.chaptersTotal }),
        });
      } else {
        const [prefix, numStr] = bookKey.split(':');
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
          { signal: controller.signal, onProgress: setProgress },
        );
      }
      if (abortRef.current === controller) setResult(r);
    } finally {
      if (abortRef.current === controller) setRunning(false);
    }
  }


  /** The words behind a row: a Hebrew row joins its numbers, a Greek one may hold several words. */
  async function openRow(title: string, members: string[], merged?: MergedOriginalLexeme) {
    if (!greek) {
      const rows = merged ? [merged] : rawLexemes!.filter((item) => members.includes(item.id))
        .map((item) => ({ strongs: [item.strong!], lemma: item.lemma, gloss: item.gloss }));
      setOpened({ title, lexemes: rows.map(({ strongs, lemma, gloss }) => ({ language: 'hbo', entry: { strongs, lemma, gloss } })) });
      return;
    }
    const words = (await loadGreekHeadwords()).filter((word) => word.members.some((id) => members.includes(id)));
    setOpened({ title, lexemes: words.map((entry) => ({ language: 'grc', entry })) });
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
        {...sheetProps}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grabber" />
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
            <button type="button" className="mini open-dictionary" onClick={() => openStrongs('')}>
              Open dictionary
            </button>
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
                <FamilyToggle />
              </div>
            </>
          )}
        </div>

        <div className="search-body">
          {mode === 'word' ? (
            <div className="search-scroll" ref={resultScrollRef}>
              <form
                className="search-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                <div className="field-row">
                  <label className="field grow">
                    <span>Text</span>
                    <input
                      type="search"
                      value={q.text ?? ''}
                      placeholder={greek ? 'λογος, logos, word…' : 'חסד, hesed, mercy…'}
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
                  <FamilyToggle />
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

              {familyError && <p className="notice" role="alert">Word families are unavailable. Untick “Word families” to search for the text alone.</p>}

              {taken && (
                <div className="notice" role="status">
                  Searching {taken.option.words.length > 1 ? 'the word family of' : 'for'}{' '}
                  <strong className={searchLang}>{taken.option.words[0]!.lemma}</strong>
                  {taken.option.words.length > 1 && ` (${taken.option.words.length} words)`}{' '}
                  {taken.options.length > 1 && (
                    <button type="button" className="link-btn" disabled={running} onClick={() => setChoices(taken.options)}>Change</button>
                  )}
                </div>
              )}

              {activeGroupLabel && (
                <div className="notice" role="status">
                  Searching merged entry: <strong>{activeGroupLabel}</strong>{' '}
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      setActiveGroupLabel(null);
                      setQ((prev) => ({ ...prev, ...withoutGroup }));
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
                    {result.hits.length.toLocaleString()}
                    {result.capped ? '+' : ''} result{result.hits.length === 1 ? '' : 's'}
                    {result.failedChapters.length > 0 &&
                      ` · ${result.failedChapters.length} chapter(s) unavailable`}
                  </p>
                  <ChunkedList
                    items={result.hits}
                    scrollRef={resultScrollRef}
                    renderRow={(hit) => (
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
                    )}
                  />
                </div>
              )}
            </div>
          ) : families ? (
            <FamilyList language={searchLang} query={lexemeFilter} english={lexemeOrder === 'english'}
              strongsOnly={greek && strongsOnly} onOpenStrong={openStrongs} />
          ) : (
            <div className="lexeme-pane">
              <AlphaRail letters={letters} onJump={jumpToLetter} />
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
                                <button type="button" className="hit" aria-haspopup="dialog" onClick={() => void openRow(`“${row.gloss}”`, row.members)}>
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
                                <button type="button" className="hit" aria-haspopup="dialog" onClick={() => void openRow(row.lemma, row.members, row)}>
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
        {choices && <DidYouMean asked={(q.text || q.strong || '').trim()} options={choices} onClose={() => setChoices(null)}
          onPick={(option) => void searchOption(option, choices)} onAsTyped={() => void searchAsTyped()} />}
        {opened && <LexemeWindow {...opened} onClose={() => setOpened(null)} onOpenStrong={openStrongs} />}
      </section>
    </div>
  );
}
