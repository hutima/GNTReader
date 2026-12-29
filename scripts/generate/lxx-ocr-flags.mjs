/**
 * Aggregate optional OCR error flags emitted by the LXX syntax tagger into
 * committed per-book review files at `scripts/generate/lxx-ocr-flags/<work>.json`.
 *
 * Usage:
 *   node scripts/generate/lxx-ocr-flags.mjs [work...]
 *   npm run generate:lxx-syntax:ocr-flags -- 013 014
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');
const EXTRACTED_DIR = join(REPO_ROOT, '.generate-cache/lxx-syntax/extracted');
const CHUNKS_DIR = join(REPO_ROOT, '.generate-cache/lxx-syntax/chunks');
const OUT_DIR = join(REPO_ROOT, 'scripts/generate/lxx-ocr-flags');

function collectWorkFlags(work) {
  const extractedPath = join(EXTRACTED_DIR, `${work}.json`);
  const chunkDir = join(CHUNKS_DIR, work);
  if (!existsSync(extractedPath)) {
    throw new Error(`Missing extracted file: ${extractedPath}`);
  }
  if (!existsSync(chunkDir)) {
    throw new Error(`Missing chunk directory: ${chunkDir}`);
  }

  const extracted = JSON.parse(readFileSync(extractedPath, 'utf8'));
  const sentChapter = new Map();
  for (const para of extracted.paragraphs ?? []) {
    for (const sent of para.sentences ?? []) {
      sentChapter.set(sent.id, String(para.chapterLabel ?? para.chapter ?? ''));
    }
  }

  const chunkFiles = readdirSync(chunkDir).filter((f) => f.endsWith('.json')).sort();
  const flags = [];
  for (const file of chunkFiles) {
    const chunk = JSON.parse(readFileSync(join(chunkDir, file), 'utf8'));
    const batchId = String(chunk.batchId ?? file.replace(/\.json$/, ''));
    for (const sent of chunk.sentences ?? []) {
      if (!Array.isArray(sent.ocr)) continue;
      const chapterLabel = sentChapter.get(sent.id) ?? '';
      for (const item of sent.ocr) {
        if (!item || typeof item !== 'object') continue;
        flags.push({
          sentenceId: sent.id,
          chapterLabel,
          w: item.w,
          surface: item.surface,
          suggest: item.suggest,
          note: typeof item.note === 'string' ? item.note : '',
          batchId,
        });
      }
    }
  }

  flags.sort((a, b) => a.sentenceId - b.sentenceId || a.w - b.w || a.batchId.localeCompare(b.batchId));
  return flags;
}

function main() {
  const args = process.argv.slice(2);
  let works = args;
  if (works.length === 0) {
    if (!existsSync(CHUNKS_DIR)) {
      throw new Error(`Missing chunks directory: ${CHUNKS_DIR}`);
    }
    works = readdirSync(CHUNKS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
  }

  mkdirSync(OUT_DIR, { recursive: true });
  let totalFlags = 0;
  for (const work of works) {
    const flags = collectWorkFlags(work);
    const outPath = join(OUT_DIR, `${work}.json`);
    writeFileSync(outPath, `${JSON.stringify(flags, null, 2)}\n`, 'utf8');
    totalFlags += flags.length;
    console.log(`${work}: ${flags.length} OCR flag(s) -> scripts/generate/lxx-ocr-flags/${work}.json`);
  }
  console.log(`TOTAL (${works.length} works): ${totalFlags} OCR flag(s)`);
}

main();
