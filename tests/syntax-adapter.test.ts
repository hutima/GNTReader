import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bookInfo } from '@/io/books';
import { greekXmlToChapters } from '@/io/lowfat';

/**
 * The adapter reads a light slice of the MACULA `<wg>` tree: each token gets a
 * grammatical role and its innermost clause id (ADR-0001 amendment).
 */
const xml = readFileSync(join(__dirname, '..', 'public', 'fixtures', 'gnt', 'john-1.xml'), 'utf8');
const chapters = greekXmlToChapters(xml, { sourceId: 'test', book: bookInfo('gnt', 4)! });
const tokens = chapters.flatMap((c) => c.verses.flatMap((v) => v.tokens));

describe('lowfat syntax read', () => {
  it('annotates tokens with grammatical role and clause', () => {
    const roled = tokens.filter((t) => t.syntax?.role);
    expect(roled.length).toBeGreaterThan(0);
    const roles = new Set(roled.map((t) => t.syntax!.role));
    // John 1:1 alone carries subject, verb and predicate roles.
    expect(roles.has('v')).toBe(true);
    expect(roles.has('s')).toBe(true);
    expect(tokens.some((t) => t.syntax?.clauseId)).toBe(true);
    expect(tokens.some((t) => t.syntax?.clauseRule)).toBe(true);
  });

  it('gives clause-mates the same clause id', () => {
    const counts = new Map<string, number>();
    for (const t of tokens) {
      const id = t.syntax?.clauseId;
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    // At least one clause groups multiple words.
    expect([...counts.values()].some((n) => n > 1)).toBe(true);
  });

  const read = (body: string) =>
    greekXmlToChapters(
      `<book><chapter><sentence>${body}</sentence></chapter></book>`,
      { sourceId: 'test', book: bookInfo('gnt', 4)! },
    ).flatMap((c) => c.verses.flatMap((v) => v.tokens));
  const w = (n: number, text: string, attrs = '') =>
    `<w ref="JHN 1:1!${n}" xml:id="n${n}" ${attrs}>${text}</w>`;
  const ptcp = (c = 'nominative') => `class="verb" mood="participle" case="${c}"`;
  const finite = 'class="verb" mood="indicative" role="v"';

  it('keeps a clause that opens with another clause apart from it', () => {
    const [a, b, c] = read(
      `<wg class="cl" rule="ADV-V-O"><wg class="cl" role="adv" rule="V-O">${w(1, 'κρατήσας', `${ptcp()} role="v"`)}${w(2, 'χεῖρα', 'role="o"')}</wg>${w(3, 'λέγει', finite)}</wg>`,
    );
    expect(a!.syntax!.clauseId).toBe(b!.syntax!.clauseId);
    expect(c!.syntax!.clauseId).not.toBe(a!.syntax!.clauseId);
    expect(a!.syntax!.participle).toEqual({ use: 'adverbial' });
  });

  it('reads what a participle does from the groups above its clause', () => {
    const noun = read(
      `<wg class="cl" rule="S-V"><wg class="cl" role="s" rule="DetCL">${w(1, 'ὁ')}<wg class="cl" rule="V-ADV">${w(2, 'πιστεύων', `${ptcp()} role="v"`)}${w(3, 'νῦν', 'role="adv"')}</wg></wg>${w(4, 'ἔχει', finite)}</wg>`,
    );
    expect(noun[1]!.syntax!.participle).toEqual({ use: 'noun', role: 's' });
    const absolute = read(
      `<wg class="cl" rule="ADV-V"><wg class="cl" role="adv" rule="S-V">${w(1, 'αὐτοῦ', 'case="genitive" role="s"')}${w(2, 'λαλοῦντος', `${ptcp('genitive')} role="v"`)}</wg>${w(3, 'ἦλθεν', finite)}</wg>`,
    );
    expect(absolute[1]!.syntax!.participle).toEqual({ use: 'genitive-absolute' });
    const oneWord = read(
      `<wg class="cl" rule="ADV-V">${w(1, 'ἀκούσας', `${ptcp()} role="v" rule="v2cl"`)}${w(2, 'ἐταράχθη', finite)}</wg>`,
    );
    expect(oneWord[0]!.syntax).toMatchObject({ role: 'adv', participle: { use: 'adverbial' } });
    expect(oneWord[1]!.syntax!.participle).toBeUndefined();
  });

  it('says whom a pronoun refers to, through other pronouns, and nothing for other words', () => {
    const out = read(
      `<wg class="cl">${w(1, 'Παύλου', 'class="noun" lemma="Παῦλος" gloss="of Paul"')}${w(2, 'Σιλᾶν', 'class="noun" lemma="Σιλᾶς" gloss="Silas"')}`
      + `${w(3, 'ἡμεῖς', 'class="pron" referent="n1 n2"')}${w(4, 'ἡμῖν', 'class="pron" referent="n3"')}${w(5, 'ὁ', 'class="det" referent="n1"')}`
      + `${w(6, 'τοῦτο', 'class="pron" referent="n5"')}${w(7, 'ἐμός', 'class="adj" type="possessive" referent="n1"')}${w(8, 'αὐτός', 'class="pron" referent="n1 n9"')}${w(9, 'ἔχει', finite)}</wg>`,
    ).map((t) => t.refersTo);
    const both = [{ word: 'n1', text: 'Παῦλος', gloss: 'Paul', ref: '1:1' }, { word: 'n2', text: 'Σιλᾶς', gloss: 'Silas', ref: '1:1' }];
    expect(out).toEqual([undefined, undefined, both, both, undefined, undefined, both.slice(0, 1), undefined, undefined]);
    expect(read(`<wg class="cl">${w(1, 'Παῦλος', 'class="noun"')}${w(2, 'αὐτός', 'class="pron" referent="n1 gone"')}</wg>`)[1]!.refersTo).toBeUndefined();
  });

  it('gives the words of a sentence one id and its range, across verses', () => {
    const word = (verse: number, n: number) => `<w ref="HEB 1:${verse}!${n}" xml:id="n${verse}${n}">α</w>`;
    const out = greekXmlToChapters(
      `<book><sentence><wg>${word(4, 1)}<wg class="cl">${word(1, 1)}</wg></wg></sentence><sentence>${word(5, 1)}</sentence></book>`,
      { sourceId: 'test', book: bookInfo('gnt', 19)! },
    ).flatMap((c) => c.verses.flatMap((v) => v.tokens));
    expect(out.map((t) => [t.syntax!.sentence!.id, t.syntax!.sentence!.range])).toEqual([
      ['n11', '1:1–4'], ['n11', '1:1–4'], ['n51', '1:5'],
    ]);
  });

  it('numbers clauses, keeps joining words with them and finds a shared subject', () => {
    const out = read(
      `<wg class="cl" rule="CLaCL"><wg class="cl" rule="ADV-S-V">`
      + `<wg class="cl" role="adv" rule="V-O">${w(1, 'λαλήσας', `${ptcp()} role="v" subjref="n3"`)}${w(4, 'λόγον', 'role="o"')}</wg>`
      + `<wg class="np" role="s">${w(2, 'ὁ', 'class="det"')}${w(3, 'θεὸς', 'class="noun" head="true"')}</wg>`
      + `${w(5, 'ἐλάλησεν', `${finite} subjref="n3"`)}</wg>`
      + `${w(6, 'καὶ', 'class="conj"')}<wg class="cl" rule="S-V">${w(7, 'ὃς', 'class="pron" role="s" referent="n4"')}${w(8, 'ἦλθεν', finite)}</wg></wg>`,
    ).map((t) => t.syntax!.sentence!);
    expect(out.map((s) => s.clause)).toEqual([1, 2, 2, 1, 2, 3, 3, 3]);
    expect(out.map((s) => s.subject!.text)).toEqual(['θεὸς', 'θεὸς', 'θεὸς', 'θεὸς', 'θεὸς', 'λόγον', 'λόγον', 'λόγον']);
    expect(out.map((s) => `${s.opens ? '[' : ''}${s.closes ? ']' : ''}`)).toEqual(['[', '[', '', ']', ']', '[', '', ']']);
  });

  it('shows a subject named in an earlier sentence by the word that stands for it', () => {
    const out = read(
      `<wg class="cl" rule="V-O">${w(1, 'λέγω', finite)}${w(2, 'ἁγίοις', 'class="adj" lemma="ἅγιος" role="o"')}</wg></sentence><sentence>`
      + `<wg class="cl" rule="S-ADV-V"><wg class="np" role="s" rule="AdvpNp">${w(3, 'καὶ', 'class="adv"')}${w(4, 'ὑμεῖς', 'class="pron" referent="n2"')}</wg>`
      + `<wg class="cl" role="adv" rule="V-O">${w(5, 'ἀκούσαντες', `${ptcp()} role="v" subjref="n2"`)}${w(6, 'λόγον', 'role="o"')}</wg>`
      + `${w(7, 'ἐσφραγίσθητε', finite)}</wg></sentence><sentence><wg class="cl" rule="V">${w(8, 'ἔχετε', `${finite} subjref="n2"`)}</wg>`,
    );
    for (const t of out.slice(2, 7)) expect(t.syntax!.sentence!.subject).toEqual({ id: 'n2', word: 'n4', text: 'ὑμεῖς', ref: '1:1' });
    expect(out[7]!.syntax!.sentence!.subject).toEqual({ id: 'n2', word: 'n2', text: 'ἅγιος', ref: '1:1' });
  });
});
