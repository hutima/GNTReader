import { foldAccents } from '@/domain/normalize';
import type { PartOfSpeech, ReadingLanguage, ReadingToken } from '@/domain/schema';
import aramaicGlosses from './aramaicGlosses.json';
import aramaicStrongs from './aramaicStrongs.json';
import numbersWithoutEntry from './hebrewNumbersWithoutEntry.json';

/**
 * Strong's lexicon — whole Greek (~5.5k) and Hebrew (~8.7k) dictionaries as
 * compact JSON `{ "746": {l,t,g,k} }` (public/lexicon/, provenance in
 * docs/data-sources-and-licenses.md). Installed with the app by the SW
 * precache, and cached here per session.
 */

export interface StrongsEntry {
  /** Strong's number, no G/H prefix; may carry a letter suffix ("0871a"). */
  strong: string;
  language: ReadingLanguage;
  lemma: string;
  translit?: string;
  /** Short display gloss (first sense of the Strong's definition). */
  gloss?: string;
  /** KJV renderings — searched, not shown. */
  kjv?: string;
}

interface RawEntry {
  l: string;
  t?: string;
  g?: string;
  k?: string;
}

const cache = new Map<ReadingLanguage, Promise<StrongsEntry[]>>();
const byNumber = new Map<ReadingLanguage, Map<string, StrongsEntry>>();

function lexiconBase(): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return `${base.replace(/\/$/, '')}/lexicon/`;
}

/** Load (and session-cache) the whole Greek or Hebrew Strong's lexicon. */
export function loadStrongs(language: ReadingLanguage): Promise<StrongsEntry[]> {
  const hit = cache.get(language);
  if (hit) return hit;
  const load = fetchStrongs(language);
  cache.set(language, load);
  // A failed load (offline) must be retried next time.
  load.catch(() => cache.delete(language));
  return load;
}

async function fetchStrongs(language: ReadingLanguage): Promise<StrongsEntry[]> {
  const file = language === 'hbo' ? 'strongs-hebrew.json' : 'strongs-greek.json';
  const res = await fetch(`${lexiconBase()}${file}`);
  if (!res.ok) {
    throw new Error(
      `Could not load the ${language === 'hbo' ? 'Hebrew' : 'Greek'} Strong's lexicon.`,
    );
  }
  const raw = (await res.json()) as Record<string, RawEntry>;
  const entries: StrongsEntry[] = Object.entries(raw).map(([strong, v]) => ({
    strong,
    language,
    lemma: v.l,
    translit: v.t,
    gloss: (language === 'hbo' ? editorialGloss(strong) : undefined) ?? v.g,
    kjv: v.k,
  }));
  byNumber.set(language, new Map(entries.map((e) => [normalizeStrong(e.strong), e])));
  return entries;
}

/** "G746" / "746" / "0871a" → canonical key: strip prefix + leading zeros,
 *  keep any letter suffix ("871a"). */
export function normalizeStrong(strong: string): string {
  const m = strong.trim().replace(/^[GHgh]/, '').match(/^0*(\d+)([a-z]?)$/i);
  return m ? `${m[1]}${m[2]!.toLowerCase()}` : strong.trim();
}

/** A Hebrew number without MACULA's letter suffix ("0871a" → "871"); empty when there is none. */
export function bareHebrewStrong(strong: string): string {
  return /^[Hh]?0*([1-9]\d*)[a-z]?$/i.exec(strong.trim())?.[1] ?? '';
}

const ARAMAIC: ReadonlySet<string> = new Set(aramaicStrongs.map(String));

/**
 * MACULA numbers the article, the prefixes and the endings itself: a number with a letter (`0001b`, the
 * Aramaic article) that has nothing to do with the entry of the same number (H1 "father"). All other words
 * with a letter belong to that entry (`1254a`). The part of speech tells them apart, but for these words.
 */
const PART_POS: ReadonlySet<PartOfSpeech> = new Set<PartOfSpeech>(['article', 'conjunction', 'preposition', 'pronoun', 'particle', 'unknown']);
const WHOLE_WORDS = /^(?:859[abc]|870a|1931[ab]|3861a|4478a)$/;

export function isGrammaticalPart({ strong = '', pos }: Pick<ReadingToken, 'strong' | 'pos'>): boolean {
  const number = normalizeStrong(strong);
  return /^\d+[a-z]$/.test(number) && PART_POS.has(pos ?? 'unknown') && !WHOLE_WORDS.test(number);
}

const WITHOUT_ENTRY: ReadonlySet<string> = new Set(numbersWithoutEntry);
/** The Aramaic "she, it" has the number of the Hebrew pronoun; its entry is H1932. */
const ENTRY_OF: Readonly<Partial<Record<string, string>>> = { '1931b': '1932' };

/** The dictionary entry of a Hebrew number ("1254a" → "1254"); empty for one that only MACULA has ("0001b"). */
export function hebrewEntryNumber(strong: string, withoutEntry = WITHOUT_ENTRY): string {
  const number = normalizeStrong(strong.trim());
  return withoutEntry.has(number) ? '' : ENTRY_OF[number] ?? bareHebrewStrong(number);
}

/** The dictionary entry of a word of the Hebrew text. Some numbers stand for a word and for its ending (`4445a`). */
export function hebrewEntryOf(word: Pick<ReadingToken, 'strong' | 'pos'>, withoutEntry?: ReadonlySet<string>): string {
  return word.strong && !isGrammaticalPart(word) ? hebrewEntryNumber(word.strong, withoutEntry) : '';
}

/** Whether the entry of a Hebrew-list number is Aramaic ("Chaldee"), whatever text it is used in. */
export function isAramaicStrong(strong: string): boolean {
  return !/^[Gg]/.test(strong.trim()) && ARAMAIC.has(hebrewEntryNumber(strong));
}

/** A number as the reader sees it: "H0002" → "H2(A)", as its entry is Aramaic. For display only, never a key. */
export function strongLabel(strong: string): string {
  const prefix = /^[GHgh]/.exec(strong.trim())?.[0].toUpperCase() ?? '';
  return `${prefix}${normalizeStrong(strong)}${prefix === 'H' && isAramaicStrong(strong) ? '(A)' : ''}`;
}

/** The Aramaic entry that "H2(A)", "2(a)" or "H2A" asks for; undefined for any other text. */
export function askedAramaicStrong(text: string): string | undefined {
  const number = /^h?0*([1-9]\d*)(?:a|\s*\(a\))$/i.exec(text.trim())?.[1];
  return number && ARAMAIC.has(number) ? number : undefined;
}

/**
 * The Hebrew entry that a number with a letter asks for ("H1254a", "H2(A)"): empty when it has none ("H1b"),
 * undefined for a plain number or any other text.
 */
export function askedLetteredStrong(text: string): string | undefined {
  return askedAramaicStrong(text) ?? (/^h?0*[1-9]\d*[a-z]$/i.test(text.trim()) ? hebrewEntryNumber(text) : undefined);
}

/** Whether a word of the text has the number that was typed; a plain number finds all words of its entry. */
export function matchesStrong(word: Pick<ReadingToken, 'language' | 'strong' | 'pos'>, asked: string): boolean {
  if (!word.strong) return false;
  const number = normalizeStrong(asked);
  if (normalizeStrong(word.strong) === number) return true;
  if (word.language !== 'hbo') return false;
  const entry = hebrewEntryOf(word);
  return entry !== '' && entry === (/^\d+$/.test(number) ? number : askedAramaicStrong(asked));
}

const EDITORIAL: Readonly<Partial<Record<string, string>>> = aramaicGlosses;

/** GNT Reader's own meaning for an Aramaic entry where Strong's has none, or one that misleads. */
export function editorialGloss(strong: string): string | undefined {
  return EDITORIAL[bareHebrewStrong(strong)];
}

/** Look up one entry by token Strong's number (lexicon must be loaded). */
export function strongsEntry(
  language: ReadingLanguage,
  strong: string,
): StrongsEntry | undefined {
  const index = byNumber.get(language);
  return index?.get(language === 'hbo' ? hebrewEntryNumber(strong) : normalizeStrong(strong));
}

export const STRONGS_RESULT_CAP = 40;

/**
 * Search by Strong's number, lemma, transliteration, or gloss / KJV term.
 * Pure, synchronous, ranked (reference ranking, ADR-0001): number or exact
 * lemma/translit > prefix > gloss word > KJV rendering > lemma substring.
 * Deterministic tie-break by number. Accent/point-insensitive.
 */
export function searchStrongs(
  entries: StrongsEntry[],
  query: string,
  cap = STRONGS_RESULT_CAP,
): StrongsEntry[] {
  const q = query.trim();
  if (!q) return [];
  const lettered = entries[0]?.language === 'hbo' ? askedLetteredStrong(q) : undefined;
  if (lettered !== undefined) return entries.filter((e) => normalizeStrong(e.strong) === lettered);
  const digits = q.replace(/^[gh]/i, '').replace(/^0+/, '');
  const numeric = /^\d+[a-z]?$/i.test(digits);
  const needle = foldAccents(q);
  const scored: { e: StrongsEntry; s: number }[] = [];

  for (const e of entries) {
    let s = 0;
    if (numeric) {
      const n = normalizeStrong(e.strong);
      if (n === digits.toLowerCase()) s = 100;
      else if (n.startsWith(digits.toLowerCase())) s = 60;
    } else {
      const lemma = foldAccents(e.lemma);
      const tr = e.translit ? foldAccents(e.translit) : '';
      const g = e.gloss ? foldAccents(e.gloss) : '';
      const k = e.kjv ? foldAccents(e.kjv) : '';
      if (lemma === needle || tr === needle) s = 100;
      else if (lemma.startsWith(needle) || tr.startsWith(needle)) s = 70;
      else if (g.includes(needle)) s = 50;
      else if (k.includes(needle)) s = 40;
      else if (lemma.includes(needle)) s = 20;
    }
    if (s > 0) scored.push({ e, s });
  }

  scored.sort(
    (a, b) =>
      b.s - a.s ||
      a.e.strong.length - b.e.strong.length ||
      Number(a.e.strong.replace(/\D/g, '')) - Number(b.e.strong.replace(/\D/g, '')) ||
      a.e.strong.localeCompare(b.e.strong),
  );
  return scored.slice(0, cap).map((x) => x.e);
}

/** Test hook. */
export function clearStrongsCache(): void {
  cache.clear();
  byNumber.clear();
}
