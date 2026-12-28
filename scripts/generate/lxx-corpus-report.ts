/**
 * Offline corpus-wide staging and comparison report covering all 59 entries in
 * the Swete Septuagint manifest (docs/verification/lxx-expansion.md).
 *
 * Compares on the exact same frozen words:
 *   1. baseline: current per-book Rahlfs alignment + reviewed forms + TBESG + editorial glosses
 *   2. pooled:   baseline + corpus-wide pooled form evidence from non-holdback Rahlfs seeds
 *
 * Keeps the 8 released works for regression and holds back Haggai (045),
 * Ruth (010), and Judith (020) from pooled form indexing.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { DOMParser } from '@xmldom/xmldom';
import type { ReadingChapter } from '@/domain/schema';
import { greekLexicalKey } from '@/io/greekLexicalKey';
import { sweteBookInfoFromDocument, sweteDocumentToChapters } from '@/io/lxx';
import { lxxContextTokens } from '@/io/lxxContextGlosses';
import { LXX_MANIFEST, type LxxManifestEntry } from '@/io/lxxManifest';
import { lxxWordParts, type LxxAnnotation, type LxxMorphology } from '@/io/lxxMorphology';
import { fetchPinned, REPO_ROOT, REVISIONS } from './harness';
import { buildLexicon, chooseGloss } from './lxx-glosses.mjs';
import {
  alignLxxMorphology, indexPooledForms, loadOpenLxxFallback, loadReviewedForms, spelling,
  type Correction, type OpenLxxFallback, type PooledFormEvidence, type UpstreamVerse,
} from './lxx-morphology';

export interface MethodMetrics {
  tagged: number;
  lowConfidence: number;
  dictionaryGlosses: number;
  contextOnlyGlosses: number;
  anyGloss: number;
  missingMorphology: number;
  missingDictionaryGloss: number;
  distinctLexemes: number;
}

export interface WorkReportRow {
  id: string;
  work: string | null;
  name: string;
  abbr: string;
  editionSuffix: string | null;
  annotations: string | null;
  state: LxxManifestEntry['state'];
  blockReason: LxxManifestEntry['blockReason'] | null;
  holdback: boolean;
  status: 'ok' | 'blocked' | 'error';
  error?: string;
  chapters: number | null;
  verses: number | null;
  recognizedWords: number | null;
  unrecognizedGreekChunks: number | null;
  headingWords: number | null;
  baseline: MethodMetrics | null;
  pooled: MethodMetrics | null;
  pooledGain: { tagged: number; dictionaryGlosses: number; anyGloss: number } | null;
  note: string;
}

export interface SubsetSummary {
  works: number;
  recognizedWords: number;
  unrecognizedGreekChunks: number;
  headingWords: number;
  baseline: Omit<MethodMetrics, 'distinctLexemes'> & { glossRate: number; tagRate: number };
  pooled: Omit<MethodMetrics, 'distinctLexemes'> & { glossRate: number; tagRate: number };
  pooledGain: { tagged: number; dictionaryGlosses: number; anyGloss: number; glossRateDelta: number };
}

interface MissingGlossAccum {
  key: string;
  lemma: string;
  pos: string;
  occurrences: number;
  works: Set<string>;
  sampleSurface: string;
}

interface UnresolvedFormAccum {
  form: string;
  spellingKey: string;
  occurrences: number;
  works: Set<string>;
}

interface UnrecognizedChunkAccum {
  chunk: string;
  occurrences: number;
  works: Set<string>;
  sampleRefs: string[];
}

export interface WorkEvaluation {
  row: WorkReportRow;
  missingGlosses: Map<string, MissingGlossAccum>;
  unresolvedForms: Map<string, UnresolvedFormAccum>;
  unrecognizedChunks: Map<string, UnrecognizedChunkAccum>;
}

type TbesgIndex = ReturnType<typeof buildLexicon>;
type EditorialGlosses = Readonly<Record<string, string>>;

function roundRate(numerator: number, denominator: number): number {
  return denominator > 0 ? Number(((100 * numerator) / denominator).toFixed(2)) : 0;
}

function resolveGloss(
  tbesg: TbesgIndex,
  editorial: EditorialGlosses,
  openLxx: EditorialGlosses,
  lemma: string,
  pos: string,
): string | undefined {
  const key = greekLexicalKey(lemma, pos);
  return editorial[key] ?? chooseGloss(tbesg, lemma, pos) ?? openLxx[key];
}

function measureMethod(
  chapters: ReadingChapter[],
  morph: LxxMorphology,
  tbesg: TbesgIndex,
  editorial: EditorialGlosses,
  openLxx: EditorialGlosses,
  useContextGlosses: boolean,
  collectQueues: boolean,
  workCode: string,
  missingGlosses: Map<string, MissingGlossAccum>,
  unresolvedForms: Map<string, UnresolvedFormAccum>,
  unrecognizedChunks: Map<string, UnrecognizedChunkAccum>,
): {
  recognizedWords: number;
  unrecognizedGreekChunks: number;
  headingWords: number;
  metrics: MethodMetrics;
} {
  let recognizedWords = 0;
  let unrecognizedCount = 0;
  let headingWords = 0;
  let tagged = 0;
  let lowConfidence = 0;
  let dictionaryGlosses = 0;
  let contextOnlyGlosses = 0;
  let missingMorphology = 0;
  let missingDictionaryGloss = 0;
  const distinctLexemes = new Set<string>();

  const entryGloss = morph.entries.map(([lemma, , pos, confidence]) => {
    if (confidence === 'low' || pos === 'unknown') return undefined;
    const gloss = resolveGloss(tbesg, editorial, openLxx, lemma, pos);
    return gloss ? { key: greekLexicalKey(lemma, pos), gloss } : null;
  });

  for (const chapter of chapters) {
    const chapterLabel = chapter.chapterLabel ?? String(chapter.chapter);
    for (const verse of chapter.verses) {
      const heading = verse.editionText?.heading ?? '';
      if (heading) {
        for (const chunk of heading.split(' ')) {
          if (lxxWordParts(chunk)) headingWords++;
        }
      }
      const display = verse.editionText?.display ?? verse.editionText?.text ?? '';
      const chunks = display.split(' ');
      const verseKey = chapterLabel ? `${chapterLabel}:${verse.editionText?.label}` : (verse.editionText?.label ?? '');
      const ids = morph.verses[verseKey]?.[1];
      const contextIndices = useContextGlosses
        ? new Set(lxxContextTokens(verse, display).map((token) => token.wordIndex))
        : undefined;

      for (const [index, chunk] of chunks.entries()) {
        const parts = lxxWordParts(chunk);
        if (!parts) {
          if (/\p{Script=Greek}/u.test(chunk)) {
            unrecognizedCount++;
            if (collectQueues) {
              const existing = unrecognizedChunks.get(chunk);
              if (existing) {
                existing.occurrences++;
                existing.works.add(workCode);
                if (existing.sampleRefs.length < 3) existing.sampleRefs.push(verse.ref);
              } else {
                unrecognizedChunks.set(chunk, {
                  chunk, occurrences: 1, works: new Set([workCode]), sampleRefs: [verse.ref],
                });
              }
            }
          }
          continue;
        }
        recognizedWords++;
        const id = ids?.[index] ?? 0;
        if (id > 0) {
          const entry = morph.entries[id - 1]!;
          const [lemma, , pos, confidence] = entry;
          if (confidence === 'low' || pos === 'unknown') {
            lowConfidence++;
            if (contextIndices?.has(index + 1)) {
              contextOnlyGlosses++;
            } else if (collectQueues) {
              const sp = spelling(parts.word);
              const formNfc = parts.word.normalize('NFC');
              const existing = unresolvedForms.get(sp);
              if (existing) {
                existing.occurrences++;
                existing.works.add(workCode);
              } else {
                unresolvedForms.set(sp, { form: formNfc, spellingKey: sp, occurrences: 1, works: new Set([workCode]) });
              }
            }
          } else {
            tagged++;
            const lexKey = greekLexicalKey(lemma, pos);
            distinctLexemes.add(lexKey);
            const glossInfo = entryGloss[id - 1];
            if (glossInfo) {
              dictionaryGlosses++;
            } else {
              missingDictionaryGloss++;
              if (collectQueues) {
                const existing = missingGlosses.get(lexKey);
                if (existing) {
                  existing.occurrences++;
                  existing.works.add(workCode);
                } else {
                  missingGlosses.set(lexKey, {
                    key: lexKey, lemma, pos, occurrences: 1, works: new Set([workCode]), sampleSurface: parts.word,
                  });
                }
              }
            }
          }
        } else {
          missingMorphology++;
          if (contextIndices?.has(index + 1)) {
            contextOnlyGlosses++;
          } else if (collectQueues) {
            const sp = spelling(parts.word);
            const formNfc = parts.word.normalize('NFC');
            const existing = unresolvedForms.get(sp);
            if (existing) {
              existing.occurrences++;
              existing.works.add(workCode);
            } else {
              unresolvedForms.set(sp, { form: formNfc, spellingKey: sp, occurrences: 1, works: new Set([workCode]) });
            }
          }
        }
      }
    }
  }

  return {
    recognizedWords,
    unrecognizedGreekChunks: unrecognizedCount,
    headingWords,
    metrics: {
      tagged,
      lowConfidence,
      dictionaryGlosses,
      contextOnlyGlosses,
      anyGloss: dictionaryGlosses + contextOnlyGlosses,
      missingMorphology,
      missingDictionaryGloss,
      distinctLexemes: distinctLexemes.size,
    },
  };
}

export function evaluateWorkData(
  entry: LxxManifestEntry,
  xml: string,
  upstream: UpstreamVerse[],
  corrections: Correction[],
  reviewedForms: ReadonlyMap<string, LxxAnnotation>,
  pooledForms: ReadonlyMap<string, PooledFormEvidence>,
  tbesg: TbesgIndex,
  editorial: EditorialGlosses,
  openLxxGlosses: EditorialGlosses = {},
  openLxxFallback?: OpenLxxFallback,
): WorkEvaluation {
  const missingGlosses = new Map<string, MissingGlossAccum>();
  const unresolvedForms = new Map<string, UnresolvedFormAccum>();
  const unrecognizedChunks = new Map<string, UnrecognizedChunkAccum>();
  const workCode = entry.work ?? entry.id;

  const doc = new DOMParser().parseFromString(xml, 'application/xml') as unknown as Document;
  const book = entry.reader
    ? {
      testament: 'ot' as const,
      num: entry.reader.bookNum,
      name: entry.name,
      abbr: entry.abbr,
      chapters: entry.reader.chapters,
      chapterLabels: entry.reader.chapterLabels,
    }
    : sweteBookInfoFromDocument(doc, { num: 1000 + Number(entry.work), name: entry.name, abbr: entry.abbr });

  const chapters = sweteDocumentToChapters(doc, book);
  const verses = chapters.reduce((sum, ch) => sum + ch.verses.length, 0);
  const useContext = entry.state === 'released';

  const baselineMorph = alignLxxMorphology(workCode, chapters, upstream, corrections, reviewedForms).data;
  const pooledMorph = alignLxxMorphology(workCode, chapters, upstream, corrections, reviewedForms, pooledForms, openLxxFallback).data;

  const baseResult = measureMethod(
    chapters, baselineMorph, tbesg, editorial, {}, useContext, false, workCode,
    missingGlosses, unresolvedForms, unrecognizedChunks,
  );
  const pooledResult = measureMethod(
    chapters, pooledMorph, tbesg, editorial, openLxxGlosses, useContext, true, workCode,
    missingGlosses, unresolvedForms, unrecognizedChunks,
  );

  return {
    row: {
      id: entry.id,
      work: entry.work,
      name: entry.name,
      abbr: entry.abbr,
      editionSuffix: entry.editionSuffix,
      annotations: entry.annotations,
      state: entry.state,
      blockReason: entry.blockReason ?? null,
      holdback: Boolean(entry.holdback),
      status: 'ok',
      chapters: chapters.length,
      verses,
      recognizedWords: pooledResult.recognizedWords,
      unrecognizedGreekChunks: pooledResult.unrecognizedGreekChunks,
      headingWords: pooledResult.headingWords,
      baseline: baseResult.metrics,
      pooled: pooledResult.metrics,
      pooledGain: {
        tagged: pooledResult.metrics.tagged - baseResult.metrics.tagged,
        dictionaryGlosses: pooledResult.metrics.dictionaryGlosses - baseResult.metrics.dictionaryGlosses,
        anyGloss: pooledResult.metrics.anyGloss - baseResult.metrics.anyGloss,
      },
      note: entry.note,
    },
    missingGlosses,
    unresolvedForms,
    unrecognizedChunks,
  };
}

export function blockedWorkRow(entry: LxxManifestEntry, error?: string): WorkReportRow {
  return {
    id: entry.id,
    work: entry.work,
    name: entry.name,
    abbr: entry.abbr,
    editionSuffix: entry.editionSuffix,
    annotations: entry.annotations,
    state: entry.state,
    blockReason: entry.blockReason ?? null,
    holdback: Boolean(entry.holdback),
    status: error ? 'error' : 'blocked',
    ...(error ? { error } : {}),
    chapters: null,
    verses: null,
    recognizedWords: null,
    unrecognizedGreekChunks: null,
    headingWords: null,
    baseline: null,
    pooled: null,
    pooledGain: null,
    note: entry.note,
  };
}

export function summarizeSubset(rows: readonly WorkReportRow[]): SubsetSummary {
  const okRows = rows.filter((row) => row.status === 'ok' && row.baseline && row.pooled);
  const sum = (pick: (row: WorkReportRow) => number) => okRows.reduce((acc, row) => acc + pick(row), 0);
  const recognizedWords = sum((r) => r.recognizedWords ?? 0);
  const unrecognizedGreekChunks = sum((r) => r.unrecognizedGreekChunks ?? 0);
  const headingWords = sum((r) => r.headingWords ?? 0);

  const sumMethod = (which: 'baseline' | 'pooled') => {
    const tagged = sum((r) => r[which]!.tagged);
    const lowConfidence = sum((r) => r[which]!.lowConfidence);
    const dictionaryGlosses = sum((r) => r[which]!.dictionaryGlosses);
    const contextOnlyGlosses = sum((r) => r[which]!.contextOnlyGlosses);
    const anyGloss = sum((r) => r[which]!.anyGloss);
    const missingMorphology = sum((r) => r[which]!.missingMorphology);
    const missingDictionaryGloss = sum((r) => r[which]!.missingDictionaryGloss);
    return {
      tagged,
      lowConfidence,
      dictionaryGlosses,
      contextOnlyGlosses,
      anyGloss,
      missingMorphology,
      missingDictionaryGloss,
      tagRate: roundRate(tagged, recognizedWords),
      glossRate: roundRate(anyGloss, recognizedWords),
    };
  };

  const baseline = sumMethod('baseline');
  const pooled = sumMethod('pooled');
  return {
    works: okRows.length,
    recognizedWords,
    unrecognizedGreekChunks,
    headingWords,
    baseline,
    pooled,
    pooledGain: {
      tagged: pooled.tagged - baseline.tagged,
      dictionaryGlosses: pooled.dictionaryGlosses - baseline.dictionaryGlosses,
      anyGloss: pooled.anyGloss - baseline.anyGloss,
      glossRateDelta: Number((pooled.glossRate - baseline.glossRate).toFixed(2)),
    },
  };
}

export async function runWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const limit = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index]!, index);
    }
  }));
  return results;
}

export function buildCorpusReport(
  evaluations: readonly (WorkEvaluation | { row: WorkReportRow })[],
  pooledForms: ReadonlyMap<string, PooledFormEvidence>,
  manifest: readonly LxxManifestEntry[] = LXX_MANIFEST,
) {
  const rows = evaluations.map((e) => e.row);
  const missingGlosses = new Map<string, MissingGlossAccum>();
  const unresolvedForms = new Map<string, UnresolvedFormAccum>();
  const unrecognizedChunks = new Map<string, UnrecognizedChunkAccum>();

  for (const item of evaluations) {
    if (!('missingGlosses' in item)) continue;
    for (const [k, v] of item.missingGlosses) {
      const prev = missingGlosses.get(k);
      if (prev) {
        prev.occurrences += v.occurrences;
        for (const w of v.works) prev.works.add(w);
      } else {
        missingGlosses.set(k, { ...v, works: new Set(v.works) });
      }
    }
    for (const [k, v] of item.unresolvedForms) {
      const prev = unresolvedForms.get(k);
      if (prev) {
        prev.occurrences += v.occurrences;
        for (const w of v.works) prev.works.add(w);
      } else {
        unresolvedForms.set(k, { ...v, works: new Set(v.works) });
      }
    }
    for (const [k, v] of item.unrecognizedChunks) {
      const prev = unrecognizedChunks.get(k);
      if (prev) {
        prev.occurrences += v.occurrences;
        for (const w of v.works) prev.works.add(w);
        for (const ref of v.sampleRefs) {
          if (prev.sampleRefs.length < 3) prev.sampleRefs.push(ref);
        }
      } else {
        unrecognizedChunks.set(k, { ...v, works: new Set(v.works), sampleRefs: [...v.sampleRefs] });
      }
    }
  }

  const sortedMissingGlosses = [...missingGlosses.values()]
    .sort((a, b) => b.occurrences - a.occurrences || b.works.size - a.works.size || (a.key < b.key ? -1 : 1));
  const sortedUnresolvedForms = [...unresolvedForms.values()]
    .sort((a, b) => b.occurrences - a.occurrences || b.works.size - a.works.size || (a.form < b.form ? -1 : 1));
  const sortedUnrecognizedChunks = [...unrecognizedChunks.values()]
    .sort((a, b) => b.occurrences - a.occurrences || b.works.size - a.works.size || (a.chunk < b.chunk ? -1 : 1));

  const blockedSourceIds = rows.filter((r) => r.blockReason === 'source').map((r) => r.id);
  const blockedParserIds = rows.filter((r) => r.blockReason === 'parser').map((r) => r.id);
  const errorIds = rows.filter((r) => r.status === 'error').map((r) => r.id);

  return {
    schemaVersion: 1,
    revisions: {
      swete: REVISIONS.swete?.rev ?? null,
      lxxMorph: REVISIONS.lxxMorph?.rev ?? null,
      stepTbesg: REVISIONS['step-tbesg']?.rev ?? null,
    },
    fullLxxCoverage: blockedSourceIds.length > 0 || blockedParserIds.length > 0 || errorIds.length > 0
      ? 'unknown'
      : summarizeSubset(rows).pooled.glossRate,
    counts: {
      totalManifestWorks: manifest.length,
      released: rows.filter((r) => r.state === 'released').length,
      pending: rows.filter((r) => r.state === 'pending').length,
      blockedParser: blockedParserIds.length,
      blockedSource: blockedSourceIds.length,
      errors: errorIds.length,
      holdbacks: rows.filter((r) => r.holdback).length,
      blockedSourceIds,
    },
    subsets: {
      released8: summarizeSubset(rows.filter((r) => r.state === 'released')),
      holdback3: summarizeSubset(rows.filter((r) => r.holdback)),
      availableAll: summarizeSubset(rows),
    },
    works: rows,
    queues: {
      missingDictionaryGlosses: {
        totalTypes: sortedMissingGlosses.length,
        totalOccurrences: sortedMissingGlosses.reduce((s, x) => s + x.occurrences, 0),
        top: sortedMissingGlosses.slice(0, 150).map((item) => ({
          key: item.key,
          lemma: item.lemma,
          pos: item.pos,
          occurrences: item.occurrences,
          works: item.works.size,
          sampleWorks: [...item.works].sort().slice(0, 5),
          sampleSurface: item.sampleSurface,
        })),
      },
      unresolvedForms: {
        totalTypes: sortedUnresolvedForms.length,
        totalOccurrences: sortedUnresolvedForms.reduce((s, x) => s + x.occurrences, 0),
        top: sortedUnresolvedForms.slice(0, 150).map((item) => {
          const pooled = pooledForms.get(item.spellingKey);
          const candidates = pooled
            ? [...pooled.candidates.entries()]
              .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
              .slice(0, 5)
              .map(([k, count]) => ({ key: k, count }))
            : [];
          return {
            form: item.form,
            occurrences: item.occurrences,
            works: item.works.size,
            sampleWorks: [...item.works].sort().slice(0, 5),
            disputed: pooled?.attestation.disputed ?? false,
            pooledReferences: pooled?.attestation.references ?? 0,
            candidates,
          };
        }),
      },
      unrecognizedChunks: {
        totalTypes: sortedUnrecognizedChunks.length,
        totalOccurrences: sortedUnrecognizedChunks.reduce((s, x) => s + x.occurrences, 0),
        top: sortedUnrecognizedChunks.slice(0, 100).map((item) => ({
          chunk: item.chunk,
          occurrences: item.occurrences,
          works: item.works.size,
          sampleRefs: item.sampleRefs,
        })),
      },
    },
  };
}

async function main() {
  const { values } = parseArgs({
    options: {
      concurrency: { type: 'string', default: '6' },
      out: { type: 'string', default: join(REPO_ROOT, 'docs/verification/lxx-corpus-report.json') },
    },
  });
  const concurrency = Math.max(1, Number(values.concurrency) || 6);

  const tbesgPath = await fetchPinned(
    'step-tbesg',
    'Lexicons/TBESG - Translators Brief lexicon of Extended Strongs for Greek - STEPBible.org CC BY.txt',
  );
  const tbesg = buildLexicon(readFileSync(tbesgPath, 'utf8'));
  const editorial = JSON.parse(readFileSync(join(REPO_ROOT, 'src/io/lxxEditorialGlosses.json'), 'utf8')) as EditorialGlosses;
  const openLxxGlossPath = join(REPO_ROOT, 'src/io/lxxOpenLxxGlosses.json');
  const openLxxGlosses = existsSync(openLxxGlossPath)
    ? JSON.parse(readFileSync(openLxxGlossPath, 'utf8')) as EditorialGlosses
    : {};
  const reviewedForms = loadReviewedForms();
  const openLxxFallback = loadOpenLxxFallback();

  // Fetch all unique Rahlfs seeds in parallel once.
  const seedNames = [...new Set(LXX_MANIFEST.map((e) => e.annotations).filter(Boolean) as string[])].sort();
  const seedEntries = await runWithConcurrency(seedNames, concurrency, async (seed) => {
    const file = await fetchPinned('lxxMorph', `db/seeds/lxx_morph/${seed}.json`);
    return [seed, JSON.parse(readFileSync(file, 'utf8')) as UpstreamVerse[]] as const;
  });
  const seeds = new Map<string, UpstreamVerse[]>(seedEntries);

  // Build corpus-wide pooled form index strictly from non-holdback works.
  const trainingSources = LXX_MANIFEST
    .filter((entry) => !entry.holdback && entry.annotations && seeds.has(entry.annotations))
    .map((entry) => ({ workId: entry.id, upstream: seeds.get(entry.annotations!)! }));
  const pooledForms = indexPooledForms(trainingSources);

  // Evaluate every manifest entry in parallel with bounded concurrency,
  // reducing in canonical LXX_MANIFEST order for byte-identical determinism.
  const evaluations = await runWithConcurrency(LXX_MANIFEST, concurrency, async (entry) => {
    if (!entry.swetePath) return { row: blockedWorkRow(entry) };
    try {
      const xmlFile = entry.swetePath.startsWith('public/')
        ? join(REPO_ROOT, entry.swetePath)
        : await fetchPinned('swete', entry.swetePath);
      const xml = readFileSync(xmlFile, 'utf8');
      const upstream = entry.annotations ? (seeds.get(entry.annotations) ?? []) : [];
      const corrFile = entry.work ? join(REPO_ROOT, 'scripts/generate/lxx-corrections', `${entry.work}.json`) : '';
      const corrections: Correction[] = corrFile && existsSync(corrFile)
        ? JSON.parse(readFileSync(corrFile, 'utf8')) as Correction[]
        : [];
      return evaluateWorkData(
        entry, xml, upstream, corrections, reviewedForms, pooledForms, tbesg, editorial,
        openLxxGlosses, openLxxFallback,
      );
    } catch (error) {
      return { row: blockedWorkRow(entry, error instanceof Error ? error.message : String(error)) };
    }
  });

  const report = buildCorpusReport(evaluations, pooledForms, LXX_MANIFEST);
  writeFileSync(values.out!, JSON.stringify(report, null, 2) + '\n');

  const { released8, holdback3, availableAll } = report.subsets;
  console.log(`Full-LXX corpus report written to ${values.out}`);
  console.log(`Manifest: ${report.counts.totalManifestWorks} total (${report.counts.released} released, ${report.counts.pending} pending, ${report.counts.blockedSource} source-blocked, ${report.counts.errors} errors)`);
  console.log(`Full-LXX coverage: ${report.fullLxxCoverage} (blocked: ${report.counts.blockedSourceIds.join(', ')})`);
  console.log(`Released 8 (${released8.recognizedWords} words): baseline ${released8.baseline.anyGloss} (${released8.baseline.glossRate}%) -> pooled ${released8.pooled.anyGloss} (${released8.pooled.glossRate}%, +${released8.pooledGain.anyGloss})`);
  console.log(`Holdback 3 (${holdback3.recognizedWords} words): baseline ${holdback3.baseline.anyGloss} (${holdback3.baseline.glossRate}%) -> pooled ${holdback3.pooled.anyGloss} (${holdback3.pooled.glossRate}%, +${holdback3.pooledGain.anyGloss})`);
  console.log(`Available ${availableAll.works} (${availableAll.recognizedWords} words): baseline ${availableAll.baseline.anyGloss} (${availableAll.baseline.glossRate}%) -> pooled ${availableAll.pooled.anyGloss} (${availableAll.pooled.glossRate}%, +${availableAll.pooledGain.anyGloss})`);
  console.log(`Queues (pooled): ${report.queues.missingDictionaryGlosses.totalTypes} missing-gloss lexemes (${report.queues.missingDictionaryGlosses.totalOccurrences} occ), ${report.queues.unresolvedForms.totalTypes} unresolved forms (${report.queues.unresolvedForms.totalOccurrences} occ), ${report.queues.unrecognizedChunks.totalTypes} unrecognized Greek chunks (${report.queues.unrecognizedChunks.totalOccurrences} occ)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
}
