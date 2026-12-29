/**
 * Prepare post-OCR syntax & gloss re-tagging for `013` and `014` by comparing
 * `.pre-ocr.json` vs newly extracted `.json` and backing up `.pre-ocr` chunks.
 *
 * Output: `.generate-cache/lxx-syntax/ocr-retag/<work>.json`
 * Usage: node --import tsx scripts/generate/lxx-ocr-retag-prep.ts 013 014
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './harness';
import type { ExtractedSentence, ExtractedWork } from './lxx-syntax-extract';

interface ChunkSentence {
  id: number;
  tags: string;
  fallback?: boolean;
  ocr?: unknown[];
}

interface ChunkFile {
  work: string;
  batchId: string;
  sentences: ChunkSentence[];
}

function sentSignature(s: ExtractedSentence): string {
  return s.words.map((w) => `${w.verseKey}:${w.surface}`).join('|');
}

function sentShapeKey(s: ExtractedSentence): string {
  if (s.words.length === 0) return 'empty';
  return `${s.words[0]!.verseKey}..${s.words[s.words.length - 1]!.verseKey}#${s.words.length}`;
}

function main() {
  const works = process.argv.slice(2);
  if (works.length === 0) throw new Error('Pass work codes, e.g. 013 014');

  const outDir = join(REPO_ROOT, '.generate-cache/lxx-syntax/ocr-retag');
  mkdirSync(outDir, { recursive: true });

  for (const work of works) {
    const chunkDir = join(REPO_ROOT, '.generate-cache/lxx-syntax/chunks', work);
    const backupDir = join(REPO_ROOT, '.generate-cache/lxx-syntax/chunks', `${work}.pre-ocr`);
    if (!existsSync(backupDir)) {
      cpSync(chunkDir, backupDir, { recursive: true });
    }

    const oldExt = JSON.parse(
      readFileSync(join(REPO_ROOT, '.generate-cache/lxx-syntax/extracted', `${work}.pre-ocr.json`), 'utf8'),
    ) as ExtractedWork;
    const newExt = JSON.parse(
      readFileSync(join(REPO_ROOT, '.generate-cache/lxx-syntax/extracted', `${work}.json`), 'utf8'),
    ) as ExtractedWork;
    const corrFile = JSON.parse(
      readFileSync(join(REPO_ROOT, '.generate-cache/lxx-syntax/ocr-review', `${work}-corrections.json`), 'utf8'),
    ) as { corrections: Record<string, unknown> };
    const correctedVerses = new Set(Object.keys(corrFile.corrections));

    // Load old tags by old sentence ID
    const oldTags = new Map<number, ChunkSentence>();
    for (const file of readdirSync(backupDir).filter((f) => f.endsWith('.json')).sort()) {
      const chunk = JSON.parse(readFileSync(join(backupDir, file), 'utf8')) as ChunkFile;
      for (const s of chunk.sentences) oldTags.set(s.id, s);
    }

    const oldSents: ExtractedSentence[] = [];
    const oldBySig = new Map<string, ExtractedSentence[]>();
    const oldByShape = new Map<string, ExtractedSentence[]>();
    for (const p of oldExt.paragraphs) {
      for (const s of p.sentences) {
        oldSents.push(s);
        const sig = sentSignature(s);
        const list1 = oldBySig.get(sig) ?? [];
        list1.push(s);
        oldBySig.set(sig, list1);
        const shape = sentShapeKey(s);
        const list2 = oldByShape.get(shape) ?? [];
        list2.push(s);
        oldByShape.set(shape, list2);
      }
    }

    const remapped: Record<number, { tags: string; fallback?: boolean }> = {};
    const bucketA: Array<{
      id: number;
      chapterLabel: string;
      paragraphId: number;
      reason: string;
      sentence: ExtractedSentence;
    }> = [];
    const bucketB: Array<{
      id: number;
      chapterLabel: string;
      paragraphId: number;
      oldTags: string;
      morphChanges: string[];
      sentence: ExtractedSentence;
    }> = [];
    const stillUnannotated: Array<{ verseKey: string; chunkIdx: number; surface: string; sentenceId: number }> = [];

    const usedOldIds = new Set<number>();

    for (const p of newExt.paragraphs) {
      for (const s of p.sentences) {
        const touchesCorrected = s.words.some((w) => correctedVerses.has(w.verseKey));
        for (const w of s.words) {
          if (correctedVerses.has(w.verseKey) && !w.lemma) {
            stillUnannotated.push({
              verseKey: w.verseKey,
              chunkIdx: w.chunkIdx,
              surface: w.surface,
              sentenceId: s.id,
            });
          }
        }

        // Try exact signature match first
        let matchedOld: ExtractedSentence | undefined;
        const sigMatches = (oldBySig.get(sentSignature(s)) ?? []).filter((o) => !usedOldIds.has(o.id));
        if (sigMatches.length > 0) {
          matchedOld = sigMatches[0];
        } else {
          const shapeMatches = (oldByShape.get(sentShapeKey(s)) ?? []).filter((o) => !usedOldIds.has(o.id));
          if (shapeMatches.length === 1) {
            matchedOld = shapeMatches[0];
          }
        }

        if (!matchedOld) {
          bucketA.push({
            id: s.id,
            chapterLabel: p.chapterLabel,
            paragraphId: p.id,
            reason: 'word_count_or_boundary_changed',
            sentence: s,
          });
          continue;
        }

        usedOldIds.add(matchedOld.id);
        const prevRec = oldTags.get(matchedOld.id);
        if (!prevRec) throw new Error(`Missing old tag for S${matchedOld.id}`);

        if (!touchesCorrected) {
          remapped[s.id] = { tags: prevRec.tags, ...(prevRec.fallback ? { fallback: true } : {}) };
          continue;
        }

        // Same word count in a corrected verse: check if morph or surface changed
        const changes: string[] = [];
        for (let i = 0; i < s.words.length; i++) {
          const nw = s.words[i]!;
          const ow = matchedOld.words[i]!;
          if (nw.surface !== ow.surface || nw.lemma !== ow.lemma || nw.pos !== ow.pos) {
            changes.push(`w${i + 1}:${ow.surface}(${ow.lemma || '-'})->${nw.surface}(${nw.lemma || '-'}|${nw.pos || '-'})`);
          }
        }
        remapped[s.id] = { tags: prevRec.tags, ...(prevRec.fallback ? { fallback: true } : {}) };
        if (changes.length > 0) {
          bucketB.push({
            id: s.id,
            chapterLabel: p.chapterLabel,
            paragraphId: p.id,
            oldTags: prevRec.tags,
            morphChanges: changes,
            sentence: s,
          });
        }
      }
    }

    const totalNewSents = newExt.paragraphs.reduce((n, p) => n + p.sentences.length, 0);
    writeFileSync(
      join(outDir, `${work}.json`),
      JSON.stringify({ work, totalNewSents, remapped, bucketA, bucketB, stillUnannotated }, null, 2) + '\n',
      'utf8',
    );
    console.log(
      `${work}: totalSents=${totalNewSents}, remapped=${Object.keys(remapped).length}, bucketA=${bucketA.length}, bucketB=${bucketB.length}, stillUnannotatedInCorrectedVerses=${stillUnannotated.length}`,
    );
  }
}

main();
