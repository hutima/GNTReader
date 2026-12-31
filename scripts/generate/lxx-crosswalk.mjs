// Match lexical identities using pinned TBESG, Swete/Rahlfs, and MACULA.
// English glosses play no part in identity resolution.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DOMParser } from '@xmldom/xmldom';
import { GNT_BOOKS } from '../../src/io/books.ts';
import { accentedGreekLemma, greekLexicalKey, greekLexicalPos } from '../../src/io/greekLexicalKey.ts';
import { grcPosOf, lowfatWordEntries, parseLowfatRef } from '../../src/io/lowfat.ts';
import { sweteDocumentToChapters } from '../../src/io/lxx.ts';
import { LXX_BOOKS, LXX_WORKS } from '../../src/io/lxxBooks.ts';
import { LxxMorphologySchema, lxxWordParts } from '../../src/io/lxxMorphology.ts';
import { normalizeStrong } from '../../src/io/strongs.ts';
import { buildLexicon } from './lxx-glosses.mjs';
import { buildCombinedLexicon, collectLxxLexicon } from './combined-greek-lexicon.mjs';
import { fetchPinned, REPO_ROOT, REVISIONS } from './harness.ts';

const stepPath = 'Lexicons/TBESG - Translators Brief lexicon of Extended Strongs for Greek - STEPBible.org CC BY.txt';
const stepId = /^G\d{4,5}[A-Z]?$/u;
const headword = /^\p{Script=Greek}[\p{Script=Greek}\p{M}]*$/u;
const positions = {
  V: 'verb', N: 'noun', A: 'adjective', ADV: 'adverb', PREP: 'preposition',
  CONJ: 'conjunction', COND: 'conjunction', PRT: 'particle', INJ: 'interjection',
  T: 'article', P: 'pronoun', R: 'pronoun', D: 'pronoun', Q: 'pronoun',
  F: 'pronoun', S: 'pronoun', NUM: 'numeral',
};

function foldedLemma(lemma) {
  return accentedGreekLemma(lemma).normalize('NFD').replace(/\p{M}/gu, '');
}

function collect(index, key, value) {
  if (!index.has(key)) index.set(key, []);
  index.get(key).push(value);
}

function sortRecord(record) {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

export function parseStepLexicon(text) {
  const byHead = new Map();
  const byExtended = new Map();
  const byDisambiguated = new Map();
  for (const line of text.split(/\r?\n/u)) {
    const [extended, disambiguation, unified, head, , morph] = line.split('\t');
    if (!stepId.test(extended) || !head) continue;
    const [disambiguated, relation] = (disambiguation ?? '').split(/\s*=\s*/u);
    // A phrase such as εἰ καί is a different lookup unit from its
    // component καί. Still retain its ID for detecting mixed NT buckets.
    const phrase = head.trim().split(/\s+/u);
    const parts = (morph ?? '').split(/\s*[/+]\s*(?=[A-Z]:)/u).map(part =>
      positions[/^G:([A-Z]+)(?:-|$)/u.exec(part)?.[1]]);
    const row = {
      extended: normalizeStrong(extended), disambiguated, unified, relation, head,
      pos: parts.every(Boolean) ? parts : [],
      single: headword.test(head),
      properName: /^N:N-(?:[MFN]-[LP]|-L)$/u.test(morph ?? ''),
    };
    collect(byExtended, row.extended, row);
    collect(byDisambiguated, disambiguated, row);
    // Recognizable components of compound/alternate labels can block a match.
    // They cannot establish identity on their own.
    if (phrase.length > 1 && phrase.every(part => headword.test(part))) continue;
    for (const part of head.split(/[,;=\s]+/u).filter(part => headword.test(part))) {
      collect(byHead, foldedLemma(part), { row, lemma: accentedGreekLemma(part) });
    }
  }
  return { byHead, byExtended, byDisambiguated };
}

function stepIdentity(index, row, pos) {
  if (!row.single || !row.pos.includes(pos) || !stepId.test(row.disambiguated) ||
      !stepId.test(row.unified) || index.byDisambiguated.get(row.disambiguated)?.length !== 1) return;
  const canonical = index.byDisambiguated.get(row.unified);
  if (canonical?.length !== 1) return;
  const [base] = canonical;
  if (base.relation !== '' || base.unified !== row.unified || !base.single || !base.pos.includes(pos)) return;
  if (row === base ||
      (row.relation === 'a Meaning of' && row.extended === base.extended) ||
      row.relation === 'a Spelling of') return base.unified;
}

function stepHeadCandidates(index, lemma, pos) {
  const exact = (index.byHead.get(foldedLemma(lemma)) ?? [])
    .filter(head => head.lemma === accentedGreekLemma(lemma))
    .map(head => head.row);
  return exact.filter(row => !row.pos.length || row.pos.includes(pos));
}

function localIdentity(index, lemma, pos) {
  const candidates = stepHeadCandidates(index, lemma, pos);
  if (!candidates.length) return { status: 'unmatched' };
  const identities = new Set(candidates.map(row => stepIdentity(index, row, pos)));
  if (identities.size !== 1 || identities.has(undefined)) return { status: 'ambiguous' };
  return { unified: [...identities][0], candidates };
}

export function createNtIndex(tokens) {
  const byStrong = new Map();
  const byHead = new Map();
  for (const token of tokens) {
    const strong = token.strong && /^G?\d+[a-z]?$/iu.test(token.strong)
      ? normalizeStrong(token.strong) : undefined;
    const pos = greekLexicalPos(token.pos ?? 'unknown');
    const key = token.lemma && greekLexicalKey(token.lemma, pos);
    if (key) {
      if (!byHead.has(key)) byHead.set(key, new Set());
      byHead.get(key).add(strong);
    }
    if (!strong) continue;
    if (!byStrong.has(strong)) byStrong.set(strong, {
      strong, forms: new Map(), count: 0, refs: new Map(), tokens: [],
    });
    const group = byStrong.get(strong);
    group.forms.set(key, { lemma: token.lemma, pos });
    group.count++;
    group.tokens.push(token);
    const ref = [token.bookNum, token.chapter, token.verse];
    // One example per NT book first, then fill from other verses if needed.
    if (!group.refs.has(token.bookNum)) group.refs.set(token.bookNum, []);
    const examples = group.refs.get(token.bookNum);
    if (examples.length < 3 && !examples.some(([, chapter, verse]) =>
      chapter === token.chapter && verse === token.verse)) examples.push(ref);
  }
  return { byStrong, byHead };
}

function verseExamples(groups) {
  const byBook = new Map();
  const seen = new Set();
  for (const group of groups) for (const verses of group.refs.values()) for (const ref of verses) {
    const key = ref.join(':');
    if (seen.has(key)) continue;
    seen.add(key);
    collect(byBook, ref[0], ref);
  }
  const books = [...byBook.entries()].sort(([a], [b]) => a - b)
    .map(([, verses]) => verses.sort((a, b) => a[1] - b[1] || a[2] - b[2]));
  const examples = [];
  for (let i = 0; i < 3 && examples.length < 3; i++) {
    for (const verses of books) {
      if (verses[i]) examples.push(verses[i]);
      if (examples.length === 3) break;
    }
  }
  return examples;
}

function isFamilyRow(step, row, base, pos, reviewed) {
  if (stepIdentity(step, row, pos) === base.unified) return true;
  if (!row.single || !stepId.test(row.disambiguated) ||
      step.byDisambiguated.get(row.disambiguated)?.length !== 1) return false;
  if (row.relation === 'a Form of' && row.unified === base.unified && row.pos.includes(pos)) return true;
  return reviewed && row.head.normalize('NFC') === reviewed[0].normalize('NFC') &&
    row.unified === reviewed[1] && row.relation === reviewed[2];
}

function familyMatch(step, nt, wordStudy, byUnified, lemma, pos, review) {
  const lexicalPos = review?.pos ?? pos;
  const identity = localIdentity(step, lemma, lexicalPos);
  if (!identity.unified) return;
  const base = step.byDisambiguated.get(identity.unified)[0];
  if (accentedGreekLemma(base.head) !== accentedGreekLemma(lemma)) return;
  const positions = [lexicalPos, ...(review?.alternatePos ?? [])];
  const keys = positions.map(candidate => greekLexicalKey(lemma, candidate));
  const ids = new Set(positions.flatMap(candidate => [...(nt.byHead.get(greekLexicalKey(lemma, candidate)) ?? [])]));
  for (const group of byUnified.get(identity.unified) ?? []) ids.add(group.strong);
  if ((ids.size < 2 && !review) || !ids.has(base.extended)) return;
  for (const candidate of positions) {
    if (candidate === lexicalPos) continue;
    const alternate = localIdentity(step, lemma, candidate);
    if (alternate.status === 'ambiguous' || (alternate.unified && alternate.unified !== identity.unified)) return;
  }
  const members = [base.extended, ...[...ids].filter(id => id !== base.extended).sort()];
  const groups = [];
  for (const id of members) {
    const group = nt.byStrong.get(id);
    const rows = step.byExtended.get(id) ?? [];
    // Every token in each bucket must have this same MACULA lemma and a
    // compatible lexical POS. Mixed buckets cannot supply full totals.
    if (!group || wordStudy[id]?.t !== group.count ||
        [...group.forms.keys()].some(key => !keys.includes(key)) ||
        !rows.length || rows.some(row => !isFamilyRow(step, row, base, lexicalPos, review?.forms?.[id]))) return;
    groups.push(group);
  }
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  const target = [base.head.normalize('NFC'), base.unified, total, verseExamples(groups)];
  if (members.length > 1) target.push(members);
  return { status: 'matched', strong: base.extended, target };
}

// TBESG sometimes points a Greek lexeme's unified ID at a Hebrew entry.
// Accept only the independently verified Greek bucket in this case. A
// shared Hebrew ID is never evidence that two Greek headwords are synonyms.
function greekOfMatch(step, nt, wordStudy, lemma, pos, exactIds) {
  if (exactIds?.size !== 1) return;
  const candidates = stepHeadCandidates(step, lemma, pos);
  if (candidates.length !== 1) return;
  const [row] = candidates;
  const group = nt.byStrong.get(row.extended);
  if (row.relation !== 'the Greek of' || !/^H\d{4}[A-Z]?$/u.test(row.unified) ||
      !row.single || !row.pos.includes(pos) || !stepId.test(row.disambiguated) ||
      step.byDisambiguated.get(row.disambiguated)?.length !== 1 ||
      step.byExtended.get(row.extended)?.length !== 1 || !exactIds.has(row.extended) ||
      !group || group.forms.size !== 1 || wordStudy[row.extended]?.t !== group.count) return;
  const [{ lemma: ntLemma }] = group.forms.values();
  return {
    status: 'matched',
    strong: row.extended,
    target: [ntLemma.normalize('NFC'), row.unified, group.count, verseExamples([group])],
  };
}

// A reviewed subset is independent of aggregate Word Study bucket statistics.
function reviewedOccurrences(step, nt, wordStudy, review) {
  const [primaryPos] = review.pos;
  const baseRows = step.byExtended.get(review.strong) ?? [];
  const sameHead = row => accentedGreekLemma(row.head) === accentedGreekLemma(review.lemma);
  if (!review.buckets[review.strong]) return;
  if (review.greekOf) {
    // A named referent may share a Strong’s bucket or spelling with another
    // person. Require the explicit TBESG identity and pin the actual NT tokens.
    const rows = step.byDisambiguated.get(review.greekOf) ?? [];
    if (rows.length !== 1 || !baseRows.includes(rows[0]) || !sameHead(rows[0]) ||
        !rows[0].single || !rows[0].properName || rows[0].unified !== review.unified ||
        rows[0].relation !== 'the Greek of' || !/^H\d{4}[A-Z]?$/u.test(review.unified) ||
        primaryPos !== 'propernoun' || review.pos.length !== 1 || review.aliases?.length ||
        !review.surface || Object.values(review.buckets).some(bucket => !bucket.refs)) return;
  } else if (baseRows.some(row => stepIdentity(step, row, primaryPos) !== review.unified) ||
      !baseRows.some(sameHead)) return;
  const keys = review.greekOf ? [greekLexicalKey(review.lemma, primaryPos)]
    : [review.lemma, ...(review.aliases ?? [])].flatMap(lemma => review.pos.map(pos => {
      const identity = localIdentity(step, lemma, pos);
      return identity.status !== 'ambiguous' && (!identity.unified || identity.unified === review.unified)
        ? greekLexicalKey(lemma, pos) : undefined;
    }));
  if (keys.includes(undefined)) return;
  const morphology = new RegExp(review.morphology, 'u');
  const surface = review.surface && new RegExp(review.surface, 'u');
  const selected = [];
  for (const [strong, bucket] of Object.entries(review.buckets)) {
    const group = nt.byStrong.get(strong);
    if (!group || wordStudy[strong]?.t !== group.count || (strong !== review.strong && !bucket.refs)) return;
    const verified = group.tokens.filter(token =>
      keys.includes(greekLexicalKey(token.lemma ?? '', token.pos)) &&
      morphology.test(token.morphology) && (!surface || surface.test(accentedGreekLemma(token.surface))) &&
      (!bucket.refs || bucket.refs.includes(token.ref)));
    if (verified.length !== bucket.count ||
        (bucket.refs && new Set(verified.map(token => token.ref)).size !== bucket.refs.length)) return;
    selected.push(...verified);
  }
  const groups = [...createNtIndex(selected).byStrong.values()];
  return {
    keys, selected,
    result: { status: 'matched', strong: review.strong,
      target: [review.lemma, review.unified, selected.length, verseExamples(groups), null, true] },
  };
}

export function createMatcher(step, nt, wordStudy, reviews = [], subsetReviews = [], reviewedTokens = new Map()) {
  const subsetByKey = new Map();
  for (const review of subsetReviews) {
    const subset = reviewedOccurrences(step, nt, wordStudy, review);
    if (!subset) throw new Error('Stale reviewed NT occurrences: ' + review.lemma);
    for (const key of subset.keys) subsetByKey.set(key, subset.result);
    for (const token of subset.selected) {
      if (token.ref && reviewedTokens.has(token.ref)) throw new Error('Overlapping reviewed NT occurrence: ' + token.ref);
      if (token.ref) reviewedTokens.set(token.ref, review.strong);
    }
  }
  const reviewedByKey = new Map(reviews.flatMap(review =>
    [review.pos, ...(review.alternatePos ?? [])].map(pos => [greekLexicalKey(review.lemma, pos), review])));
  const byUnified = new Map();
  const proven = new Map();
  for (const group of nt.byStrong.values()) {
    const relatedRows = step.byExtended.get(group.strong) ?? [];
    // Even a group which fails verification can prevent a confident claim
    // that a unified identity has a single compatible NT study bucket.
    const possibleIds = new Set(relatedRows.flatMap(row =>
      row.pos.map(pos => stepIdentity(step, row, pos)).filter(Boolean)));
    for (const unified of possibleIds) {
      collect(byUnified, unified, group);
    }
    if (group.forms.size !== 1 || wordStudy[group.strong]?.t !== group.count) continue;
    const [{ lemma, pos }] = group.forms.values();
    if (!lemma || pos === 'propernoun' || pos === 'unknown') continue;
    const identity = localIdentity(step, lemma, pos);
    if (!identity.unified || !identity.candidates.some(row => row.extended === group.strong)) continue;
    // A bucket with a conflicting TBESG identity or undocumented relation
    // cannot supply a trustworthy total, even when the headword agrees.
    if (relatedRows.some(row => stepIdentity(step, row, pos) !== identity.unified)) continue;
    proven.set(group.strong, [lemma.normalize('NFC'), identity.unified, group.count, verseExamples([group])]);
  }
  return (lemma, rawPos) => {
    const pos = greekLexicalPos(rawPos);
    const key = greekLexicalKey(lemma, pos);
    const subset = subsetByKey.get(key);
    if (subset) return subset;
    const exactIds = nt.byHead.get(key);
    if (pos === 'propernoun' || pos === 'unknown') {
      return { status: exactIds ? 'ambiguous' : 'unmatched' };
    }
    const identity = localIdentity(step, lemma, pos);
    const family = familyMatch(step, nt, wordStudy, byUnified, lemma, pos, reviewedByKey.get(key));
    if (family) return family;
    if (!identity.unified) {
      return greekOfMatch(step, nt, wordStudy, lemma, pos, exactIds) ??
        { status: exactIds ? 'ambiguous' : identity.status };
    }
    const groups = byUnified.get(identity.unified) ?? [];
    if (!groups.length) return { status: exactIds ? 'ambiguous' : 'unmatched' };
    const [group] = groups;
    const target = proven.get(group.strong);
    if (groups.length !== 1 || !target || (exactIds && (exactIds.size !== 1 || !exactIds.has(group.strong))) ||
        !group.forms.has(greekLexicalKey(target[0], pos))) return { status: 'ambiguous' };
    // An LXX spelling alias that resolves via the single-bucket path
    // must still use the same complete NT study as the canonical headword.
    const canonicalFamily = familyMatch(step, nt, wordStudy, byUnified, target[0], pos,
      reviewedByKey.get(greekLexicalKey(target[0], pos)));
    return canonicalFamily ?? { status: 'matched', strong: group.strong, target };
  };
}

/** TBESG's short gloss for a word. MACULA gives some words the number of another (πατήρ G3692),
 * so the spelling must agree, or be a form of the same word (βουλεύομαι, βουλεύω). */
const isVerb = lemma => /(?:ω|μι|μαι)$/u.test(lemma);
function sameWord(a, b) {
  return a.slice(0, 4) === b.slice(0, 4) && Math.abs(a.length - b.length) <= 4 && isVerb(a) === isVerb(b);
}
function shortGlosses(text, byHand, tokens) {
  // One spelling under several numbers: there the number's own gloss tells the rows apart.
  const numbers = new Map();
  for (const { lemma, strong } of tokens) {
    if (!lemma || !strong) continue;
    if (!numbers.has(lemma)) numbers.set(lemma, new Set());
    numbers.get(lemma).add(normalizeStrong(strong));
  }
  const rows = new Map();
  for (const row of [...buildLexicon(text).values()].flat()) collect(rows, normalizeStrong(row.e), row);
  const index = buildLexicon(text);
  return (strong, lemma) => {
    const known = rows.get(strong) ?? [];
    const spelled = index.get(foldedLemma(lemma)) ?? [];
    const row = known.find(item => item.lemma === accentedGreekLemma(lemma)) ??
      known.find(item => spelled.some(other => other.lemma === item.lemma)) ??
      (numbers.get(lemma)?.size > 1 ? known[0] : spelled[0]) ??
      known.find(item => sameWord(foldedLemma(item.lemma), foldedLemma(lemma)));
    const key = lemma.normalize('NFC');
    return byHand[`G${strong} ${key}`] ?? byHand[key] ?? row?.gloss.split(': ')[0].trim() ?? '';
  };
}

async function main() {
  const read = path => readFileSync(path, 'utf8');
  const fromRepo = path => read(join(REPO_ROOT, path));
  const writeJson = (path, data) => writeFileSync(join(REPO_ROOT, path), JSON.stringify(data) + '\n');
  const stepText = read(await fetchPinned('step-tbesg', stepPath));
  const step = parseStepLexicon(stepText);
  const wordStudy = JSON.parse(fromRepo('public/wordstudy/gnt.json'));
  if (!wordStudy.meta.sources.some(source => source.rev === REVISIONS['macula-greek'].rev)) {
    throw new Error('NT word-study revision differs from the pinned MACULA source');
  }
  const tokens = [];
  for (let i = 0; i < GNT_BOOKS.length; i += 4) {
    const sources = await Promise.all(GNT_BOOKS.slice(i, i + 4).map(async book => ({
      book,
      path: await fetchPinned('macula-greek', 'SBLGNT/lowfat/' + book.file),
    })));
    for (const { book, path } of sources) {
      const document = new DOMParser().parseFromString(read(path), 'application/xml');
      for (const [, word] of lowfatWordEntries(document)) {
        const ref = parseLowfatRef(word.getAttribute('ref'));
        if (!ref || !word.textContent?.trim()) continue;
        tokens.push({
          lemma: word.getAttribute('lemma'),
          strong: word.getAttribute('strong'),
          pos: grcPosOf(word),
          morphology: word.getAttribute('morph') ?? '',
          surface: word.textContent.trim(),
          ref: word.getAttribute('ref'),
          gloss: word.getAttribute('gloss')?.trim().replace(/\s+/gu, ' '),
          bookNum: book.num,
          chapter: ref.chapter,
          verse: ref.verse,
        });
      }
      globalThis.gc?.();
    }
  }
  const reviews = JSON.parse(fromRepo('scripts/generate/lxx-reviewed-families.json'));
  const subsetReviews = JSON.parse(fromRepo('scripts/generate/lxx-reviewed-occurrences.json'));
  const reviewedTokens = new Map();
  const match = createMatcher(step, createNtIndex(tokens), wordStudy.strongs, reviews, subsetReviews, reviewedTokens);
  for (const review of reviews) {
    const result = match(review.lemma, review.pos);
    if (result.status !== 'matched' || Object.keys(review.forms ?? {}).some(id => !result.target[4]?.includes(id)) ||
        (review.alternatePos ?? []).some(pos => match(review.lemma, pos).strong !== result.strong)) {
      throw new Error('Stale reviewed lexical family: ' + review.lemma);
    }
  }
  const resolutions = new Map();
  const matches = {};
  const targets = {};
  const books = {};
  const unlinked = new Map();
  const lxx = new Map();
  const glossary = JSON.parse(fromRepo('src/io/lxx-glosses/corpus.json'));
  for (const { work, annotations, bookNum, swetePath } of LXX_WORKS) {
    if (!annotations) continue;
    const book = LXX_BOOKS.find(item => item.num === bookNum);
    const morph = LxxMorphologySchema.parse(JSON.parse(fromRepo('public/lxx-morph/' + work + '.json')));
    if (morph.work !== work) throw new Error('Wrong morphology work for ' + work);
    const xml = read(join(REPO_ROOT, swetePath));
    const chapters = sweteDocumentToChapters(new DOMParser().parseFromString(xml, 'application/xml'), book, morph);
    const types = new Map();
    const lemmas = new Set();
    const seenTargets = new Set();
    const counts = { words: 0, annotated: 0, glossed: 0, matched: 0, ambiguous: 0, unmatched: 0, lowConfidence: 0 };
    const bracketedVerses = {};
    for (const chapter of chapters) for (const verse of chapter.verses) {
      const display = verse.editionText.text;
      const chunks = display.split(' ');
      const markedWordIndices = new Set();
      for (const [index, chunk] of chunks.entries()) {
        if (!lxxWordParts(chunk)) continue;
        counts.words++;
        if (/[[\]]/u.test(chunk)) markedWordIndices.add(index + 1);
      }
      const bracketed = { words: markedWordIndices.size, annotated: 0, glossed: 0, matched: 0 };
      if (/[[\]]/u.test(display)) {
        bracketedVerses[`${chapter.chapterLabel ?? chapter.chapter}:${verse.editionText.label}`] = bracketed;
      }
      for (const token of verse.tokens) {
        counts.annotated++;
        const marked = markedWordIndices.has(token.wordIndex);
        if (marked) bracketed.annotated++;
        lemmas.add(accentedGreekLemma(token.lemma));
        const key = greekLexicalKey(token.lemma, token.pos);
        if (token.lxxAnnotation.confidence === 'low') {
          counts.lowConfidence++;
          if (!types.has(key)) types.set(key, 'lowConfidence');
          continue;
        }
        if (glossary[key]) {
          counts.glossed++;
          if (marked) bracketed.glossed++;
        }
        if (!resolutions.has(key)) resolutions.set(key, match(token.lemma, token.pos));
        const result = resolutions.get(key);
        counts[result.status]++;
        collectLxxLexicon(lxx, { token, work, strong: result.strong, gloss: glossary[key], status: result.status });
        types.set(key, result.status);
        if (result.status !== 'matched') {
          if (!unlinked.has(key)) unlinked.set(key, { lemma: token.lemma, pos: greekLexicalPos(token.pos),
            status: result.status, total: 0, books: {} });
          const row = unlinked.get(key);
          row.total++;
          row.books[work] = (row.books[work] ?? 0) + 1;
        }
        if (result.status === 'matched') {
          if (marked) bracketed.matched++;
          matches[key] = result.strong;
          targets[result.strong] = result.target;
          seenTargets.add(result.strong);
        }
      }
    }
    const typeCounts = { matched: 0, ambiguous: 0, unmatched: 0, lowConfidence: 0 };
    for (const status of types.values()) typeCounts[status]++;
    books[work] = { book: book.name, counts, distinctLemmas: lemmas.size, types: typeCounts, ntLexemes: seenTargets.size, bracketedVerses };
    console.log(book.name, JSON.stringify(books[work]));
  }
  const lexicon = buildCombinedLexicon({ tokens, targets, lxx, wordStudy, reviewedTokens, 
    shortGloss: shortGlosses(stepText, JSON.parse(fromRepo('scripts/generate/nt-short-glosses.json')), tokens) });
  const revisions = {};
  for (const [kind, entries] of Object.entries(lexicon)) {
    const json = '{\n' + Object.entries(entries).map(([id, row]) => '  ' + JSON.stringify(id) + ':' + JSON.stringify(row)).join(',\n') + '\n}\n';
    writeFileSync(join(REPO_ROOT, `public/wordstudy/greek-lexicon-v1-${kind}.json`), json);
    revisions[kind] = createHash('sha256').update(json).digest('hex').slice(0, 16);
    console.log('Combined Greek lexicon', kind, Object.keys(entries).length);
  }
  writeJson('src/io/greekLexiconRevision.json', revisions);
  writeJson('src/io/lxxCrosswalkData.json', { matches: sortRecord(matches), targets: sortRecord(targets) });
  writeJson('docs/verification/lxx-crosswalk-coverage.json', books);
  const ranked = [...unlinked.values()].sort((a, b) => b.total - a.total ||
    (a.lemma < b.lemma ? -1 : a.lemma > b.lemma ? 1 : a.pos < b.pos ? -1 : a.pos > b.pos ? 1 : 0));
  writeFileSync(join(REPO_ROOT, 'docs/verification/lxx-unlinked-lemmas.json'),
    '[\n' + ranked.map(row => '  ' + JSON.stringify(row)).join(',\n') + '\n]\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
