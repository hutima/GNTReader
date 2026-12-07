// Match lexical identities using pinned TBESG, Swete/Rahlfs, and MACULA.
// English glosses play no part in identity resolution.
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
    const parts = (morph ?? '').split(/\s*[/+]\s*(?=[A-Z]:)/u).map(part =>
      positions[/^G:([A-Z]+)(?:-|$)/u.exec(part)?.[1]]);
    const row = {
      extended: normalizeStrong(extended), disambiguated, unified, relation,
      pos: parts.every(Boolean) ? parts : [],
      single: headword.test(head),
    };
    collect(byExtended, row.extended, row);
    collect(byDisambiguated, disambiguated, row);
    // Recognizable components of compound/alternate labels can block a match.
    // They cannot establish identity on their own.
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

function localIdentity(index, lemma, pos) {
  const exact = (index.byHead.get(foldedLemma(lemma)) ?? [])
    .filter(head => head.lemma === accentedGreekLemma(lemma))
    .map(head => head.row);
  const candidates = exact.filter(row => !row.pos.length || row.pos.includes(pos));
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
      strong, forms: new Map(), count: 0, refs: new Map(),
    });
    const group = byStrong.get(strong);
    group.forms.set(key, { lemma: token.lemma, pos });
    group.count++;
    const ref = [token.bookNum, token.chapter, token.verse];
    // One example per NT book first, then fill from other verses if needed.
    if (!group.refs.has(token.bookNum)) group.refs.set(token.bookNum, []);
    const examples = group.refs.get(token.bookNum);
    if (examples.length < 3 && !examples.some(([, chapter, verse]) =>
      chapter === token.chapter && verse === token.verse)) examples.push(ref);
  }
  return { byStrong, byHead };
}

export function createMatcher(step, nt, wordStudy) {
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
    const refs = [...group.refs.values()];
    const examples = [];
    for (let i = 0; i < 3 && examples.length < 3; i++) {
      for (const verses of refs) {
        if (verses[i]) examples.push(verses[i]);
        if (examples.length === 3) break;
      }
    }
    proven.set(group.strong, [lemma.normalize('NFC'), identity.unified, group.count, examples]);
  }
  return (lemma, rawPos) => {
    const pos = greekLexicalPos(rawPos);
    const exactIds = nt.byHead.get(greekLexicalKey(lemma, pos));
    if (pos === 'propernoun' || pos === 'unknown') {
      return { status: exactIds ? 'ambiguous' : 'unmatched' };
    }
    const identity = localIdentity(step, lemma, pos);
    if (!identity.unified) return { status: exactIds ? 'ambiguous' : identity.status };
    const groups = byUnified.get(identity.unified) ?? [];
    if (!groups.length) return { status: exactIds ? 'ambiguous' : 'unmatched' };
    const [group] = groups;
    const target = proven.get(group.strong);
    if (groups.length !== 1 || !target || (exactIds && (exactIds.size !== 1 || !exactIds.has(group.strong))) ||
        !group.forms.has(greekLexicalKey(target[0], pos))) return { status: 'ambiguous' };
    return { status: 'matched', strong: group.strong, target };
  };
}

async function main() {
  const read = path => readFileSync(path, 'utf8');
  const fromRepo = path => read(join(REPO_ROOT, path));
  const writeJson = (path, data) => writeFileSync(join(REPO_ROOT, path), JSON.stringify(data) + '\n');
  const step = parseStepLexicon(read(await fetchPinned('step-tbesg', stepPath)));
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
          bookNum: book.num,
          chapter: ref.chapter,
          verse: ref.verse,
        });
      }
      globalThis.gc?.();
    }
  }
  const match = createMatcher(step, createNtIndex(tokens), wordStudy.strongs);
  const resolutions = new Map();
  const matches = {};
  const targets = {};
  const books = {};
  for (const { work, annotations, bookNum } of LXX_WORKS) {
    if (!annotations) continue;
    const book = LXX_BOOKS.find(item => item.num === bookNum);
    const morph = LxxMorphologySchema.parse(JSON.parse(fromRepo('public/lxx-morph/' + work + '.json')));
    if (morph.work !== work) throw new Error('Wrong morphology work for ' + work);
    const glossary = JSON.parse(fromRepo('src/io/lxx-glosses/' + work + '.json'));
    const filename = 'tlg0527.tlg' + work + '.1st1K-grc1.xml';
    const xml = read(await fetchPinned('swete', 'data/tlg0527/tlg' + work + '/' + filename));
    const chapters = sweteDocumentToChapters(new DOMParser().parseFromString(xml, 'application/xml'), book, morph);
    const types = new Map();
    const lemmas = new Set();
    const seenTargets = new Set();
    const counts = { words: 0, annotated: 0, glossed: 0, matched: 0, ambiguous: 0, unmatched: 0, lowConfidence: 0 };
    for (const chapter of chapters) for (const verse of chapter.verses) {
      counts.words += (verse.editionText.display ?? verse.editionText.text).split(' ')
        .filter(word => lxxWordParts(word)).length;
      for (const token of verse.tokens) {
        counts.annotated++;
        lemmas.add(accentedGreekLemma(token.lemma));
        const key = greekLexicalKey(token.lemma, token.pos);
        if (token.lxxAnnotation.confidence === 'low') {
          counts.lowConfidence++;
          if (!types.has(key)) types.set(key, 'lowConfidence');
          continue;
        }
        if (glossary[key]) counts.glossed++;
        if (!resolutions.has(key)) resolutions.set(key, match(token.lemma, token.pos));
        const result = resolutions.get(key);
        counts[result.status]++;
        types.set(key, result.status);
        if (result.status === 'matched') {
          matches[key] = result.strong;
          targets[result.strong] = result.target;
          seenTargets.add(result.strong);
        }
      }
    }
    const typeCounts = { matched: 0, ambiguous: 0, unmatched: 0, lowConfidence: 0 };
    for (const status of types.values()) typeCounts[status]++;
    books[work] = { book: book.name, counts, distinctLemmas: lemmas.size, types: typeCounts, ntLexemes: seenTargets.size };
    console.log(book.name, JSON.stringify(books[work]));
  }
  writeJson('src/io/lxxCrosswalkData.json', { matches: sortRecord(matches), targets: sortRecord(targets) });
  writeJson('docs/verification/lxx-crosswalk-coverage.json', books);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
