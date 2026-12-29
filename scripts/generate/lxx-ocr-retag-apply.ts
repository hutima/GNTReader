/**
 * Apply post-OCR re-tagged sentences + remapped untouched sentences into clean
 * chunk files in `.generate-cache/lxx-syntax/chunks/<work>/` so
 * `lxx-syntax:compile` compiles 100% of re-extracted sentences cleanly.
 *
 * Usage: node --import tsx scripts/generate/lxx-ocr-retag-apply.ts 013 014
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './harness';
import type { ExtractedWork } from './lxx-syntax-extract';

interface RetagPrep {
  work: string;
  totalNewSents: number;
  remapped: Record<string, { tags: string; fallback?: boolean }>;
  bucketA: Array<{ id: number }>;
  bucketB: Array<{ id: number }>;
}

interface RetagResult {
  work: string;
  batchId: string;
  sentences: Array<{ id: number; tags: string }>;
}

function main() {
  const works = process.argv.slice(2);
  if (works.length === 0) throw new Error('Pass work codes, e.g. 013 014');

  for (const work of works) {
    const prepPath = join(REPO_ROOT, '.generate-cache/lxx-syntax/ocr-retag', `${work}.json`);
    const prep = JSON.parse(readFileSync(prepPath, 'utf8')) as RetagPrep;
    const ext = JSON.parse(
      readFileSync(join(REPO_ROOT, '.generate-cache/lxx-syntax/extracted', `${work}.json`), 'utf8'),
    ) as ExtractedWork;

    const merged = new Map<number, { tags: string; fallback?: boolean }>();
    for (const [sidStr, val] of Object.entries(prep.remapped)) {
      merged.set(Number(sidStr), val);
    }

    for (const suffix of ['bucketA', 'bucketB_changed']) {
      const resPath = join(REPO_ROOT, '.generate-cache/lxx-syntax/ocr-retag', `${work}_${suffix}.json`);
      if (!existsSync(resPath)) continue;
      const res = JSON.parse(readFileSync(resPath, 'utf8')) as RetagResult;
      for (const s of res.sentences) {
        merged.set(s.id, { tags: s.tags });
      }
    }

    // Verify every sentence in extracted has tags with exact word count
    const expectedIds: number[] = [];
    for (const p of ext.paragraphs) {
      for (const s of p.sentences) {
        const rec = merged.get(s.id);
        if (!rec) throw new Error(`${work}: missing tags for sentence S${s.id}`);
        const n = rec.tags.trim().split(/\s+/).length;
        if (n !== s.words.length) {
          throw new Error(`${work}: S${s.id} tag count ${n} != word count ${s.words.length}`);
        }
        expectedIds.push(s.id);
      }
    }

    // Rebuild clean chunk files (all sentences in 100-sentence chunks, preserving work/batchId structure)
    const chunkDir = join(REPO_ROOT, '.generate-cache/lxx-syntax/chunks', work);
    if (existsSync(chunkDir)) {
      for (const f of readdirSync(chunkDir)) {
        if (f.endsWith('.json')) rmSync(join(chunkDir, f));
      }
    } else {
      mkdirSync(chunkDir, { recursive: true });
    }

    const chunkSize = 120;
    let chunksWritten = 0;
    for (let i = 0; i < expectedIds.length; i += chunkSize) {
      const sliceIds = expectedIds.slice(i, i + chunkSize);
      const batchId = `${work}_b${String(chunksWritten).padStart(4, '0')}`;
      const payload = {
        work,
        batchId,
        sentences: sliceIds.map((id) => {
          const r = merged.get(id)!;
          return { id, tags: r.tags, ...(r.fallback ? { fallback: true } : {}) };
        }),
      };
      writeFileSync(join(chunkDir, `${batchId}.json`), JSON.stringify(payload), 'utf8');
      chunksWritten++;
    }

    console.log(`${work}: assembled ${expectedIds.length} sentences into ${chunksWritten} chunks in ${chunkDir}`);
  }
}

main();
