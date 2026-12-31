/** Transfer OpenScriptorium's CC BY 4.0 annotations to pinned Swete readings. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DOMParser } from '@xmldom/xmldom';
import { PartOfSpeechSchema, type ReadingChapter } from '@/domain/schema';
import { sweteDocumentToChapters } from '@/io/lxx';
import { LXX_BOOKS, LXX_REVISION, LXX_WORKS } from '@/io/lxxBooks';
import {
  LxxAnnotationSchema, LXX_MORPH_REVISION, lxxVerseFingerprint, lxxWordParts,
  type LxxAnnotation, type LxxMorphology,
} from '@/io/lxxMorphology';
import { fetchPinned, REPO_ROOT, REVISIONS } from './harness';

export interface UpstreamWord {
  surface: string;
  lemma: string;
  parsing: string;
  pos: string;
  confidence: string;
}
export interface UpstreamVerse {
  ref: string;
  words: UpstreamWord[];
}
export interface Correction {
  ref: string;
  index: number; // 1-based whitespace chunk in the displayed Swete verse
  word: string; // exact Greek spelling, checked before the correction is applied
  annotation: [string, string, string] | null;
  note: string;
}

export function spelling(word: string): string {
  // Grave can substitute for acute before another word. Preserve breathings,
  // iota subscripts, and accent placement when transferring an analysis.
  // The two sources use different glyphs for the same final elision mark.
  return word.replace(/['’ʼ᾿]$/u, 'ʼ')
    .toLowerCase().normalize('NFD').replace(/\u0300/gu, '\u0301').replace(/ς/gu, 'σ');
}

function comparison(word: string): string {
  return spelling(word).replace(/[^\p{Script=Greek}]/gu, '');
}

type Pair = [sweteIndex: number, rahlfsIndex: number];

function uniqueTrigrams(words: string[]): Map<string, number> {
  const grams = new Map<string, number>();
  for (let i = 0; i <= words.length - 3; i++) {
    const keys = words.slice(i, i + 3);
    if (keys.some((word) => !word)) continue;
    const key = keys.join(' ');
    grams.set(key, grams.has(key) ? -1 : i);
  }
  return grams;
}

function contextualPairs(
  swete: string[], rahlfs: string[], sweteTrigrams: Map<string, number>,
): Pair[] {
  if (swete.length === rahlfs.length && swete.every((word, i) => word && word === rahlfs[i])) {
    return swete.map((_, index) => [index, index]);
  }
  const sweteToRahlfs = new Map<number, Set<number>>();
  const rahlfsToSwete = new Map<number, Set<number>>();
  for (const [gram, right] of uniqueTrigrams(rahlfs)) {
    const left = sweteTrigrams.get(gram) ?? -1;
    if (left < 0 || right < 0) continue;
    for (let offset = 0; offset < 3; offset++) {
      const a = left + offset;
      const b = right + offset;
      if (!sweteToRahlfs.has(a)) sweteToRahlfs.set(a, new Set());
      if (!rahlfsToSwete.has(b)) rahlfsToSwete.set(b, new Set());
      sweteToRahlfs.get(a)!.add(b);
      rahlfsToSwete.get(b)!.add(a);
    }
  }
  const pairs: Pair[] = [];
  for (const [a, targets] of sweteToRahlfs) {
    const b = targets.values().next().value!;
    if (targets.size === 1 && rahlfsToSwete.get(b)?.size === 1) pairs.push([a, b]);
  }
  pairs.sort(([a], [b]) => a - b);
  // A crossing pair means the editions reordered some words. Skip that
  // candidate so a reordered clause cannot inherit context-sensitive parsing.
  return pairs.every(([, index], i) => i === 0 || index > pairs[i - 1]![1]) ? pairs : [];
}

function annotation(word: UpstreamWord, target: string): LxxAnnotation | undefined {
  const surface = lxxWordParts(word.surface)?.word;
  if (!surface || !word.lemma) return undefined;
  const matches = spelling(surface) === spelling(target);
  const unaccentedCapitals = target === target.toUpperCase() &&
    !/\p{M}/u.test(target.normalize('NFD')) && comparison(surface) === comparison(target);
  if (!matches && !unaccentedCapitals) return undefined;
  const pos = PartOfSpeechSchema.safeParse(word.pos === 'proper noun' ? 'propernoun' : word.pos);
  const result = LxxAnnotationSchema.safeParse([word.lemma, word.parsing, pos.success ? pos.data : 'unknown', word.confidence]);
  return result.success ? result.data : undefined;
}

// Reserve a stricter fallback for verse breaks or local readings that block
// verse-level alignment. Transfer only the middle word of an exact five-word
// context that occurs once in the seed, retaining marks that distinguish lemmas.
const contextRadius = 2;

function exactContext(words: readonly string[], index: number): string | undefined {
  const context = words.slice(index - contextRadius, index + contextRadius + 1);
  if (context.length === 2 * contextRadius + 1 && context.every(Boolean)) return context.join(' ');
  return undefined;
}

function indexExactContexts(upstream: readonly UpstreamVerse[]): Map<string, UpstreamWord | null> {
  const index = new Map<string, UpstreamWord | null>();
  for (const verse of upstream) {
    const forms = verse.words.map(({ surface }) => spelling(lxxWordParts(surface)?.word ?? ''));
    for (let i = contextRadius; i < forms.length - contextRadius; i++) {
      const key = exactContext(forms, i);
      if (key) index.set(key, index.has(key) ? null : verse.words[i]!);
    }
  }
  return index;
}

export interface Attestation {
  entry: LxxAnnotation;
  references: number;
  lastVerse: number;
  disputed: boolean;
  parses: Set<string>;
}

export interface PooledFormEvidence {
  attestation: Attestation;
  works: Set<string>;
  candidates: Map<string, number>;
}

export function indexPooledForms(
  sources: Iterable<{ workId: string; upstream: readonly UpstreamVerse[] }>,
): Map<string, PooledFormEvidence> {
  const index = new Map<string, PooledFormEvidence>();
  let globalVerse = 0;
  for (const { workId, upstream } of sources) {
    for (const { words } of upstream) {
      globalVerse++;
      for (const word of words) {
        const surface = lxxWordParts(word.surface)?.word;
        if (!surface) continue;
        const entry = annotation(word, surface);
        if (!entry || entry[2] === 'unknown') continue;
        const formKey = spelling(surface);
        const candidateKey = `${entry[0]}|${entry[2]}`;
        let record = index.get(formKey);
        if (!record) {
          const accepted = entry[3] !== 'low';
          record = {
            attestation: {
              entry,
              references: accepted ? 1 : 0,
              lastVerse: accepted ? globalVerse : -1,
              disputed: false,
              parses: new Set(accepted ? [entry[1]] : []),
            },
            works: new Set(accepted ? [workId] : []),
            candidates: new Map([[candidateKey, 1]]),
          };
          index.set(formKey, record);
          continue;
        }
        record.candidates.set(candidateKey, (record.candidates.get(candidateKey) ?? 0) + 1);
        record.attestation.disputed ||= spelling(record.attestation.entry[0]) !== spelling(entry[0]) ||
          record.attestation.entry[2] !== entry[2];
        if (entry[3] === 'low') continue;
        record.attestation.parses.add(entry[1]);
        record.works.add(workId);
        if (record.attestation.lastVerse !== globalVerse) record.attestation.references++;
        record.attestation.lastVerse = globalVerse;
        if (record.attestation.entry[3] === 'low') record.attestation.entry = entry;
      }
    }
  }
  return index;
}

function attest(index: Map<string, Attestation>, key: string, word: UpstreamWord, surface: string, verse: number) {
  const entry = annotation(word, surface);
  if (!entry || entry[2] === 'unknown') return;
  const previous = index.get(key);
  if (!previous) {
    const accepted = entry[3] !== 'low';
    index.set(key, {
      entry, references: accepted ? 1 : 0, lastVerse: accepted ? verse : -1,
      disputed: false, parses: new Set(accepted ? [entry[1]] : []),
    });
    return;
  }
  previous.disputed ||= spelling(previous.entry[0]) !== spelling(entry[0]) ||
    previous.entry[2] !== entry[2];
  if (entry[3] === 'low') return;
  previous.parses.add(entry[1]);
  if (previous.lastVerse !== verse) previous.references++;
  previous.lastVerse = verse;
  if (previous.entry[3] === 'low') previous.entry = entry;
}

function recoverAttestation(
  record: Attestation | undefined, minimumReferences: number, allowAlternativeParses = false,
): LxxAnnotation | undefined {
  if (!record || record.disputed || record.references < minimumReferences || record.parses.size === 0) return undefined;
  if (record.parses.size === 1) return record.entry;
  if (!allowAlternativeParses || record.parses.size > 3 || record.parses.has('')) return undefined;
  return [record.entry[0], [...record.parses].sort().join(' or '), record.entry[2], 'medium'];
}

function indexAttestations(upstream: readonly UpstreamVerse[]) {
  const contexts = new Map<string, Attestation>();
  const forms = new Map<string, Attestation>();
  upstream.forEach(({ words }, verse) => {
    const surfaces = words.map(({ surface }) => lxxWordParts(surface)?.word ?? '');
    const exact = surfaces.map(spelling);
    for (const [i, word] of words.entries()) {
      const surface = surfaces[i]!;
      if (!surface) continue;
      attest(forms, exact[i]!, word, surface, verse);
      if (i === 0 || i === words.length - 1) continue;
      const context = exact.slice(i - 1, i + 2);
      if (context.every(Boolean)) attest(contexts, context.join(' '), word, surface, verse);
    }
  });
  return { contexts, forms };
}

// Only explicit, accented forms with context-independent lexical identity
// are eligible. These supply missing tags without replacing source analyses.
export function loadReviewedForms(): ReadonlyMap<string, LxxAnnotation> {
  const file = join(REPO_ROOT, 'scripts/generate/lxx-reviewed-forms.json');
  const forms = new Map<string, LxxAnnotation>();
  for (const [word, parts] of Object.entries(JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown[]>)) {
    const key = spelling(word);
    if (forms.has(key)) throw new Error(`Duplicate reviewed form: ${word}`);
    forms.set(key, LxxAnnotationSchema.parse([...parts, 'reviewed']));
  }
  return forms;
}

/** Forms no source parses, read in context by two independent model runs that agreed. Used only where nothing else matches. */
export function loadGapForms(): ReadonlyMap<string, LxxAnnotation> {
  const file = join(REPO_ROOT, 'scripts/generate/lxx-gap-forms.json');
  return new Map(Object.entries(JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown[]>)
    .map(([word, parts]) => [spelling(word), LxxAnnotationSchema.parse([...parts, 'medium'])]));
}

/**
 * Low-confidence words read in context by two independent model runs that agreed: work -> `ref!index` -> [word, lemma, parsing, pos].
 * Each replaces a `low` or missing entry only, and only while the word there is unchanged.
 */
export type LowParses = Record<string, Record<string, [string, string, string, string]>>;

export function loadLowParses(): LowParses {
  return JSON.parse(readFileSync(join(REPO_ROOT, 'scripts/generate/lxx-low-parses.json'), 'utf8')) as LowParses;
}

/** Lemmas a source prints without accents (docs/review/lxx-unaccented-lemmas-answers.tsv): `pos|lemma` -> [lemma, pos]. */
export type LemmaAccents = Record<string, [string, string]>;

export function loadLemmaAccents(): LemmaAccents {
  return JSON.parse(readFileSync(join(REPO_ROOT, 'scripts/generate/lxx-lemma-accents.json'), 'utf8')) as LemmaAccents;
}

export interface OpenLxxFallback {
  entries: LxxAnnotation[];
  works: Record<string, Record<string, [string, Record<string, number>]>>;
}

const DISPUTED_FOLDED_FORMS = new Set([
  'ην', 'εωσ', 'τισ', 'η', 'ωσ', 'ων', 'οσ', 'το', 'ει', 'εν', 'ου', 'εισ', 'αι',
  'α', 'κα', 'ευ', 'ε', 'π',
]);

export function indexFoldedForms(
  pooledForms: ReadonlyMap<string, PooledFormEvidence>,
): Map<string, LxxAnnotation> {
  const byFolded = new Map<string, Map<string, number>>();
  for (const [formKey, record] of pooledForms) {
    const folded = comparison(formKey);
    if (folded.length < 2 || DISPUTED_FOLDED_FORMS.has(folded)) continue;
    let counts = byFolded.get(folded);
    if (!counts) {
      counts = new Map();
      byFolded.set(folded, counts);
    }
    for (const [cand, count] of record.candidates) {
      counts.set(cand, (counts.get(cand) ?? 0) + count);
    }
  }
  const result = new Map<string, LxxAnnotation>();
  for (const [folded, counts] of byFolded) {
    let total = 0;
    let bestCand = '';
    let bestCount = 0;
    for (const [cand, count] of counts) {
      total += count;
      if (count > bestCount || (count === bestCount && cand < bestCand)) {
        bestCand = cand;
        bestCount = count;
      }
    }
    if (!bestCand) continue;
    if (counts.size > 1 && (bestCount < 2 || bestCount / total < 0.95)) continue;
    const sep = bestCand.lastIndexOf('|');
    const lemma = bestCand.slice(0, sep);
    const pos = bestCand.slice(sep + 1);
    const parsed = LxxAnnotationSchema.safeParse([lemma, '', pos, 'low']);
    if (parsed.success) result.set(folded, parsed.data);
  }
  return result;
}

function loadContextPositions(): Set<string> {
  const file = join(REPO_ROOT, 'src/io/lxxContextGlosses.json');
  const set = new Set<string>();
  if (!existsSync(file)) return set;
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, [string, Array<[number, ...unknown[]]>]>;
  for (const [verseRef, [, items]] of Object.entries(raw)) {
    for (const item of items) set.add(`${verseRef}!${item[0]}`);
  }
  return set;
}

export function loadOpenLxxFallback(): OpenLxxFallback | undefined {
  const file = join(REPO_ROOT, 'scripts/generate/lxx-openlxx-fallback.json');
  if (!existsSync(file)) return undefined;
  const raw = JSON.parse(readFileSync(file, 'utf8')) as OpenLxxFallback;
  return {
    entries: raw.entries.map((entry) => LxxAnnotationSchema.parse(entry)),
    works: raw.works,
  };
}

export function alignLxxMorphology(
  work: string, chapters: ReadingChapter[], upstream: UpstreamVerse[], corrections: Correction[] = [],
  reviewedForms: ReadonlyMap<string, LxxAnnotation> = new Map(),
  pooledForms?: ReadonlyMap<string, PooledFormEvidence>,
  openLxxFallback?: OpenLxxFallback,
  foldedForms?: ReadonlyMap<string, LxxAnnotation>,
  contextPositions?: ReadonlySet<string>,
  gapForms?: ReadonlyMap<string, LxxAnnotation>,
  lowParses?: LowParses[string],
  lemmaAccents?: LemmaAccents,
): { data: LxxMorphology; tagged: number; words: number } {
  const data: LxxMorphology = {
    textRevision: LXX_REVISION, annotationRevision: LXX_MORPH_REVISION, work, entries: [], verses: {},
  };
  const entryIds = new Map<string, number>();
  const byRef = new Map<string, number>();
  const byTrigram = new Map<string, number[]>();
  const source = upstream.map(({ ref, words }, index) => {
    const label = ref.split(' ').pop()!;
    if (byRef.has(label)) throw new Error(`Duplicate upstream verse ${ref}`);
    byRef.set(label, index);
    const keys = words.map(({ surface }) => comparison(lxxWordParts(surface)?.word ?? ''));
    for (const [key, offset] of uniqueTrigrams(keys)) {
      if (offset < 0) continue;
      const list = byTrigram.get(key) ?? [];
      list.push(index);
      byTrigram.set(key, list);
    }
    return { words, keys };
  });
  const exactContexts = indexExactContexts(upstream);
  const attestations = indexAttestations(upstream);
  const review = new Map(corrections.map((item) => [`${item.ref}!${item.index}`, item]));
  if (review.size !== corrections.length) throw new Error('Duplicate reviewed correction');
  let tagged = 0;
  let words = 0;
  for (const chapter of chapters) {
    for (const verse of chapter.verses) {
      if (!verse.editionText) continue;
      const { label, text } = verse.editionText;
      const chapterLabel = chapter.chapterLabel ?? String(chapter.chapter);
      const ref = chapterLabel ? `${chapterLabel}:${label}` : label;
      const surfaces = text.split(' ').map((chunk) => lxxWordParts(chunk)?.word ?? '');
      const keys = surfaces.map(comparison);
      const accented = surfaces.map(spelling);
      words += surfaces.filter(Boolean).length;
      const trigrams = uniqueTrigrams(keys);
      const direct = byRef.get(ref) ?? (!chapterLabel ? byRef.get(`1:${label}`) : undefined);
      let selected = direct;
      let pairs: Pair[] = [];
      const sameReference = direct == null ? undefined : source[direct];
      if (sameReference?.keys.length === keys.length && keys.every((word, i) => word && word === sameReference.keys[i])) {
        pairs = keys.map((_, index) => [index, index]);
      } else {
        const candidateIds = new Set<number>();
        if (direct != null) candidateIds.add(direct);
        for (const [key, offset] of trigrams) {
          if (offset < 0) continue;
          for (const index of byTrigram.get(key) ?? []) candidateIds.add(index);
        }
        const ranked = [...candidateIds].map((index) => ({
          index, pairs: contextualPairs(keys, source[index]!.keys, trigrams),
        })).sort((a, b) => b.pairs.length - a.pairs.length);
        const best = ranked[0];
        if (best && best.pairs.length >= 4 &&
            best.pairs.length / Math.max(keys.length, source[best.index]!.keys.length) >= 0.65 &&
            best.pairs.length >= (ranked[1]?.pairs.length ?? 0) + 2) {
          selected = best.index;
          pairs = best.pairs;
        }
      }
      const matched = new Map(pairs);
      const ids = surfaces.map((word, index) => {
        const reviewKey = `${ref}!${index + 1}`;
        const correction = review.get(reviewKey);
        const sourceIndex = matched.get(index);
        let entry = selected != null && sourceIndex != null && word
          ? annotation(source[selected]!.words[sourceIndex]!, word)
          : undefined;
        if (correction) {
          if (word !== correction.word || !word || !correction.note.trim()) throw new Error(`Stale correction at ${reviewKey}`);
          review.delete(reviewKey);
          entry = correction.annotation
            ? LxxAnnotationSchema.parse([...correction.annotation, 'reviewed'])
            : undefined;
        }
        if (!entry && !correction && word) {
          const context = exactContext(accented, index);
          const example = context && exactContexts.get(context);
          if (example && example.confidence !== 'low') entry = annotation(example, word);
          entry ??= reviewedForms.get(accented[index]!);
          const nearby = accented.slice(Math.max(0, index - 1), index + 2);
          if (!entry && index > 0 && nearby.length === 3 && nearby.every(Boolean)) {
            entry = recoverAttestation(attestations.contexts.get(nearby.join(' ')), 2);
          }
          if (!entry) {
            // Isolated forms need agreement across more seed verses. The
            // cutoff is lower inside a verse already aligned by its context.
            const exact = accented[index]!;
            const sameVerse = pairs.length >= 4 && selected != null &&
              source[selected]!.words.some(({ surface }) => spelling(lxxWordParts(surface)?.word ?? '') === exact);
            entry = recoverAttestation(attestations.forms.get(exact), sameVerse ? 3 : 5) ??
              recoverAttestation(attestations.forms.get(exact), 5, true);
            if (!entry && pooledForms) {
              const pooled = pooledForms.get(exact)?.attestation;
              entry = recoverAttestation(pooled, 5) ?? recoverAttestation(pooled, 5, true);
            }
            if (!entry && openLxxFallback) {
              const verseFallback = openLxxFallback.works[work]?.[ref];
              if (verseFallback && verseFallback[0] === lxxVerseFingerprint(text)) {
                const fallbackId = verseFallback[1][String(index + 1)];
                if (fallbackId) entry = openLxxFallback.entries[fallbackId - 1];
              }
            }
            if (!entry && !contextPositions?.has(`${verse.ref}!${index + 1}`)) {
              const pooled = pooledForms?.get(exact)?.attestation;
              if (pooled && !pooled.disputed && pooled.references >= 1 && pooled.entry[2] !== 'unknown') {
                entry = [
                  pooled.entry[0],
                  pooled.parses.size === 1 ? pooled.entry[1] : '',
                  pooled.entry[2],
                  'low',
                ];
              } else if (foldedForms) {
                entry = foldedForms.get(keys[index]!);
              }
              entry ??= gapForms?.get(accented[index]!);
            }
          }
        }
        const checked = !entry || entry[3] === 'low' ? lowParses?.[reviewKey] : undefined;
        if (checked && spelling(checked[0]) === accented[index]) {
          entry = LxxAnnotationSchema.parse([...checked.slice(1), 'medium']);
        }
        if (!entry) return 0;
        const accent = lemmaAccents?.[`${entry[2]}|${entry[0]}`];
        if (accent) entry = LxxAnnotationSchema.parse([accent[0], entry[1], accent[1], entry[3]]);
        tagged++;
        const key = JSON.stringify(entry);
        let id = entryIds.get(key);
        if (!id) {
          id = data.entries.push(entry);
          entryIds.set(key, id);
        }
        return id;
      });
      if (ids.some(Boolean)) data.verses[ref] = [lxxVerseFingerprint(text), ids];
    }
  }
  if (review.size) throw new Error(`Unapplied correction: ${review.keys().next().value}`);
  return { data, tagged, words };
}

async function main(): Promise<void> {
  if (REVISIONS.swete?.rev !== LXX_REVISION || REVISIONS.lxxMorph?.rev !== LXX_MORPH_REVISION) {
    throw new Error('The generator and reader must use the same pinned LXX revisions');
  }
  const destination = join(REPO_ROOT, 'public/lxx-morph');
  mkdirSync(destination, { recursive: true });
  const requested = new Set(process.argv.slice(2));
  const reviewedForms = loadReviewedForms();
  const openLxxFallback = process.env.NO_OPENLXX_FALLBACK ? undefined : loadOpenLxxFallback();
  const works = LXX_WORKS.filter(({ annotations, work }) => annotations && (!requested.size || requested.has(work)));
  if (requested.size && requested.size !== works.length) throw new Error('Unknown LXX work code');

  // Load all non-holdback Rahlfs seeds in parallel once to build the corpus-wide pooled form index.
  const { LXX_MANIFEST } = await import('@/io/lxxManifest');
  const seedNames = [...new Set(LXX_MANIFEST.map((e) => e.annotations).filter(Boolean) as string[])].sort();
  const seeds = new Map<string, UpstreamVerse[]>();
  const concurrency = 6;
  let seedIdx = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, seedNames.length) }, async () => {
    while (seedIdx < seedNames.length) {
      const seed = seedNames[seedIdx++]!;
      const file = await fetchPinned('lxxMorph', `db/seeds/lxx_morph/${seed}.json`);
      seeds.set(seed, JSON.parse(readFileSync(file, 'utf8')) as UpstreamVerse[]);
    }
  }));
  const pooledForms = indexPooledForms(
    LXX_MANIFEST
      .filter((entry) => !entry.holdback && entry.annotations && seeds.has(entry.annotations))
      .map((entry) => ({ workId: entry.id, upstream: seeds.get(entry.annotations!)! })),
  );
  const foldedForms = indexFoldedForms(pooledForms);
  const contextPositions = loadContextPositions();
  const gapForms = loadGapForms();
  const lowParses = loadLowParses();
  const lemmaAccents = loadLemmaAccents();

  let workIdx = 0;
  const logs = new Array<string>(works.length);
  await Promise.all(Array.from({ length: Math.min(concurrency, works.length) }, async () => {
    while (workIdx < works.length) {
      const i = workIdx++;
      const { bookNum, annotations, work, swetePath } = works[i]!;
      const upstream = seeds.get(annotations!) ??
        JSON.parse(readFileSync(await fetchPinned('lxxMorph', `db/seeds/lxx_morph/${annotations}.json`), 'utf8')) as UpstreamVerse[];
      const corrections = join(REPO_ROOT, 'scripts/generate/lxx-corrections', `${work}.json`);
      const book = LXX_BOOKS.find((item) => item.num === bookNum)!;
      const document = new DOMParser().parseFromString(readFileSync(join(REPO_ROOT, swetePath), 'utf8'), 'application/xml');
      const chapters = sweteDocumentToChapters(document as unknown as Document, book);
      const { data, tagged, words } = alignLxxMorphology(
        work, chapters, upstream,
        existsSync(corrections) ? JSON.parse(readFileSync(corrections, 'utf8')) : [],
        reviewedForms,
        pooledForms,
        openLxxFallback,
        foldedForms,
        contextPositions,
        gapForms,
        lowParses[work],
        lemmaAccents,
      );
      writeFileSync(join(destination, `${work}.json`), JSON.stringify(data) + '\n');
      logs[i] = `${book.name}: ${tagged}/${words} words annotated (${(100 * tagged / words).toFixed(1)}%)`;
    }
  }));
  for (const line of logs) console.log(line);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
}
