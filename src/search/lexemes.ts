import { foldAccents, foldGreekSearch } from '@/domain/normalize';
import type { GreekLexiconEntry } from '@/io/greekLexicon';
import { normalizeStrong, type StrongsEntry } from '@/io/strongs';
import type { SearchQuery } from './morphology';

/**
 * Dictionary-grade gloss cleanup and lexeme merging for the Search panel's
 * alphabetical Greek / Hebrew / English lexeme browser.
 */

/** Strong's boilerplate prefixes left behind when definitions were truncated. */
const META_ONLY_GLOSSES = new Set([
  'properly',
  'by implication',
  'figuratively',
  'literally',
  'causatively',
  'intensively',
  'reflexively',
  'abstractly',
  'concretely',
  'collectively',
  'generally',
  'specifically',
  'especially',
  'also',
  'i.e',
  'i.e.',
  'a',
  'an',
]);

function stripEdgePunctuation(s: string): string {
  return s
    .replace(/^[\s"'`‘’“”\-–—.,;:/]+/u, '')
    .replace(/[\s"'`‘’“”.,;:/\-–—]+$/u, '')
    .trim();
}

/**
 * Strip leading indefinite/definite articles and infinitive "to " when
 * followed by another word, so English dictionary entries sort and merge
 * under their headword ("wall" instead of "a wall", "create" instead of
 * "to create") while preserving standalone function words ("the", "to").
 */
export function normalizeEnglishHeadword(s: string): string {
  let out = stripEdgePunctuation(s);
  out = out.replace(/^(?:to\s+(?=\S)|of\s+(?=(?:a|an|the)\s+\S))/iu, '');
  out = out.replace(/^(?:(?:a|an|the)\s+)+(?=\S)/iu, '');
  out = stripEdgePunctuation(out);
  return out;
}

/** NT glosses translate one inflected form ("having arrived", "he burned"), not the dictionary word. */
const INFLECTED_VERB_GLOSS = /^(?:having|being|been|was|were|is|are|am|has|have|had|i|you|he|she|it|we|they|let|may|will)\s+\S/iu;

/** Headword for an NT gloss: "of Aaron" and "to Aaron" are both filed under "Aaron". */
function normalizeNtHeadword(cleaned: string): string {
  return normalizeEnglishHeadword(stripEdgePunctuation(cleaned).replace(/^of\s+(?=\S)/iu, ''));
}

/**
 * Clean a raw lexicon or interlinear gloss into a single dictionary-style
 * English headword. Strips bracketed verse-context insertions (`[the]`),
 * parenthetical notes, stray quotes/hyphens, dangling truncated conjunctions
 * (`"wide or"`), and Strong's meta-only boilerplate (`"properly"`, `"a"`).
 */
export function cleanDictionaryGloss(raw: string | undefined): string {
  if (!raw) return '';
  let s = raw.split(/;/u, 1)[0]?.trim() ?? '';
  if (!s) return '';

  // Remove bracketed verse-context words like "[the]", "[and]", "[are]".
  // If everything was inside brackets, unwrap instead of discarding.
  const withoutBrackets = s.replace(/\[[^\]]*\]/gu, ' ').replace(/\s+/gu, ' ').trim();
  s = withoutBrackets || s.replace(/[[\]]/gu, '').trim();

  // Remove parenthetical editorial notes when text remains outside; unwrap otherwise.
  const withoutParens = s.replace(/\([^)]*\)/gu, ' ').replace(/\s+/gu, ' ').trim();
  s = withoutParens || s.replace(/[()]/gu, '').trim();

  s = stripEdgePunctuation(s);
  // Strip dangling trailing conjunctions/prepositions from truncated Strong's defs.
  s = s.replace(/\s+(?:or|and|of|in|to|as|by|for|with|from|the|a|an)$/iu, '').trim();
  s = stripEdgePunctuation(s);

  if (!s || !/[a-z]/iu.test(s)) return '';
  if (META_ONLY_GLOSSES.has(s.toLowerCase())) return '';
  // Etymology notes ("akin to G138", "and G3695") are not glosses.
  if (/\b[GH]\d+/u.test(s) || /\btenses of which\b|^used only in\b/iu.test(s)) return '';
  return s;
}

function firstCleanKjv(kjv: string | undefined): string {
  if (!kjv) return '';
  for (const part of kjv.split(',')) {
    const trimmed = part.trim();
    if (!trimmed || trimmed.startsWith('-') || trimmed.endsWith('-')) continue;
    const cleaned = cleanDictionaryGloss(trimmed);
    if (cleaned) return cleaned;
  }
  return '';
}

/** Pick the cleanest dictionary gloss for a Strong's entry, using KJV fallback when `gloss` is empty or boilerplate. */
export function pickStrongsDictionaryGloss(entry: Pick<StrongsEntry, 'gloss' | 'kjv'> | undefined): string {
  if (!entry) return '';
  const cleaned = cleanDictionaryGloss(entry.gloss);
  const kjv = firstCleanKjv(entry.kjv);
  // Strong's Hebrew often truncates "to be (long)" / "to be (luminous)" to bare "to be".
  if (cleaned && !(cleaned.toLowerCase() === 'to be' && kjv)) {
    return normalizeEnglishHeadword(cleaned);
  }
  return kjv ? normalizeEnglishHeadword(kjv) : normalizeEnglishHeadword(cleaned);
}

/** Pick the cleanest dictionary gloss for a combined Greek lexicon entry. */
export function pickGreekDictionaryGloss(
  entry: GreekLexiconEntry,
  strongsByNum?: ReadonlyMap<string, StrongsEntry>,
): string {
  const ntGlosses = entry.nt?.[2] ?? [];
  // 1. Prefer a clean non-bracketed NT gloss (avoids contextual "[the] north"),
  //    unless it only translates an inflected verb form: then the dictionary
  //    glosses below are better than any other rendering of the verb.
  for (const raw of ntGlosses) {
    if (!raw || /[[\]]/u.test(raw)) continue;
    const cleaned = cleanDictionaryGloss(raw);
    if (!cleaned) continue;
    if (INFLECTED_VERB_GLOSS.test(cleaned)) break;
    return normalizeNtHeadword(cleaned);
  }

  // 2. Try LXX dictionary glosses.
  for (const lxx of entry.lxx) {
    for (const raw of lxx[3]) {
      const cleaned = cleanDictionaryGloss(raw);
      if (cleaned) return normalizeEnglishHeadword(cleaned);
    }
  }

  // 3. Fall back to Strong's Greek dictionary gloss.
  const firstStrong = entry.nt?.[3]?.[0]?.split(':')[1];
  if (firstStrong && strongsByNum) {
    const sg = strongsByNum.get(normalizeStrong(firstStrong));
    const sgGloss = pickStrongsDictionaryGloss(sg);
    if (sgGloss) return sgGloss;
  }

  // 4. Clean whatever NT gloss was present (e.g. "[the] north" -> "north").
  for (const raw of ntGlosses) {
    const cleaned = cleanDictionaryGloss(raw);
    if (cleaned) return normalizeNtHeadword(cleaned);
  }

  return '';
}

export interface RawLexemeItem {
  id: string;
  strong?: string;
  lemma: string;
  gloss: string;
}

export interface MergedOriginalLexeme {
  id: string;
  strongs: string[];
  lemma: string;
  gloss: string;
  foldedLemma: string;
  foldedGloss: string;
  letter: string;
  /** True when at least one merged source had no Strong's number (e.g. LXX-only). */
  hasUnnumbered: boolean;
}

export interface MergedEnglishGloss {
  id: string;
  gloss: string;
  foldedGloss: string;
  letter: string;
  lemmas: string[];
  strongs: string[];
  /** Lemmas from entries that have no Strong's number (for LXX-only matching). */
  unnumberedLemmas: string[];
}

export function initialGreekLetter(lemma: string): string {
  const folded = foldGreekSearch(lemma).trim();
  const first = folded[0];
  return first && /[α-ω]/u.test(first) ? first.toUpperCase() : '#';
}

export function initialHebrewLetter(lemma: string): string {
  const folded = foldAccents(lemma).trim();
  const first = folded[0];
  return first && /[\u05d0-\u05ea]/u.test(first) ? first : '#';
}

function initialEnglishLetter(gloss: string): string {
  const folded = gloss.trim().normalize('NFD').replace(/\p{M}/gu, '');
  const first = folded[0];
  return first && /[a-z]/iu.test(first) ? first.toUpperCase() : '#';
}

function strongSortOrder(a: string, b: string): number {
  const na = Number(a.replace(/\D/g, '')) || 0;
  const nb = Number(b.replace(/\D/g, '')) || 0;
  return na - nb || a.localeCompare(b);
}

/** Prefer lowercase display form over sentence-case when merging ("holy" over "Holy"), keeping proper nouns capitalized. */
function preferDisplayCase(current: string, candidate: string): string {
  const curFirst = current[0];
  const candFirst = candidate[0];
  if (curFirst && candFirst && candFirst === candFirst.toLowerCase() && curFirst !== curFirst.toLowerCase()) {
    return candidate;
  }
  return current;
}

export function buildRawGreekLexemes(
  entries: GreekLexiconEntry[],
  strongsEntries?: StrongsEntry[],
): RawLexemeItem[] {
  const strongsByNum = strongsEntries
    ? new Map(strongsEntries.map((e) => [normalizeStrong(e.strong), e]))
    : undefined;
  return entries.map((entry) => {
    const firstStrong = entry.nt?.[3]?.[0]?.split(':')[1];
    const gloss = pickGreekDictionaryGloss(entry, strongsByNum);
    return {
      id: entry.id,
      strong: firstStrong,
      lemma: entry.lemma,
      gloss,
    };
  });
}

export function buildRawHebrewLexemes(entries: StrongsEntry[]): RawLexemeItem[] {
  return entries.map((e) => ({
    id: `H${e.strong}`,
    strong: `H${e.strong}`,
    lemma: e.lemma,
    gloss: pickStrongsDictionaryGloss(e),
  }));
}

const MAX_DISPLAY_GLOSSES = 3;

interface OriginalGroup {
  lemma: string;
  strongs: Set<string>;
  glosses: string[];
  glossKeys: Set<string>;
  hasUnnumbered: boolean;
}

/** Spelling with iota subscript and diaeresis removed; accents, breathings and case still count. */
function looseSpelling(lemma: string): string {
  return lemma.normalize('NFD').replace(/[\u0345\u0308]/gu, '').normalize('NFC');
}

/** Breathing marks plus initial case: two spellings that differ here can be different words. */
function breathingAndCase(lemma: string): string {
  const d = lemma.normalize('NFD');
  return `${d.replace(/[^\u0313\u0314]/gu, '')}${d[0] === d[0]?.toLowerCase() ? 'l' : 'U'}`;
}

function glossesOverlap(a: string[], b: string[]): boolean {
  const words = (list: string[]) =>
    list.flatMap((g) => g.toLowerCase().split(/[^a-z]+/u)).filter((w) => w.length >= 4);
  const right = words(b);
  return words(a).some((x) => right.some((y) => x === y || x === `${y}s` || y === `${x}s`));
}

/** True when `variant` is the same word as `primary`, given that they match without accents. */
function isSpellingVariant(primary: OriginalGroup, variant: OriginalGroup): boolean {
  if (looseSpelling(primary.lemma) === looseSpelling(variant.lemma)) return true;
  if (glossesOverlap(primary.glosses, variant.glosses)) return true;
  if (variant.glosses.length > 0) return false;
  // Nothing to compare: accept a form without a breathing, or one differing in accent only.
  const [p, v] = [breathingAndCase(primary.lemma), breathingAndCase(variant.lemma)];
  return p === v || (v.length === 1 && p.slice(-1) === v);
}

/**
 * Fold unnumbered spelling variants (`Ααρων`) into the entry they belong to
 * (`Ἀαρών` G2). The entry with a Strong's number is primary and keeps its
 * headword. Entries with different Strong's numbers are never combined, and a
 * variant that could belong to more than one of them stays separate.
 */
function foldSpellingVariants(groups: Map<string, OriginalGroup>): void {
  const byFold = new Map<string, string[]>();
  for (const [key, g] of groups) {
    const fold = foldGreekSearch(g.lemma);
    const keys = byFold.get(fold);
    if (keys) keys.push(key);
    else byFold.set(fold, [key]);
  }
  for (const keys of byFold.values()) {
    if (keys.length < 2) continue;
    let numbered = keys.filter((k) => groups.get(k)!.strongs.size > 0);
    const first = numbered[0] ? groups.get(numbered[0])! : undefined;
    const sameNumber = (k: string) =>
      [...groups.get(k)!.strongs].join() === [...first!.strongs].join() && first!.strongs.size === 1;
    if (numbered.length > 1 && numbered.every(sameNumber)) numbered = numbered.slice(0, 1);
    if (numbered.length > 1) continue;
    let primaryKey = numbered[0];
    if (!primaryKey) {
      const glossed = keys.filter((k) => groups.get(k)!.glosses.length > 0);
      primaryKey = glossed[0] ?? keys.find((k) => /\p{M}/u.test(k.normalize('NFD'))) ?? keys[0]!;
      const primary = groups.get(primaryKey)!;
      if (glossed.some((k) => k !== primaryKey && !isSpellingVariant(primary, groups.get(k)!))) continue;
    }
    const primary = groups.get(primaryKey)!;
    for (const key of keys) {
      if (key === primaryKey) continue;
      const variant = groups.get(key)!;
      if (!isSpellingVariant(primary, variant)) continue;
      primary.hasUnnumbered ||= variant.hasUnnumbered;
      for (const gloss of variant.glosses) {
        const gk = gloss.toLowerCase();
        if (primary.glossKeys.has(gk)) continue;
        primary.glossKeys.add(gk);
        primary.glosses.push(gloss);
      }
      groups.delete(key);
    }
  }
}

/**
 * Merge duplicate original-language lexeme entries:
 * - Greek: merge entries sharing the same accented lemma (collapses POS splits
 *   and NT/LXX duplicates such as `ἕως`, `οὗτος`, `ἐγγύς`, `ἅγιος`), then fold
 *   spelling variants into the entry with a Strong's number (`Ααρων` -> `Ἀαρών`).
 * - Hebrew: merge entries sharing both lemma AND normalized English gloss
 *   (collapses Hebrew/Aramaic duplicate pairs like H7791/H7792 "wall" while
 *   keeping distinct homographs like H410 "strength" vs H413 "near" separate).
 */
export function mergeOriginalLexemes(
  items: RawLexemeItem[],
  lang: 'grc' | 'hbo',
): MergedOriginalLexeme[] {
  const groups = new Map<string, OriginalGroup>();

  for (const item of items) {
    const key = lang === 'grc' ? item.lemma.normalize('NFC') : `${item.lemma}\0${item.gloss.toLowerCase()}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        lemma: item.lemma,
        strongs: new Set(),
        glosses: [],
        glossKeys: new Set(),
        hasUnnumbered: false,
      };
      groups.set(key, group);
    }
    if (item.strong) group.strongs.add(item.strong);
    else group.hasUnnumbered = true;

    if (item.gloss) {
      const gk = item.gloss.toLowerCase();
      if (!group.glossKeys.has(gk)) {
        group.glossKeys.add(gk);
        group.glosses.push(item.gloss);
      } else {
        const idx = group.glosses.findIndex((g) => g.toLowerCase() === gk);
        if (idx >= 0) group.glosses[idx] = preferDisplayCase(group.glosses[idx]!, item.gloss);
      }
    }
  }

  if (lang === 'grc') foldSpellingVariants(groups);

  const locale = lang === 'grc' ? 'el' : 'he';
  const rows: MergedOriginalLexeme[] = [];
  for (const [key, g] of groups) {
    const strongs = [...g.strongs].sort(strongSortOrder);
    const gloss = g.glosses.slice(0, MAX_DISPLAY_GLOSSES).join('; ');
    rows.push({
      id: `${lang}:${key}`,
      strongs,
      lemma: g.lemma,
      gloss,
      foldedLemma: lang === 'grc' ? foldGreekSearch(g.lemma) : foldAccents(g.lemma),
      foldedGloss: gloss.toLowerCase(),
      letter: lang === 'grc' ? initialGreekLetter(g.lemma) : initialHebrewLetter(g.lemma),
      hasUnnumbered: g.hasUnnumbered,
    });
  }

  rows.sort((a, b) => {
    const aHash = a.letter === '#' ? 0 : 1;
    const bHash = b.letter === '#' ? 0 : 1;
    if (aHash !== bHash) return aHash - bHash;
    return (
      a.lemma.localeCompare(b.lemma, locale) ||
      a.gloss.localeCompare(b.gloss, 'en') ||
      a.id.localeCompare(b.id)
    );
  });
  return rows;
}

/**
 * Merge all lexemes sharing the same normalized English dictionary headword
 * (case-insensitive) into one entry that searches all underlying lexemes.
 */
export function mergeEnglishGlosses(
  items: RawLexemeItem[],
  lang: 'grc' | 'hbo',
): MergedEnglishGloss[] {
  const groups = new Map<
    string,
    {
      gloss: string;
      lemmas: Set<string>;
      strongs: Set<string>;
      unnumberedLemmas: Set<string>;
    }
  >();

  for (const item of items) {
    if (!item.gloss) continue;
    const key = item.gloss.toLowerCase();
    let group = groups.get(key);
    if (!group) {
      group = {
        gloss: item.gloss,
        lemmas: new Set(),
        strongs: new Set(),
        unnumberedLemmas: new Set(),
      };
      groups.set(key, group);
    } else {
      group.gloss = preferDisplayCase(group.gloss, item.gloss);
    }
    group.lemmas.add(item.lemma);
    if (item.strong) group.strongs.add(item.strong);
    else group.unnumberedLemmas.add(item.lemma);
  }

  const locale = lang === 'grc' ? 'el' : 'he';
  const rows: MergedEnglishGloss[] = [];
  for (const [key, g] of groups) {
    const lemmas = [...g.lemmas].sort((a, b) => a.localeCompare(b, locale));
    const strongs = [...g.strongs].sort(strongSortOrder);
    const unnumberedLemmas = [...g.unnumberedLemmas].sort((a, b) => a.localeCompare(b, locale));
    rows.push({
      id: `en:${lang}:${key}`,
      gloss: g.gloss,
      foldedGloss: key,
      letter: initialEnglishLetter(g.gloss),
      lemmas,
      strongs,
      unnumberedLemmas,
    });
  }

  rows.sort((a, b) => {
    const aHash = a.letter === '#' ? 0 : 1;
    const bHash = b.letter === '#' ? 0 : 1;
    if (aHash !== bHash) return aHash - bHash;
    return a.gloss.localeCompare(b.gloss, 'en');
  });
  return rows;
}

/** Build a SearchQuery for clicking a merged original-language lexeme row. */
export function queryForOriginalLexeme(row: MergedOriginalLexeme): SearchQuery {
  if (row.strongs.length === 1 && !row.hasUnnumbered) {
    return { field: 'lemma', strong: row.strongs[0] };
  }
  if (row.strongs.length === 0) {
    return { field: 'lemma', text: row.lemma };
  }
  return {
    field: 'lemma',
    strongs: row.strongs,
    ...(row.hasUnnumbered ? { lemmas: [row.lemma] } : {}),
  };
}

/** Build a SearchQuery for clicking a merged English dictionary gloss row. */
export function queryForEnglishGloss(row: MergedEnglishGloss): SearchQuery {
  if (row.strongs.length === 1 && row.unnumberedLemmas.length === 0) {
    return { field: 'lemma', strong: row.strongs[0] };
  }
  if (row.strongs.length === 0 && row.unnumberedLemmas.length === 1) {
    return { field: 'lemma', text: row.unnumberedLemmas[0] };
  }
  return {
    field: 'lemma',
    ...(row.strongs.length > 0 ? { strongs: row.strongs } : {}),
    ...(row.unnumberedLemmas.length > 0 ? { lemmas: row.unnumberedLemmas } : {}),
  };
}

/** Format Strong's prefix for an original-language lexeme row ("G746", "G39, G40", "G3778 (+11)"). */
export function formatStrongsPrefix(strongs: string[]): string {
  if (strongs.length === 0) return '';
  if (strongs.length <= 2) return strongs.join(', ');
  return `${strongs[0]} (+${strongs.length - 1})`;
}

/** Format compact lemma preview for a merged English gloss row. */
export function formatLemmaPreview(lemmas: string[]): string {
  if (lemmas.length <= 2) return lemmas.join(', ');
  return `${lemmas.slice(0, 2).join(', ')} (+${lemmas.length - 2})`;
}

/**
 * Rail letters for a list that keeps its own order: the first item carrying
 * each letter is its jump target. Code point order is alphabet order for both
 * Greek and Hebrew, and puts '#' first.
 */
export function firstByLetter<T>(
  items: readonly T[],
  letterOf: (item: T) => string,
): { letters: string[]; firsts: Map<T, string> } {
  const seen = new Set<string>();
  const firsts = new Map<T, string>();
  for (const item of items) {
    const letter = letterOf(item);
    if (seen.has(letter)) continue;
    seen.add(letter);
    firsts.set(item, letter);
  }
  return { letters: [...seen].sort(), firsts };
}

export interface AlphaRailItem {
  kind: 'letter' | 'dot';
  label: string;
  target: string;
}

/**
 * Condense a letter list with middots (`·`) when vertical space is limited so
 * the entire rail fits without scrolling (e.g. `# A · C · E ... Z`).
 */
export function buildAlphaRailItems(
  letters: readonly string[],
  maxSlots: number,
): AlphaRailItem[] {
  const n = letters.length;
  if (n === 0) return [];
  const cap = Math.max(3, Math.floor(maxSlots));
  if (n <= cap) {
    return letters.map((letter) => ({ kind: 'letter', label: letter, target: letter }));
  }

  // Reserve space for `·` markers between non-adjacent visible letters:
  // K letters + at most (K - 1) dots = 2K - 1 <= cap.
  const k = Math.max(2, Math.floor((cap + 1) / 2));
  const indices: number[] = [];
  for (let i = 0; i < k; i++) {
    const idx = Math.round((i * (n - 1)) / (k - 1));
    if (indices[indices.length - 1] !== idx) indices.push(idx);
  }
  if (indices[indices.length - 1] !== n - 1) indices[indices.length - 1] = n - 1;

  const items: AlphaRailItem[] = [];
  for (let i = 0; i < indices.length; i++) {
    const cur = indices[i]!;
    if (i > 0) {
      const prev = indices[i - 1]!;
      if (cur - prev > 1) {
        const mid = Math.floor((prev + cur) / 2);
        items.push({ kind: 'dot', label: '·', target: letters[mid]! });
      }
    }
    const letter = letters[cur]!;
    items.push({ kind: 'letter', label: letter, target: letter });
  }
  return items;
}
