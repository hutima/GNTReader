/**
 * Extract all active Swete LXX books into editor-bounded paragraphs and sentences
 * using the reader's exact `sweteDocumentToChapters` parser, ensuring 100% chunk-index
 * and verse-fingerprint identity with runtime loading.
 *
 * Usage:
 *   node --import tsx scripts/generate/lxx-syntax-extract.ts [work...]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { sweteDocumentToChapters } from '@/io/lxx';
import { LXX_BOOKS, LXX_REVISION, LXX_WORKS } from '@/io/lxxBooks';
import { lxxVerseFingerprint, lxxWordParts, type LxxMorphology } from '@/io/lxxMorphology';
import { REPO_ROOT } from './harness';

export interface ExtractedWord {
  verseKey: string;
  chunkIdx: number; // 0-based index into `display.split(' ')`
  surface: string;
  after: string;
  lemma: string;
  pos: string;
  parsing: string;
}

export interface ExtractedSentence {
  id: number;
  words: ExtractedWord[];
}

export interface ExtractedParagraph {
  id: number;
  chapter: number;
  chapterLabel: string;
  sentences: ExtractedSentence[];
}

export interface ExtractedWork {
  work: string;
  bookNum: number;
  name: string;
  verses: Record<string, { fingerprint: string; chunkCount: number }>;
  paragraphs: ExtractedParagraph[];
}

const MAX_SENTENCE_WORDS = 90;

function stripEditorial(s: string): string {
  return s.replace(/[¶§]/gu, '');
}

function isSentenceStop(after: string): boolean {
  const cleaned = stripEditorial(after).replace(/[[\]»”’'")\s]*$/gu, '');
  return /[.··;:;?!]$/u.test(cleaned);
}

function startsParagraphCapital(_before: string, word: string, pos: string): boolean {
  if (pos === 'propernoun') return false;
  // Ignore leading quotes/brackets/editorial marks
  const cleanWord = word.replace(/^[[\]«“‘"'¶§]+/u, '');
  if (!cleanWord) return false;
  // Ignore single-letter capitals or all-caps words
  if (cleanWord.length < 2) return false;
  if (cleanWord === cleanWord.toUpperCase()) return false;
  const first = cleanWord[0]!;
  // Check Greek uppercase letter
  return /^\p{Lu}$/u.test(first);
}

function findSweteXml(swetePath: string): string {
  if (swetePath.startsWith('public/')) {
    const p = join(REPO_ROOT, swetePath);
    if (existsSync(p)) return p;
  }
  const cached = join(REPO_ROOT, '.generate-cache/swete', LXX_REVISION, swetePath);
  if (existsSync(cached)) return cached;
  throw new Error(`Missing local Swete XML: ${swetePath} (checked ${cached})`);
}

function extractWork(workEntry: (typeof LXX_WORKS)[number]): ExtractedWork {
  const { work, bookNum, swetePath } = workEntry;
  const book = LXX_BOOKS.find((b) => b.num === bookNum);
  if (!book) throw new Error(`Missing LXX_BOOKS entry for bookNum=${bookNum}`);
  const xmlPath = findSweteXml(swetePath);
  const xml = readFileSync(xmlPath, 'utf8');
  const morphPath = join(REPO_ROOT, 'public/lxx-morph', `${work}.json`);
  const morphology = existsSync(morphPath)
    ? (JSON.parse(readFileSync(morphPath, 'utf8')) as LxxMorphology)
    : undefined;
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const chapters = sweteDocumentToChapters(doc as unknown as Document, book, morphology);

  const verses: Record<string, { fingerprint: string; chunkCount: number }> = {};
  const paragraphs: ExtractedParagraph[] = [];

  let nextParagraphId = 1;
  let nextSentenceId = 1;

  for (const ch of chapters) {
    const chapterLabel = ch.chapterLabel ?? String(ch.chapter);
    let currentParagraph: ExtractedParagraph | null = null;
    let currentWords: ExtractedWord[] = [];
    let lastHadStop = false;
    let lastVerseKey = '';

    const ensureParagraph = () => {
      if (!currentParagraph) {
        currentParagraph = {
          id: nextParagraphId++,
          chapter: ch.chapter,
          chapterLabel,
          sentences: [],
        };
        paragraphs.push(currentParagraph);
      }
    };

    const flushSentence = (forceSplitLong = false) => {
      if (currentWords.length === 0) return;
      ensureParagraph();
      if (forceSplitLong && currentWords.length > MAX_SENTENCE_WORDS) {
        // Safety valve: split overly long unpunctuated runs only at verse boundaries inside the run.
        let sliceStart = 0;
        while (sliceStart < currentWords.length) {
          const remaining = currentWords.length - sliceStart;
          if (remaining <= MAX_SENTENCE_WORDS) {
            currentParagraph!.sentences.push({
              id: nextSentenceId++,
              words: currentWords.slice(sliceStart),
            });
            break;
          }
          const targetEnd = sliceStart + MAX_SENTENCE_WORDS;
          // Prefer last verse boundary <= targetEnd (with comma or καί if possible)
          let splitAt = -1;
          let fallbackSplit = -1;
          for (let i = sliceStart + 20; i <= targetEnd; i++) {
            if (currentWords[i]!.verseKey !== currentWords[i - 1]!.verseKey) {
              fallbackSplit = i;
              const prevAfter = currentWords[i - 1]!.after;
              if (prevAfter.includes(',') || currentWords[i]!.lemma === 'καί') {
                splitAt = i;
              }
            }
          }
          const cut = splitAt !== -1 ? splitAt : (fallbackSplit !== -1 ? fallbackSplit : targetEnd);
          currentParagraph!.sentences.push({
            id: nextSentenceId++,
            words: currentWords.slice(sliceStart, cut),
          });
          sliceStart = cut;
        }
      } else {
        currentParagraph!.sentences.push({
          id: nextSentenceId++,
          words: currentWords,
        });
      }
      currentWords = [];
    };

    const hasSentencesInCurrentParagraph = (): boolean =>
      currentParagraph !== null && currentParagraph.sentences.length > 0;

    const startNewParagraph = () => {
      flushSentence(true);
      currentParagraph = {
        id: nextParagraphId++,
        chapter: ch.chapter,
        chapterLabel,
        sentences: [],
      };
      paragraphs.push(currentParagraph);
    };

    for (const verse of ch.verses) {
      if (!verse.editionText) continue;
      const { label, text, heading, display } = verse.editionText;
      const verseKey = chapterLabel ? `${chapterLabel}:${label}` : label;
      const renderedText = display ?? text;
      const chunks = renderedText.split(' ');
      verses[verseKey] = {
        fingerprint: lxxVerseFingerprint(text),
        chunkCount: chunks.length,
      };

      const tokenByWordIndex = new Map(verse.tokens.map((t) => [t.wordIndex, t]));

      // Hard paragraph break before any verse with a heading.
      if (heading && heading.trim() && (currentWords.length > 0 || currentParagraph)) {
        startNewParagraph();
        lastHadStop = false;
      } else if (!currentParagraph) {
        startNewParagraph();
      }

      for (let i = 0; i < chunks.length; i++) {
        const rawChunk = chunks[i]!;
        const cleanedChunk = stripEditorial(rawChunk);
        const parts = lxxWordParts(cleanedChunk);
        if (!parts) {
          // Non-Greek chunk (e.g. stray punctuation or editorial mark) might still end a sentence.
          if (isSentenceStop(cleanedChunk) && currentWords.length > 0) {
            flushSentence(true);
            lastHadStop = true;
          }
          continue;
        }

        const tok = tokenByWordIndex.get(i + 1);
        const pos = tok?.pos ?? '';
        const lemma = tok?.lemma ?? '';
        const parsing = tok?.lxxAnnotation?.parsing ?? '';

        // Check Swete printed paragraph-start convention after a sentence stop.
        if (lastHadStop && currentWords.length === 0 && startsParagraphCapital(parts.before, parts.word, pos)) {
          // Only open a new paragraph if current paragraph already has at least one sentence.
          if (hasSentencesInCurrentParagraph()) {
            startNewParagraph();
          }
        }
        lastHadStop = false;

        // If an unpunctuated run is growing too large, check safety valve at a verse boundary.
        if (
          currentWords.length >= MAX_SENTENCE_WORDS &&
          lastVerseKey &&
          verseKey !== lastVerseKey
        ) {
          flushSentence(true);
        }

        currentWords.push({
          verseKey,
          chunkIdx: i,
          surface: parts.word,
          after: parts.after,
          lemma,
          pos,
          parsing,
        });
        lastVerseKey = verseKey;

        if (isSentenceStop(parts.after)) {
          flushSentence(true);
          lastHadStop = true;
        }
      }
    }

    flushSentence(true);
  }

  // Drop any empty paragraphs (defensive)
  const nonEmptyParagraphs = paragraphs.filter((p) => p.sentences.length > 0);
  return {
    work,
    bookNum,
    name: book.name,
    verses,
    paragraphs: nonEmptyParagraphs,
  };
}

function main() {
  const outDir = join(REPO_ROOT, '.generate-cache/lxx-syntax/extracted');
  mkdirSync(outDir, { recursive: true });
  const requested = new Set(process.argv.slice(2));
  const works = LXX_WORKS.filter((w) => w.annotations && (!requested.size || requested.has(w.work)));
  if (requested.size && requested.size !== works.length) {
    throw new Error(`Unknown LXX work code(s): ${[...requested].filter((r) => !works.some((w) => w.work === r)).join(', ')}`);
  }

  let totalParas = 0;
  let totalSents = 0;
  let totalWords = 0;
  let maxSentLen = 0;
  let maxSentWhere = '';

  for (const w of works) {
    const extracted = extractWork(w);
    writeFileSync(join(outDir, `${w.work}.json`), JSON.stringify(extracted));
    const nParas = extracted.paragraphs.length;
    let nSents = 0;
    let nWords = 0;
    let localMax = 0;
    for (const p of extracted.paragraphs) {
      nSents += p.sentences.length;
      for (const s of p.sentences) {
        nWords += s.words.length;
        if (s.words.length > localMax) localMax = s.words.length;
        if (s.words.length > maxSentLen) {
          maxSentLen = s.words.length;
          maxSentWhere = `${w.work} S${s.id} (${s.words[0]?.verseKey})`;
        }
      }
    }
    totalParas += nParas;
    totalSents += nSents;
    totalWords += nWords;
    if (works.length <= 10 || localMax > 120) {
      console.log(`${w.work} ${extracted.name}: ${Object.keys(extracted.verses).length} verses, ${nParas} paras, ${nSents} sents, ${nWords} words (max sent ${localMax})`);
    }
  }
  console.log(`Extracted ${works.length} work(s): ${totalParas} paragraphs, ${totalSents} sentences, ${totalWords} words (max sentence: ${maxSentLen} words at ${maxSentWhere})`);
}

main();
