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
});
