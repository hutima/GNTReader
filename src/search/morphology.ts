import { foldAccents, foldGreekSearch, tidyGloss } from '@/domain/normalize';
import type { ReadingToken, ReadingVerse, Testament } from '@/domain/schema';
import { booksOf } from '@/io/books';
import { LXX_BOOKS, type OtEdition } from '@/io/lxxBooks';
import { greekLexicalKey } from '@/io/greekLexicalKey';
import { ntLexemeForLxxToken } from '@/io/lxxCrosswalk';
import { lxxGlossForToken } from '@/io/lxxGlosses';
import { loadChapter } from '@/io/sources';
import { hebrewSourceId } from '@/io/hebrewLexicon';
import { matchesStrong, normalizeStrong } from '@/io/strongs';

/**
 * Morphology/concordance search. Structured fields, no query DSL (reference
 * app convention). Scoped streaming: chapters load one at a time through the
 * normal loader caches, so a whole-book sweep never holds more than the
 * loader's own cache and can be cancelled between chapters.
 */

export interface SearchQuery {
  /** Matched (accent/point-insensitive, substring) per `field`. */
  text?: string;
  field?: 'any' | 'surface' | 'lemma' | 'gloss';
  /** Strong's number ("746", "G746", "0871a"). Exact, prefix-normalized. */
  strong?: string;
  /** Optional list of Strong's numbers (OR-matched, e.g. from a merged lexeme or English gloss). */
  strongs?: string[];
  /** Optional list of lemmas (OR-matched, exact accent-folded, e.g. from a merged lexeme or English gloss). */
  lemmas?: string[];
  /**
   * One dictionary word, by the source ids of its uses (`lxx:noun|ἀρχή`, `nt:G746:noun|ἀρχή`, `hbo:H7225`). Finds
   * exactly the uses that the dictionary counts; `text` then only shows the word. Not capped.
   */
  lexemes?: string[];
  /** The only books that hold `lexemes` (`lxx:1`, `gnt:4`, `hbo:1`), so that a testament search skips the rest. */
  lexemeBooks?: string[];
  /** Restrict matches to tokens carrying a Strong's number (or verified NT crosswalk). */
  strongsOnly?: boolean;
  pos?: string;
  case?: string;
  gender?: string;
  number?: string;
  person?: string;
  tense?: string;
  voice?: string;
  mood?: string;
}

export function isEmptyQuery(q: SearchQuery): boolean {
  return !(
    q.text?.trim() ||
    q.strong?.trim() ||
    (q.strongs && q.strongs.length > 0) ||
    (q.lemmas && q.lemmas.length > 0) ||
    (q.lexemes && q.lexemes.length > 0) ||
    q.strongsOnly ||
    q.pos ||
    q.case ||
    q.gender ||
    q.number ||
    q.person ||
    q.tense ||
    q.voice ||
    q.mood
  );
}

const LXX_FEATURE_MAP: Record<string, [keyof LxxParsedFeatures, string[]]> = {
  nom: ['case', ['nominative']],
  gen: ['case', ['genitive']],
  dat: ['case', ['dative']],
  acc: ['case', ['accusative']],
  voc: ['case', ['vocative']],
  masc: ['gender', ['masculine']],
  fem: ['gender', ['feminine']],
  neut: ['gender', ['neuter']],
  sg: ['number', ['singular']],
  pl: ['number', ['plural']],
  '1st': ['person', ['first']],
  '2nd': ['person', ['second']],
  '3rd': ['person', ['third']],
  pres: ['tense', ['present']],
  imperf: ['tense', ['imperfect']],
  impf: ['tense', ['imperfect']],
  fut: ['tense', ['future']],
  aor: ['tense', ['aorist']],
  perf: ['tense', ['perfect']],
  plup: ['tense', ['pluperfect']],
  act: ['voice', ['active']],
  mid: ['voice', ['middle']],
  pass: ['voice', ['passive']],
  'mid/pass': ['voice', ['middle', 'passive', 'middlepassive']],
  ind: ['mood', ['indicative']],
  subj: ['mood', ['subjunctive']],
  opt: ['mood', ['optative']],
  imperat: ['mood', ['imperative']],
  inf: ['mood', ['infinitive']],
  ptc: ['mood', ['participle']],
};

export interface LxxParsedFeatures {
  case: Set<string>;
  gender: Set<string>;
  number: Set<string>;
  person: Set<string>;
  tense: Set<string>;
  voice: Set<string>;
  mood: Set<string>;
}

/** Map Swete/OpenScriptorium/OpenLXX parsing text into structured feature sets, retaining alternatives. */
export function parseLxxMorphologyFeatures(parsing: string): LxxParsedFeatures {
  const features: LxxParsedFeatures = {
    case: new Set(),
    gender: new Set(),
    number: new Set(),
    person: new Set(),
    tense: new Set(),
    voice: new Set(),
    mood: new Set(),
  };
  for (const part of parsing.toLowerCase().split(/\s+/u)) {
    if (!part || part === 'or') continue;
    const direct = LXX_FEATURE_MAP[part];
    if (direct) {
      for (const value of direct[1]) features[direct[0]].add(value);
      continue;
    }
    if (part.includes('/')) {
      for (const alt of part.split('/')) {
        const mapped = LXX_FEATURE_MAP[alt];
        if (mapped) for (const value of mapped[1]) features[mapped[0]].add(value);
      }
    }
  }
  return features;
}

/** The id under which the dictionary counts a word; none for an uncertain parsing, which it leaves out. */
function dictionarySourceId(token: ReadingToken): string | undefined {
  if (token.language === 'hbo') return token.strong && hebrewSourceId(token.strong);
  if (!token.lemma || !token.pos) return undefined;
  const key = greekLexicalKey(token.lemma, token.pos);
  if (token.lxxAnnotation) return token.lxxAnnotation.confidence === 'low' ? undefined : `lxx:${key}`;
  return `nt:${token.strong ? `G${normalizeStrong(token.strong)}` : ''}:${key}`;
}

export function matchToken(token: ReadingToken, q: SearchQuery): boolean {
  if (q.lexemes?.length && !q.lexemes.includes(dictionarySourceId(token) ?? '')) return false;
  const text = q.lexemes?.length ? undefined : q.text?.trim();
  if (text) {
    const needle = foldGreekSearch(text);
    const field = q.field ?? 'any';
    const tokenGloss = token.gloss ?? lxxGlossForToken(token);
    const surface = () => foldGreekSearch(token.surface).includes(needle);
    const lemma = () => !!token.lemma && foldGreekSearch(token.lemma).includes(needle);
    const gloss = () => !!tokenGloss && foldAccents(tidyGloss(tokenGloss)).includes(needle);
    const ok =
      field === 'surface'
        ? surface()
        : field === 'lemma'
          ? lemma()
          : field === 'gloss'
            ? gloss()
            : surface() || lemma() || gloss();
    if (!ok) return false;
  }
  const tokenStrong = token.strong ?? ntLexemeForLxxToken(token)?.strong;
  if (q.strongsOnly && !tokenStrong) return false;
  if (q.strong?.trim()) {
    if (!tokenStrong) return false;
    if (!matchesStrong(token.language, tokenStrong, q.strong)) return false;
  }
  const hasMultiStrongs = (q.strongs?.length ?? 0) > 0;
  const hasMultiLemmas = (q.lemmas?.length ?? 0) > 0;
  if (hasMultiStrongs || hasMultiLemmas) {
    const normalizedTokenStrong = tokenStrong ? normalizeStrong(tokenStrong) : null;
    const matchesStrong =
      hasMultiStrongs &&
      normalizedTokenStrong !== null &&
      q.strongs!.some((s) => normalizeStrong(s) === normalizedTokenStrong);
    const foldedTokenLemma = token.lemma ? foldGreekSearch(token.lemma) : null;
    const matchesLemma =
      hasMultiLemmas &&
      foldedTokenLemma !== null &&
      q.lemmas!.some((l) => foldGreekSearch(l) === foldedTokenLemma);
    if (!matchesStrong && !matchesLemma) return false;
  }
  if (q.pos && token.pos !== q.pos) return false;
  const m = token.morphology;
  const lxxFeatures = !m && token.lxxAnnotation?.parsing
    ? parseLxxMorphologyFeatures(token.lxxAnnotation.parsing)
    : undefined;
  for (const k of ['case', 'gender', 'number', 'person', 'tense', 'voice', 'mood'] as const) {
    const expected = q[k];
    if (!expected) continue;
    if (m) {
      if (m[k] !== expected) return false;
    } else if (!lxxFeatures || !lxxFeatures[k].has(expected)) {
      return false;
    }
  }
  return true;
}

export interface SearchHit {
  token: ReadingToken;
  /** Display reference, e.g. "John 1:1". */
  ref: string;
  /** Short original-language context line around the hit. */
  context: string;
}

export const SEARCH_RESULT_CAP = 300;
const defaultCap = (query: SearchQuery) => query.lexemes?.length ? Infinity : SEARCH_RESULT_CAP;

const booksWith = <T extends { num: number }>(query: SearchQuery, corpus: 'lxx' | 'gnt' | 'hbo', books: T[]): T[] =>
  query.lexemeBooks ? books.filter((book) => query.lexemeBooks!.includes(`${corpus}:${book.num}`)) : books;

/** Running text of a verse trimmed to ~9 words centered on the hit. */
export function contextLine(verse: ReadingVerse, hit: ReadingToken): string {
  const i = verse.tokens.findIndex((t) => t.id === hit.id);
  const from = Math.max(0, i - 4);
  const to = Math.min(verse.tokens.length, i + 5);
  const slice = verse.tokens.slice(from, to);
  // Same separator rule as TokenSpan: punctuation attaches, then a space
  // unless the separator is absent (Hebrew prefix) or maqqef (joins). LXX
  // tokens are whole words with no separator data, so they always get a space.
  const text = slice
    .map(
      (t) =>
        t.surface +
        (t.after && t.after !== ' ' ? t.after : '') +
        (t.lxxAnnotation || (t.after && t.after !== '־') ? ' ' : ''),
    )
    .join('')
    .trim();
  return `${from > 0 ? '… ' : ''}${text}${to < verse.tokens.length ? ' …' : ''}`;
}

export interface SearchScope {
  testament: Testament;
  edition?: OtEdition;
  bookNum: number;
  startChapter: number;
  endChapter: number;
}

export interface SearchProgress {
  chaptersDone: number;
  chaptersTotal: number;
}

export interface SearchResult {
  hits: SearchHit[];
  capped: boolean;
  /** Chapters that could not be loaded (offline, missing upstream). */
  failedChapters: number[];
}

/**
 * Stream the scope chapter-by-chapter. Cancellable between chapters via
 * `signal`; per-chapter progress via `onProgress`. A chapter that fails to
 * load is recorded and skipped rather than sinking the whole search.
 */
export async function searchScope(
  scope: SearchScope,
  query: SearchQuery,
  opts: {
    signal?: AbortSignal;
    onProgress?: (p: SearchProgress) => void;
    cap?: number;
  } = {},
): Promise<SearchResult> {
  const cap = opts.cap ?? defaultCap(query);
  const hits: SearchHit[] = [];
  const failedChapters: number[] = [];
  const total = scope.endChapter - scope.startChapter + 1;
  let done = 0;
  let capped = false;

  if (isEmptyQuery(query)) return { hits, capped, failedChapters };

  outer: for (let c = scope.startChapter; c <= scope.endChapter; c++) {
    if (opts.signal?.aborted) break;
    try {
      const chapter = await loadChapter(scope.testament, scope.bookNum, c, scope.edition);
      for (const verse of chapter.verses) {
        for (const token of verse.tokens) {
          if (!matchToken(token, query)) continue;
          if (hits.length >= cap) {
            capped = true;
            break outer;
          }
          hits.push({ token, ref: verse.ref, context: contextLine(verse, token) });
        }
      }
    } catch {
      failedChapters.push(c);
    }
    done++;
    opts.onProgress?.({ chaptersDone: done, chaptersTotal: total });
  }
  return { hits, capped, failedChapters };
}

export interface TestamentProgress {
  chaptersDone: number;
  chaptersTotal: number;
  currentBook: string;
}

/**
 * Stream every chapter of every book in a testament, in canonical order.
 * Same cancellable, failure-tolerant streaming shape as `searchScope`, just
 * widened to a whole testament; progress also reports which book is in
 * flight since a testament sweep can take a while.
 */
export async function searchTestament(
  testament: Testament,
  query: SearchQuery,
  opts?: {
    edition?: OtEdition;
    signal?: AbortSignal;
    onProgress?: (p: TestamentProgress) => void;
    cap?: number;
  },
): Promise<SearchResult> {
  const hits: SearchHit[] = [];
  const failedChapters: number[] = [];
  let capped = false;

  if (isEmptyQuery(query)) return { hits, capped, failedChapters };

  const cap = opts?.cap ?? defaultCap(query);
  const edition = opts?.edition;
  const books = testament === 'ot' && edition === 'lxx' ? booksWith(query, 'lxx', LXX_BOOKS)
    : booksWith(query, testament === 'gnt' ? 'gnt' : 'hbo', booksOf(testament));
  const chaptersTotal = books.reduce((sum, b) => sum + b.chapters, 0);
  let done = 0;

  outer: for (const book of books) {
    for (let c = 1; c <= book.chapters; c++) {
      if (opts?.signal?.aborted) break outer;
      try {
        const chapter = await loadChapter(testament, book.num, c, edition);
        for (const verse of chapter.verses) {
          for (const token of verse.tokens) {
            if (!matchToken(token, query)) continue;
            if (hits.length >= cap) {
              capped = true;
              break outer;
            }
            hits.push({ token, ref: verse.ref, context: contextLine(verse, token) });
          }
        }
      } catch {
        failedChapters.push(c);
      }
      done++;
      opts?.onProgress?.({ chaptersDone: done, chaptersTotal, currentBook: book.name });
    }
  }
  return { hits, capped, failedChapters };
}

/**
 * Stream every chapter across both the Greek NT (SBLGNT) and the accessible
 * Greek OT (Swete LXX), respecting cap, cancellation, and progress reporting.
 */
export async function searchAllGreek(
  query: SearchQuery,
  opts?: {
    signal?: AbortSignal;
    onProgress?: (p: TestamentProgress) => void;
    cap?: number;
  },
): Promise<SearchResult> {
  const hits: SearchHit[] = [];
  const failedChapters: number[] = [];
  let capped = false;

  if (isEmptyQuery(query)) return { hits, capped, failedChapters };

  const cap = opts?.cap ?? defaultCap(query);
  const gntBooks = booksWith(query, 'gnt', booksOf('gnt'));
  const lxxBooks = booksWith(query, 'lxx', LXX_BOOKS);
  const chaptersTotal =
    gntBooks.reduce((sum, b) => sum + b.chapters, 0) +
    lxxBooks.reduce((sum, b) => sum + b.chapters, 0);
  let done = 0;

  const corpora: Array<{ testament: Testament; edition?: OtEdition; books: typeof gntBooks }> = [
    { testament: 'gnt', books: gntBooks },
    { testament: 'ot', edition: 'lxx', books: lxxBooks },
  ];

  outer: for (const corpus of corpora) {
    for (const book of corpus.books) {
      for (let c = 1; c <= book.chapters; c++) {
        if (opts?.signal?.aborted) break outer;
        try {
          const chapter = await loadChapter(corpus.testament, book.num, c, corpus.edition);
          for (const verse of chapter.verses) {
            for (const token of verse.tokens) {
              if (!matchToken(token, query)) continue;
              if (hits.length >= cap) {
                capped = true;
                break outer;
              }
              hits.push({ token, ref: verse.ref, context: contextLine(verse, token) });
            }
          }
        } catch {
          failedChapters.push(c);
        }
        done++;
        opts?.onProgress?.({ chaptersDone: done, chaptersTotal, currentBook: book.name });
      }
    }
  }
  return { hits, capped, failedChapters };
}
