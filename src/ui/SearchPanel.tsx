import { useEffect, useMemo, useRef, useState } from 'react';
import { foldAccents, foldGreekSearch } from '@/domain/normalize';
import { bookInfo } from '@/io/books';
import { loadGreekLexicon, type GreekLexiconEntry } from '@/io/greekLexicon';
import { LXX_BOOKS, LXX_SOURCE } from '@/io/lxxBooks';
import { loadStrongs, type StrongsEntry } from '@/io/strongs';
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
 * Greek) all OT (LXX) + NT, plus an alphabetical Lexeme browser/search mode
 * (by original-language root or English gloss).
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
type LexemeOrder = 'original' | 'english';
type ScopeMode = 'book' | 'testament' | 'all-greek';

interface LexemeRow {
  id: string;
  strong?: string;
  lemma: string;
  gloss: string;
  foldedLemma: string;
  foldedGloss: string;
}

const LEXEME_PAGE_SIZE = 60;

function shortGloss(raw: string | undefined): string {
  if (!raw) return '';
  return raw.split(/[;]/u, 1)[0]?.trim() ?? raw.trim();
}

function greekLexemeRows(entries: GreekLexiconEntry[]): LexemeRow[] {
  return entries.map((entry) => {
    const firstStrong = entry.nt?.[3]?.[0]?.split(':')[1];
    const rawGloss = entry.nt?.[2]?.[0] ?? entry.lxx[0]?.[3]?.[0] ?? '';
    const gloss = shortGloss(rawGloss);
    return {
      id: entry.id,
      strong: firstStrong,
      lemma: entry.lemma,
      gloss,
      foldedLemma: foldGreekSearch(entry.lemma),
      foldedGloss: gloss.toLowerCase(),
    };
  });
}

function hebrewLexemeRows(entries: StrongsEntry[]): LexemeRow[] {
  return entries.map((e) => {
    const gloss = shortGloss(e.gloss);
    return {
      id: `H${e.strong}`,
      strong: `H${e.strong}`,
      lemma: e.lemma,
      gloss,
      foldedLemma: foldAccents(e.lemma),
      foldedGloss: gloss.toLowerCase(),
    };
  });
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
  const greek = testament === 'gnt' || lxx;
  const bookNum = useAppStore((s) => s.bookNum);
  const prefill = useAppStore((s) => s.searchPrefill);
  const consumeSearchPrefill = useAppStore((s) => s.consumeSearchPrefill);
  const openPanel = useAppStore((s) => s.openPanel);
  const navigate = useAppStore((s) => s.navigate);
  const selectToken = useAppStore((s) => s.selectToken);
  const { grabberProps, sheetStyle } = useSheetDrag(() => openPanel('none'));

  const [mode, setMode] = useState<SearchMode>('word');
  const [lexemeOrder, setLexemeOrder] = useState<LexemeOrder>('original');
  const [lexemeFilter, setLexemeFilter] = useState('');
  const [lexemeLimit, setLexemeLimit] = useState(LEXEME_PAGE_SIZE);
  const [lexemeRows, setLexemeRows] = useState<LexemeRow[] | null>(null);
  const [lexemeError, setLexemeError] = useState(false);

  const [q, setQ] = useState<SearchQuery>({ field: 'any' });
  const [scope, setScope] = useState<ScopeMode>('book');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [progress, setProgress] = useState<SearchProgress | null>(null);
  const [running, setRunning] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const book = lxx ? LXX_BOOKS.find((b) => b.num === bookNum) : bookInfo(testament, bookNum);

  useEffect(() => {
    if (!greek && scope === 'all-greek') setScope('testament');
  }, [greek, scope]);

  useEffect(() => {
    if (prefill) {
      setMode('word');
      setQ({ field: 'any', ...prefill });
      setScope('book');
      consumeSearchPrefill();
    }
  }, [prefill, consumeSearchPrefill]);

  useEffect(() => {
    if (mode !== 'lexeme') return;
    let cancelled = false;
    setLexemeError(false);
    setLexemeRows(null);
    const loader = greek
      ? loadGreekLexicon().then(greekLexemeRows)
      : loadStrongs('hbo').then(hebrewLexemeRows);
    loader
      .then((rows) => {
        if (!cancelled) setLexemeRows(rows);
      })
      .catch(() => {
        if (!cancelled) setLexemeError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, greek]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const filteredLexemes = useMemo(() => {
    if (!lexemeRows) return [];
    const raw = lexemeFilter.trim();
    const folded = greek ? foldGreekSearch(raw) : foldAccents(raw);
    const lower = raw.toLowerCase();
    const items = lexemeRows.filter((row) => {
      if (lexemeOrder === 'english' && !row.gloss) return false;
      if (!raw) return true;
      if (lexemeOrder === 'english') return row.foldedGloss.includes(lower);
      return (
        row.foldedLemma.includes(folded) ||
        row.foldedGloss.includes(lower) ||
        (row.strong?.toLowerCase().includes(lower) ?? false)
      );
    });
    const locale = greek ? 'el' : 'he';
    return [...items].sort((a, b) =>
      lexemeOrder === 'english'
        ? a.gloss.localeCompare(b.gloss, 'en') || a.lemma.localeCompare(b.lemma, locale)
        : a.lemma.localeCompare(b.lemma, locale) || a.id.localeCompare(b.id),
    );
  }, [lexemeRows, lexemeFilter, lexemeOrder, greek]);

  const patch = (p: Partial<SearchQuery>) => setQ((prev) => ({ ...prev, ...p }));

  async function runQuery(targetQuery: SearchQuery, targetScope: ScopeMode) {
    if (!book || running) return;
    abortRef.current = new AbortController();
    setRunning(true);
    setResult(null);
    setProgress(null);
    try {
      const r =
        targetScope === 'all-greek' && greek
          ? await searchAllGreek(targetQuery, {
              signal: abortRef.current.signal,
              onProgress: (p) => setProgress({ chaptersDone: p.chaptersDone, chaptersTotal: p.chaptersTotal }),
            })
          : targetScope === 'testament'
            ? await searchTestament(testament, targetQuery, {
                edition: lxx ? 'lxx' : 'hebrew',
                signal: abortRef.current.signal,
                onProgress: (p) => setProgress({ chaptersDone: p.chaptersDone, chaptersTotal: p.chaptersTotal }),
              })
            : await searchScope(
                {
                  testament,
                  edition: lxx ? 'lxx' : 'hebrew',
                  bookNum,
                  startChapter: 1,
                  endChapter: book.chapters,
                },
                targetQuery,
                { signal: abortRef.current.signal, onProgress: setProgress },
              );
      setResult(r);
    } finally {
      setRunning(false);
    }
  }

  function selectLexeme(row: LexemeRow) {
    const nextQuery: SearchQuery = row.strong
      ? { field: 'lemma', strong: row.strong }
      : { field: 'lemma', text: row.lemma };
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
    <div className="segmented" role="tablist" aria-label="Scope">
      <button
        type="button"
        role="tab"
        aria-selected={scope === 'book'}
        className={scope === 'book' ? 'on' : ''}
        onClick={() => setScope('book')}
      >
        All of {book?.name}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={scope === 'testament'}
        className={scope === 'testament' ? 'on' : ''}
        onClick={() => setScope('testament')}
      >
        All {testament === 'gnt' ? 'NT' : 'OT'}
      </button>
      {greek && (
        <button
          type="button"
          role="tab"
          aria-selected={scope === 'all-greek'}
          className={scope === 'all-greek' ? 'on' : ''}
          onClick={() => setScope('all-greek')}
        >
          All OT/NT
        </button>
      )}
    </div>
  );

  return (
    <div className="sheet-backdrop" onClick={() => openPanel('none')}>
      <section
        className="panel-sheet"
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

        <div className="field-row" style={{ marginBottom: '0.6rem' }}>
          <div className="segmented" role="tablist" aria-label="Search mode">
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
        </div>

        {mode === 'word' ? (
          <>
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
          </>
        ) : (
          <div className="search-form">
            <div className="field-row">
              <div className="segmented compact" role="tablist" aria-label="Lexeme order">
                <button
                  type="button"
                  role="tab"
                  aria-selected={lexemeOrder === 'original'}
                  className={lexemeOrder === 'original' ? 'on' : ''}
                  onClick={() => {
                    setLexemeOrder('original');
                    setLexemeLimit(LEXEME_PAGE_SIZE);
                  }}
                >
                  {greek ? 'Greek A–Ω' : 'Hebrew א–ת'}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={lexemeOrder === 'english'}
                  className={lexemeOrder === 'english' ? 'on' : ''}
                  onClick={() => {
                    setLexemeOrder('english');
                    setLexemeLimit(LEXEME_PAGE_SIZE);
                  }}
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
                  onChange={(e) => {
                    setLexemeFilter(e.target.value);
                    setLexemeLimit(LEXEME_PAGE_SIZE);
                  }}
                />
              </label>
            </div>

            <div className="field-row">{scopeSelector}</div>

            {lexemeError && (
              <p className="notice" role="alert">
                Lexeme list is unavailable offline.
              </p>
            )}
            {!lexemeRows && !lexemeError && <p className="notice">Loading lexemes…</p>}
            {lexemeRows && (
              <div className="results">
                <p className="results-count" role="status">
                  {filteredLexemes.length.toLocaleString()} lexeme
                  {filteredLexemes.length === 1 ? '' : 's'}
                </p>
                <ul className="hit-list">
                  {filteredLexemes.slice(0, lexemeLimit).map((row) => (
                    <li key={row.id}>
                      <button type="button" className="hit" onClick={() => selectLexeme(row)}>
                        {lexemeOrder === 'english' ? (
                          <span>{row.gloss}</span>
                        ) : (
                          <span>
                            {row.strong ? `${row.strong} - ` : ''}
                            <span className={greek ? 'grc' : 'hbo'}>{row.lemma}</span>
                            {row.gloss ? ` - ${row.gloss}` : ''}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
                {filteredLexemes.length > lexemeLimit && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => setLexemeLimit((n) => n + LEXEME_PAGE_SIZE)}
                  >
                    Show more lexemes
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
