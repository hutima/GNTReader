/** List every unglossed Swete word in display order from the pinned corpus. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { DOMParser } from '@xmldom/xmldom';
import { greekLexicalKey } from '@/io/greekLexicalKey';
import { sweteDocumentToChapters } from '@/io/lxx';
import { lxxContextTokens } from '@/io/lxxContextGlosses';
import { LXX_BOOKS, LXX_WORKS } from '@/io/lxxBooks';
import { LxxMorphologySchema, lxxVerseFingerprint, lxxWordParts } from '@/io/lxxMorphology';
import { fetchPinned, REPO_ROOT } from './harness';

interface Witness {
  lemma: string;
  pos: string;
  gloss: string;
  reference: string;
}

function exactForm(word: string) {
  return word.toLowerCase().normalize('NFD')
    .replace(/\u0300/gu, '\u0301').replace(/ς/gu, 'σ').replace(/['’ʼ᾿]$/u, 'ʼ');
}

function foldedForm(word: string) {
  return exactForm(word).replace(/\p{M}/gu, '');
}

function collectWitnesses(chapters: ReturnType<typeof sweteDocumentToChapters>, glossary: Partial<Record<string, string>>) {
  const index = new Map<string, Map<string, Witness>>();
  for (const chapter of chapters) for (const verse of chapter.verses) for (const token of verse.tokens) {
    if (!token.lemma || !token.pos || token.lxxAnnotation?.confidence === 'low') continue;
    const key = greekLexicalKey(token.lemma, token.pos);
    const gloss = glossary[key]?.split(/[/;]/u, 1)[0]?.trim();
    if (!gloss) continue;
    const fold = foldedForm(token.surface);
    const witnesses = index.get(fold) ?? new Map<string, Witness>();
    const witnessKey = exactForm(token.surface) + '|' + key;
    if (!witnesses.has(witnessKey)) {
      witnesses.set(witnessKey, { lemma: token.lemma, pos: token.pos, gloss, reference: verse.ref });
    }
    index.set(fold, witnesses);
  }
  return index;
}

function describeWitnesses(
  witnesses: Map<string, Map<string, Witness>>,
  form: string,
) {
  const candidates = [...(witnesses.get(foldedForm(form)) ?? [])];
  const prefix = exactForm(form) + '|';
  const render = ([, { lemma, pos, gloss, reference }]: [string, Witness]) =>
    `${lemma} [${pos}] → ${gloss} (${reference})`;
  return [
    candidates.filter(([key]) => key.startsWith(prefix)).map(render).join(' | '),
    candidates.filter(([key]) => !key.startsWith(prefix)).map(render).join(' | '),
  ];
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { brenton: { type: 'string' }, review: { type: 'boolean' } },
  });
  const requested = new Set(positionals);
  const brenton = new Map<string, string>();
  if (values.brenton) {
    for (const line of readFileSync(values.brenton, 'utf8').split(/\r?\n/u)) {
      const row = /^([A-Z0-9]{3} \d+:\d+) (.+)$/u.exec(line);
      if (row) brenton.set(row[1]!, row[2]!);
    }
    if (brenton.size === 0) throw new Error('Expected a Brenton verse-per-line text file');
  }
  const works = LXX_WORKS.filter(({ annotations, work }) =>
    annotations && (!requested.size || requested.has(work)));
  if (requested.size && requested.size !== works.length) throw new Error('Unknown LXX work code');
  const comparisonColumns = values.brenton ? '\tBrenton candidate reference\tBrenton candidate verse' : '';
  const reviewColumns = values.review ?
    '\tform group\tgroup occurrences\traw fingerprint\texact Swete witnesses\tBrenton cue\tspelling-only candidates\tpossible joined form' : '';
  console.log('book\tverse\tposition\tword\tlemma\tpart of speech\treason\tcontext' + comparisonColumns + reviewColumns);
  const reviewRows: { form: string; fields: (string | number | undefined)[]; hints: string[] }[] = [];
  for (const { bookNum, work } of works) {
    const book = LXX_BOOKS.find(({ num }) => num === bookNum)!;
    const brentonCode = ({ '001': 'GEN', '027': 'PSA', '041': 'JON', '042': 'NAM', '043': 'HAB',
      '044': 'ZEP', '049': 'JER', '050': 'BAR' } as Record<string, string>)[work];
    const xml = await fetchPinned('swete', `data/tlg0527/tlg${work}/tlg0527.tlg${work}.1st1K-grc1.xml`);
    const document = new DOMParser().parseFromString(readFileSync(xml, 'utf8'), 'application/xml');
    const morph = LxxMorphologySchema.parse(JSON.parse(
      readFileSync(join(REPO_ROOT, 'public/lxx-morph', `${work}.json`), 'utf8')));
    const glossary = JSON.parse(readFileSync(join(REPO_ROOT, 'src/io/lxx-glosses', `${work}.json`), 'utf8')) as
      Partial<Record<string, string>>;
    const chapters = sweteDocumentToChapters(document as unknown as Document, book, morph);
    const witnesses = values.review ? collectWitnesses(chapters, glossary) : undefined;
    for (const chapter of chapters) {
      for (const verse of chapter.verses) {
        const text = verse.editionText?.display ?? verse.editionText?.text ?? '';
        const display = text.split(' ');
        const contextTokens = new Set(lxxContextTokens(verse, text).map(token => token.wordIndex));
        const brentonRef = `${brentonCode} ${chapter.chapterLabel ?? chapter.chapter}:${verse.editionText?.label}`;
        const candidate = brenton.get(brentonRef);
        const tokens = new Map(verse.tokens.map(token => [token.wordIndex, token]));
        for (const [index, chunk] of display.entries()) {
          const word = lxxWordParts(chunk);
          if (!word && !/\p{Script=Greek}/u.test(chunk)) continue;
          const token = tokens.get(index + 1);
          let reason: string;
          if (!word) reason = 'unrecognized Greek chunk';
          else if (!token && contextTokens.has(index + 1)) continue;
          else if (!token) reason = 'missing morphology';
          else if (token.lxxAnnotation?.confidence === 'low') reason = 'low-confidence morphology';
          else if (!token.lemma || !token.pos || !glossary[greekLexicalKey(token.lemma, token.pos)]?.split(/[/;]/u, 1)[0]?.trim()) {
            reason = 'missing dictionary gloss';
          } else continue;
          const context = display.slice(Math.max(0, index - 4), index + 5).join(' ');
          const fields = [book.name, verse.ref, index + 1, chunk, token?.lemma, token?.pos, reason, context];
          if (values.brenton) fields.push(candidate ? brentonRef : undefined, candidate);
          if (!witnesses) {
            console.log(fields.join('\t'));
            continue;
          }
          const form = word?.word ?? chunk;
          const [exact, spelling] = describeWitnesses(witnesses, form);
          const match = (exact && !exact.includes(' | ')) ?
            / → (?:to )?([a-z]+) \(/iu.exec(exact) : null;
          const cue = match?.[1];
          const brentonCue = cue && cue.length >= 5 &&
            candidate?.toLowerCase().match(/[a-z]+/gu)?.includes(cue.toLowerCase()) ? cue : '';
          const joined = [display[index - 1], display[index + 1]].flatMap((adjacent, side) => {
            const other = adjacent && lxxWordParts(adjacent)?.word;
            if (!word || !other) return [];
            const join = side === 0 ? other + form : form + other;
            return witnesses.has(foldedForm(join)) ? [join] : [];
          }).join(' | ');
          reviewRows.push({
            form: exactForm(form), fields,
            hints: [lxxVerseFingerprint(verse.editionText?.text ?? ''), exact, brentonCue, spelling, joined],
          });
        }
      }
    }
  }
  const frequencies = new Map<string, number>();
  for (const { form } of reviewRows) frequencies.set(form, (frequencies.get(form) ?? 0) + 1);
  const ranked = reviewRows.sort((a, b) =>
    frequencies.get(b.form)! - frequencies.get(a.form)! || (a.form < b.form ? -1 : a.form > b.form ? 1 : 0));
  for (const { form, fields, hints } of ranked) {
    console.log([...fields, form.normalize('NFC'), frequencies.get(form), ...hints].join('\t'));
  }
}

void main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
