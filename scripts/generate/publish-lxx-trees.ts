// Publish the Swete trees as one compact JSON file per book, with the reader's glosses.
// Run from the repository root: node --import tsx scripts/generate/publish-lxx-trees.ts
// ScriptureDiagrammer expands these files back to Lowfat XML (src/io/sweteExpand.ts there).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import type { ReadingToken, ReadingVerse } from '../../src/domain/schema';
import { sweteXmlToChapters } from '../../src/io/lxx';
import { LXX_BOOKS, LXX_SOURCE, LXX_WORKS } from '../../src/io/lxxBooks';
import { lxxContextTokens } from '../../src/io/lxxContextGlosses';
import { ntLexemeForLxxToken } from '../../src/io/lxxCrosswalk';
import { inlineLxxGlossForToken, inlineLxxProvisionalGlossForToken } from '../../src/io/lxxGlosses';
import { LXX_MANIFEST } from '../../src/io/lxxManifest';
import { lxxMorphGlosses } from '../../src/io/lxxMorphGloss';
import { lxxWordParts } from '../../src/io/lxxMorphology';
import { stripLxxEditorialMarks } from '../../src/ui/lxxEditorial';

globalThis.DOMParser = DOMParser as unknown as typeof globalThis.DOMParser;

const src = '.generate-cache/lxx-syntax/qc-tools/v122/trees/lowfat';
const dest = 'public/lxx-trees';
const credits = 'https://github.com/hutima/GNTReader/blob/main/docs/data-sources-and-licenses.md';
const MORPH = ['class', 'type', 'case', 'gender', 'number', 'person', 'tense', 'voice', 'mood'];
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

interface Reading { ref: string; surface: string; punct: string; gloss: string; strong: string; provisional: boolean }

/** A verse's words as the reader shows them. The token and gloss choices mirror VerseView and TokenSpan. */
function verseWords(verse: ReadingVerse, chapterLabel: string): Reading[] {
  const label = verse.editionText!.label;
  const display = verse.editionText!.display ?? verse.editionText!.text;
  const marker = /^[0-9⁰¹²³⁴⁵⁶⁷⁸⁹]+(?=\s|\p{Script=Greek})/u.exec(display)?.[0];
  const markerLength = marker?.normalize('NFKC') === label ? marker.length : 0;
  const tokens = new Map([...lxxContextTokens(verse, display), ...verse.tokens].map((t) => [t.wordIndex, t]));
  const formGlosses = lxxMorphGlosses(verse.tokens);
  const out: Reading[] = [];
  let prevChunk = '';
  display.split(' ').forEach((sourceChunk, index) => {
    const chunk = stripLxxEditorialMarks(index === 0 ? sourceChunk.slice(markerLength) : sourceChunk);
    if (!chunk) return;
    const parts = lxxWordParts(chunk);
    let token: ReadingToken | undefined = tokens.get(index + 1);
    const sentenceStart = /[.·;:?!]$/u.test(prevChunk.replace(/[[\]»”’'")]*$/u, ''));
    prevChunk = chunk;
    if (!parts) return;
    // The reader treats an untagged capitalised word inside a sentence as a proper noun.
    if (!token && index > 0 && !sentenceStart && parts.word.length >= 2 && /^\p{Lu}/u.test(parts.word)) {
      token = {
        sourceId: LXX_SOURCE, bookNum: verse.bookNum, wordIndex: index + 1, surface: parts.word,
        lemma: `${/^[῾ʽ‘]/u.test(parts.before) ? '῾' : ''}${parts.word}`, pos: 'propernoun',
        lxxAnnotation: { parsing: '', confidence: 'low', verseLabel: label },
      } as ReadingToken;
    }
    let gloss = '';
    let strong = '';
    let provisional = false;
    if (token) {
      const form = token.lxxContextGloss ? undefined : formGlosses.get(index + 1);
      provisional = !token.lxxContextGloss && token.lxxAnnotation?.confidence === 'low';
      gloss = token.lxxContextGloss?.gloss
        ?? (provisional ? form ?? inlineLxxProvisionalGlossForToken(token) : undefined)
        ?? (token.lxxAnnotation ? form ?? inlineLxxGlossForToken(token) : undefined)
        ?? '';
      strong = ntLexemeForLxxToken(token)?.strong ?? '';
    }
    out.push({
      ref: chapterLabel ? `${chapterLabel}:${label}` : label,
      surface: parts.word,
      punct: parts.after.replace(/[^.,;:!?\u00b7\u0387\u037e»”\u2014]/gu, ''),
      gloss, strong, provisional,
    });
  });
  return out;
}

/** Interns rows and returns their index. */
function table<T>() {
  const rows: T[] = [];
  const ids = new Map<string, number>();
  return {
    rows,
    id(row: T) {
      const key = JSON.stringify(row);
      let id = ids.get(key);
      if (id === undefined) {
        id = rows.push(row) - 1;
        ids.set(key, id);
      }
      return id;
    },
  };
}

const elements = (el: Element) => Array.from(el.childNodes).filter((n) => n.nodeType === 1) as Element[];
const attrs = (el: Element) => Array.from(el.attributes, (a) => `${a.name}=${a.value}`);
/** Order-independent form of an element, for the round-trip check. */
const canonical = (tag: string, list: string[], body: string) => `<${tag} ${[...list].sort().join(' ')}>${body}</${tag}>`;
const ofXml = (el: Element): string => canonical(el.tagName, attrs(el),
  elements(el).length ? elements(el).map(ofXml).join('') : el.textContent ?? '');
const trim = (parts: string[]) => parts.join('|').replace(/\|+$/u, '');

const books: object[] = [];
let total = 0;
let largest = { code: '', size: 0 };
let words = 0;
let sentencesChecked = 0;
for (const { work, name, abbr, reader } of LXX_MANIFEST) {
  const source = work && join(src, `${work}.xml`);
  if (!reader || !work || !source || !existsSync(source)) continue;
  const lxx = LXX_WORKS.find((w) => w.work === work)!;
  const chapters = sweteXmlToChapters(
    readFileSync(lxx.swetePath, 'utf8'),
    LXX_BOOKS.find((b) => b.num === lxx.bookNum)!,
    lxx.annotations ? readJson(`public/lxx-morph/${work}.json`) : undefined,
    lxx.annotations ? readJson(`public/lxx-syntax/${work}.json`) : undefined,
  );
  const readings = chapters.flatMap((c) => c.verses.flatMap((v) => verseWords(v, c.chapterLabel!)));

  const doc = new DOMParser().parseFromString(readFileSync(source, 'utf8'), 'application/xml') as unknown as Document;
  const sentences = Array.from(doc.getElementsByTagName('sentence'));
  // Positional ids give the reading order; match it to the reader's words one to one.
  const treeWords = sentences.flatMap((s) => Array.from(s.getElementsByTagName('w')))
    .sort((a, b) => (a.getAttribute('n')! < b.getAttribute('n')! ? -1 : 1));
  const differences = treeWords.length !== readings.length ? [`${treeWords.length} tree words, ${readings.length} reader words`] : [];
  const byId = new Map<string, Reading>();
  treeWords.forEach((w, i) => {
    const reading = readings[i];
    if (reading?.surface !== w.textContent) differences.push(`${w.getAttribute('n')} ${w.textContent} / ${reading?.surface}`);
    else byId.set(w.getAttribute('n')!, reading!);
  });
  if (differences.length) throw new Error(`${work}: tree and reader differ\n${differences.slice(0, 20).join('\n')}`);
  words += treeWords.length;

  // A lemma row carries the Strong's number when there is a certain one.
  const lemmas = table<string | [string, string]>();
  const morphs = table<string>();
  // "surface lemma morph gloss": the gloss may contain spaces; "?" after morph marks it provisional.
  const entries = table<string>();
  const labels = table<string>();
  const out = sentences.map((sentence, sentenceIndex) => {
    const fail = (what: string) => { throw new Error(`${work} sentence ${sentenceIndex + 1}: ${what}`); };
    const [p, root, extra] = elements(sentence);
    if (p?.tagName !== 'p' || !root || extra) fail('unexpected shape');
    const list = Array.from(sentence.getElementsByTagName('w'))
      .sort((a, b) => (a.getAttribute('n')! < b.getAttribute('n')! ? -1 : 1));
    const prefix = list[0]!.getAttribute('n')!.slice(0, -4);
    const number = prefix.slice(work.length);
    const ordinal = new Map(list.map((w, i) => {
      const n = w.getAttribute('n')!;
      if (n !== prefix + String(i + 1).padStart(4, '0')) fail(`word id ${n}`);
      return [n, i + 1];
    }));
    const refs: [number, string][] = [];
    const wordRows = list.map((w, i) => {
      const r = byId.get(w.getAttribute('n')!)!;
      if (refs.at(-1)?.[1] !== r.ref) refs.push([i, r.ref]);
      const lemma = w.getAttribute('lemma') ?? '';
      if (/\s/u.test(r.surface)) fail(`space in ${r.surface}`);
      const entry = [
        r.surface, lemmas.id(r.strong ? [lemma, r.strong] : lemma),
        `${morphs.id(trim(MORPH.map((k) => w.getAttribute(k) ?? '')))}${r.provisional ? '?' : ''}`,
        ...(r.gloss ? [r.gloss] : []),
      ].join(' ');
      return { id: entries.id(entry), punct: r.punct };
    });
    let previous = 0;
    let previousGroup = 0;
    const node = (el: Element): unknown => {
      const head = el.getAttribute('head');
      if (head && head !== 'true') fail(`head ${head}`);
      const label = labels.id(trim([
        el.tagName === 'w' ? '' : el.getAttribute('class') ?? '', el.getAttribute('rule') ?? '',
        el.getAttribute('role') ?? '', head ? '1' : '',
      ]));
      if (el.tagName === 'w') {
        const at = ordinal.get(el.getAttribute('n')!)!;
        const next = at === previous + 1;
        previous = at;
        return next ? label : `${label}:${at}`;
      }
      const n = el.getAttribute('n');
      const match = n ? new RegExp(`^${prefix}g(\\d{4})$`, 'u').exec(n) : null;
      if (n && !match) fail(`group id ${n}`);
      const g = match ? Number(match[1]) : 0;
      const key = g === previousGroup + 1 ? label : `${label}:${g}`;
      if (g) previousGroup = g;
      // "(key child child)"; a space only between two adjacent numbers.
      return `(${[key, ...elements(el).map(node)].join(' ').replace(/ (?=\()|(?<=\)) /gu, '')})`;
    };
    const tree = node(root!);
    const milestones = elements(p!).map((m) => {
      const ref = m.textContent!;
      if (m.tagName !== 'milestone' || m.getAttribute('unit') !== 'verse' || m.getAttribute('id') !== `${work}.${ref}`) fail(`milestone ${ref}`);
      return ref;
    });
    const derived = refs.map(([, ref]) => ref);
    const same = milestones.join('\n') === derived.join('\n');
    return [
      Number(number), wordRows, tree,
      refs.length === 1 ? refs[0]![1] : refs,
      ...(same ? [] : [milestones]),
    ] as const;
  });

  const uses = new Array<number>(entries.rows.length).fill(0);
  for (const sentence of out) for (const { id } of sentence[1]) uses[id]!++;
  const order = uses.map((_, i) => i).sort((a, b) => uses[b]! - uses[a]! || a - b);
  const rank = new Array<number>(order.length);
  order.forEach((old, i) => { rank[old] = i; });
  // A word with punctuation after it is a string: its row number, then the mark.
  const packed = out.map(([number, rows, ...rest]) =>
    [number, rows.map(({ id, punct }) => (punct ? `${rank[id]}${punct}` : rank[id]!)), ...rest]);
  const book = { version: 1, work, name, credits, lemmas: lemmas.rows, morphs: morphs.rows, words: order.map((i) => entries.rows[i]!), labels: labels.rows, sentences: packed };
  const json = JSON.stringify(book);

  // Round trip: the JSON must give the same sentences as the XML.
  const back = JSON.parse(json) as typeof book;
  back.sentences.forEach((sentence, index) => {
    const [number, rows, tree, refs, explicit] = sentence as unknown as [number, (number | string)[], unknown, string | [number, string][], string[]?];
    const prefix = work + String(number).padStart(5, '0');
    const milestones = explicit ?? (typeof refs === 'string' ? [refs] : refs.map(([, ref]) => ref));
    let previous = 0;
    let previousGroup = 0;
    const parts = String(tree).match(/[()]|[^()\s]+/gu)!;
    let cursor = 0;
    const node = (): string => {
      const value = parts[cursor++]!;
      if (value !== '(') {
        const [label, given] = value.split(':').map(Number);
        const at = given ?? previous + 1;
        previous = at;
        const row = rows[at - 1]!;
        const [surface, lemma, morph] = back.words[Number.parseInt(String(row), 10)]!.split(' ');
        const [, , role, head] = back.labels[label!]!.split('|');
        const list = back.morphs[Number.parseInt(morph!, 10)]!.split('|').flatMap((v, i) => (v ? [`${MORPH[i]}=${v}`] : []));
        const pair = back.lemmas[Number(lemma)]!;
        const lemmaText = Array.isArray(pair) ? pair[0] : pair;
        return canonical('w', [...list, `n=${prefix}${String(at).padStart(4, '0')}`,
          ...(lemmaText ? [`lemma=${lemmaText}`] : []), ...(role ? [`role=${role}`] : []), ...(head ? ['head=true'] : [])], String(surface));
      }
      const [label, given] = parts[cursor++]!.split(':').map(Number);
      const n = given ?? previousGroup + 1;
      if (n) previousGroup = n;
      const [cls, rule, role, head] = back.labels[label!]!.split('|');
      const children: string[] = [];
      while (parts[cursor] !== ')') children.push(node());
      cursor++;
      return canonical('wg', [...(cls ? [`class=${cls}`] : []), ...(rule ? [`rule=${rule}`] : []), ...(role ? [`role=${role}`] : []),
        ...(head ? ['head=true'] : []), ...(n ? [`n=${prefix}g${String(n).padStart(4, '0')}`] : [])], children.join(''));
    };
    const p = canonical('p', [], milestones.map((ref) => canonical('milestone', ['unit=verse', `id=${work}.${ref}`], ref)).join(''));
    if (canonical('sentence', [], p + node()) !== ofXml(sentences[index]!)) {
      throw new Error(`${work} sentence ${index + 1}: the JSON does not give back the XML`);
    }
    sentencesChecked++;
  });

  mkdirSync(dest, { recursive: true });
  writeFileSync(join(dest, `${work}.json`), json);
  const size = Buffer.byteLength(json);
  total += size;
  if (size > largest.size) largest = { code: work, size };
  books.push({
    num: Number(work), code: work, name, abbr, chapters: chapters.length,
    chapterLabels: reader.chapterLabels, revision: createHash('sha256').update(json).digest('hex').slice(0, 12),
  });
}
if (books.length !== 57) throw new Error(`Expected 57 works, found ${books.length}`);
books.sort((a, b) => (a as { num: number }).num - (b as { num: number }).num);
writeFileSync(join(dest, 'index.json'), `${JSON.stringify({ version: 1, credits, books })}\n`);
console.log(`${books.length} works, ${words} words matched, ${sentencesChecked} sentences round-tripped`);
console.log(`total ${(total / 1e6).toFixed(1)} MB, largest ${largest.code} ${(largest.size / 1e6).toFixed(2)} MB`);
