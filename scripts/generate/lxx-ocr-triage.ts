/**
 * Pre-triage OCR flags from `scripts/generate/lxx-ocr-flags/<work>.json`
 * against Swete verse `display`, `public/lxx-morph/<work>.json`, and Rahlfs seed data.
 *
 * Output: `.generate-cache/lxx-syntax/ocr-triage/<work>.json`
 * Usage: node --import tsx scripts/generate/lxx-ocr-triage.ts 013 014
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { sweteDocumentToChapters } from '@/io/lxx';
import { LXX_BOOKS, LXX_REVISION, LXX_WORKS } from '@/io/lxxBooks';
import { lxxWordParts, type LxxMorphology } from '@/io/lxxMorphology';
import { REPO_ROOT } from './harness';
import type { ExtractedWork } from './lxx-syntax-extract';

interface RawOcrFlag {
  sentenceId: number;
  chapterLabel: string;
  w: number;
  surface: string;
  suggest: string;
  note: string;
  batchId: string;
}

interface UpstreamVerse {
  ref: string;
  words: Array<{ surface: string; lemma: string; parsing: string; pos: string; confidence: string }>;
}

export interface TriagedFlag {
  flagId: string;
  work: string;
  sentenceId: number;
  w: number;
  verseKey: string;
  chunkIdx: number;
  chunk: string;
  surface: string;
  suggest: string;
  note: string;
  category: 'latin_or_punct' | 'medial_sigma' | 'split_or_merge' | 'letter_change' | 'diacritic_only';
  priority: number;
  annotated: boolean;
  morph: string;
  rahlfsContext: string;
  sweteContext: string;
  verseDisplay: string;
  uniqueChunkTarget: string;
}

function stripDiacritics(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/gu, 'σ').toLowerCase();
}

function hasMedialSigma(s: string): boolean {
  return /ς[\p{Script=Greek}\p{M}]/u.test(s.normalize('NFC'));
}

function hasLatinOrOddChars(s: string): boolean {
  return /[A-Za-z0-9]/.test(s);
}

function findUniqueContext(display: string, chunks: string[], chunkIdx: number): string {
  const target = chunks[chunkIdx]!;
  if (display.indexOf(target) === display.lastIndexOf(target)) {
    return target;
  }
  for (let radius = 1; radius <= 4; radius++) {
    const start = Math.max(0, chunkIdx - radius);
    const end = Math.min(chunks.length, chunkIdx + radius + 1);
    const sub = chunks.slice(start, end).join(' ');
    if (display.indexOf(sub) === display.lastIndexOf(sub)) {
      return sub;
    }
  }
  return target;
}

function classifyFlag(flag: RawOcrFlag): { category: TriagedFlag['category']; priority: number } {
  const noteLower = flag.note.toLowerCase();
  if (hasLatinOrOddChars(flag.surface)) {
    return { category: 'latin_or_punct', priority: 1 };
  }
  if (hasMedialSigma(flag.surface)) {
    return { category: 'medial_sigma', priority: 1 };
  }
  if (
    noteLower.includes('split') ||
    noteLower.includes('merge') ||
    noteLower.includes('joined') ||
    noteLower.includes('missing space') ||
    flag.suggest.includes(' ') ||
    flag.surface.includes(' ')
  ) {
    return { category: 'split_or_merge', priority: 1 };
  }
  if (stripDiacritics(flag.surface) !== stripDiacritics(flag.suggest)) {
    return { category: 'letter_change', priority: 2 };
  }
  return { category: 'diacritic_only', priority: 3 };
}

function main() {
  const works = process.argv.slice(2);
  if (works.length === 0) throw new Error('Pass work codes, e.g. 013 014');

  const outDir = join(REPO_ROOT, '.generate-cache/lxx-syntax/ocr-triage');
  mkdirSync(outDir, { recursive: true });

  for (const work of works) {
    const workEntry = LXX_WORKS.find((w) => w.work === work);
    if (!workEntry || !workEntry.annotations) throw new Error(`Unknown/unannotated work: ${work}`);
    const book = LXX_BOOKS.find((b) => b.num === workEntry.bookNum)!;

    const flags = JSON.parse(
      readFileSync(join(REPO_ROOT, 'scripts/generate/lxx-ocr-flags', `${work}.json`), 'utf8'),
    ) as RawOcrFlag[];

    const extracted = JSON.parse(
      readFileSync(join(REPO_ROOT, '.generate-cache/lxx-syntax/extracted', `${work}.json`), 'utf8'),
    ) as ExtractedWork;

    const morphPath = join(REPO_ROOT, 'public/lxx-morph', `${work}.json`);
    const morphology = JSON.parse(readFileSync(morphPath, 'utf8')) as LxxMorphology;

    const swetePath = workEntry.swetePath.startsWith('public/')
      ? join(REPO_ROOT, workEntry.swetePath)
      : join(REPO_ROOT, '.generate-cache/swete', LXX_REVISION, workEntry.swetePath);
    const doc = new DOMParser().parseFromString(readFileSync(swetePath, 'utf8'), 'application/xml');
    const chapters = sweteDocumentToChapters(doc as unknown as Document, book, morphology);

    const verseDisplayMap = new Map<string, string>();
    for (const ch of chapters) {
      const chLabel = ch.chapterLabel ?? String(ch.chapter);
      for (const v of ch.verses) {
        if (!v.editionText) continue;
        const vk = chLabel ? `${chLabel}:${v.editionText.label}` : v.editionText.label;
        verseDisplayMap.set(vk, v.editionText.display ?? v.editionText.text);
      }
    }

    const rahlfsPath = join(
      REPO_ROOT,
      '.generate-cache/lxxMorph/db/seeds/lxx_morph',
      `${workEntry.annotations}.json`,
    );
    const rahlfsByRef = new Map<string, string>();
    if (existsSync(rahlfsPath)) {
      const rahlfsVerses = JSON.parse(readFileSync(rahlfsPath, 'utf8')) as UpstreamVerse[];
      for (const rv of rahlfsVerses) {
        rahlfsByRef.set(rv.ref, rv.words.map((w) => w.surface).join(' '));
      }
    }

    const sentMap = new Map<number, ExtractedWork['paragraphs'][number]['sentences'][number]>();
    for (const p of extracted.paragraphs) {
      for (const s of p.sentences) sentMap.set(s.id, s);
    }

    const seenKeys = new Set<string>();
    const triaged: TriagedFlag[] = [];
    const counts: Record<string, number> = {};

    for (const flag of flags) {
      const sent = sentMap.get(flag.sentenceId);
      if (!sent) throw new Error(`Missing sentence S${flag.sentenceId} in ${work}`);
      const word = sent.words[flag.w - 1];
      if (!word) throw new Error(`Missing word ${flag.w} in S${flag.sentenceId} of ${work}`);

      const dedupeKey = `${word.verseKey}#${word.chunkIdx}#${flag.surface}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const verseDisplay = verseDisplayMap.get(word.verseKey) ?? '';
      const chunks = verseDisplay.split(' ');
      const chunk = chunks[word.chunkIdx] ?? '';
      const parts = lxxWordParts(chunk);
      if (parts && parts.word !== flag.surface && !flag.surface.includes(parts.word)) {
        // Still keep, note mismatch if any
      }

      const { category, priority } = classifyFlag(flag);
      const annotated = Boolean(word.lemma);
      // Higher priority for unannotated words
      const finalPriority = !annotated ? Math.max(0, priority - 1) : priority;

      const ctxStart = Math.max(0, word.chunkIdx - 3);
      const ctxEnd = Math.min(chunks.length, word.chunkIdx + 4);
      const sweteContext = chunks.slice(ctxStart, ctxEnd).join(' ');
      const uniqueChunkTarget = findUniqueContext(verseDisplay, chunks, word.chunkIdx);
      const morphStr = word.lemma ? `${word.lemma}|${word.pos}|${word.parsing}` : 'UNANNOTATED';
      const rahlfsContext = rahlfsByRef.get(word.verseKey) ?? '';

      counts[category] = (counts[category] ?? 0) + 1;

      triaged.push({
        flagId: `${work}_S${flag.sentenceId}_w${flag.w}`,
        work,
        sentenceId: flag.sentenceId,
        w: flag.w,
        verseKey: word.verseKey,
        chunkIdx: word.chunkIdx,
        chunk,
        surface: flag.surface,
        suggest: flag.suggest,
        note: flag.note,
        category,
        priority: finalPriority,
        annotated,
        morph: morphStr,
        rahlfsContext,
        sweteContext,
        verseDisplay,
        uniqueChunkTarget,
      });
    }

    triaged.sort((a, b) => a.priority - b.priority || a.sentenceId - b.sentenceId || a.w - b.w);
    writeFileSync(join(outDir, `${work}.json`), JSON.stringify(triaged, null, 2) + '\n', 'utf8');

    const unannotatedCount = triaged.filter((t) => !t.annotated).length;
    console.log(
      `${work}: ${triaged.length} unique flags (raw ${flags.length}), unannotated=${unannotatedCount}, categories=${JSON.stringify(counts)}`,
    );
  }
}

main();
