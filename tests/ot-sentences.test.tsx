import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReadingVerse } from '@/domain/schema';
import { bookInfo } from '@/io/books';
import { greekXmlToChapters, hebrewXmlToChapters } from '@/io/lowfat';
import { sweteXmlToChapters } from '@/io/lxx';
import { LXX_BOOKS, LXX_WORKS } from '@/io/lxxBooks';
import { LxxMorphologySchema } from '@/io/lxxMorphology';
import { LxxSyntaxSchema } from '@/io/lxxSyntax';
import { VerseView } from '@/ui/VerseView';

const w = (n: number, sub: number, text: string, attrs: string, after = '') =>
  `<w ref="GEN 2:3!${n}" xml:id="o01002003${n}${sub}" lang="H" after="${after}" ${attrs}>${text}</w>`;
const hebrew = hebrewXmlToChapters(
  `<chapter><sentence><wg>${w(1, 1, 'וַ', 'class="cj"')}<wg class="cl" rule="V-S">${w(1, 2, 'יְבָרֶךְ', 'class="verb" role="v"', ' ')}`
  + `${w(2, 1, 'אֱלֹהִים', 'class="noun" role="s"', ' ')}</wg>${w(3, 1, 'וַ', 'class="cj"')}<wg class="cl" rule="V-PP">`
  + `${w(3, 2, 'יְקַדֵּשׁ', 'class="verb" role="v" subjref="0100200321"', ' ')}<wg class="pp" role="pp" rule="PrepCL">${w(4, 1, 'לַ', 'class="prep"')}`
  + `<wg class="cl" rule="V2CL">${w(4, 2, 'עֲשׂוֹת', 'class="verb" role="v" subjref="0100100111"', '׃')}</wg></wg></wg></wg></sentence></chapter>`,
  { sourceId: 'test', book: bookInfo('ot', 1)! },
)[0]!.verses[0]!;

const shown = (verses: ReadingVerse[], id: string, mode: 'original' | 'both' | 'gloss' = 'original') => {
  const token = verses.flatMap((v) => v.tokens).find((t) => t.id === id);
  return render(<>{verses.map((verse) => (
    <VerseView
      key={verse.id} verse={verse} mode={mode} selectedId={token?.id ?? null} selectedClauseId={null}
      selectedSentence={token?.syntax?.sentence} syntaxOn vocabOn={false} holdToSelect
      knownLexemes={new Set()} knownParses={new Set()} onMark={vi.fn()} onSelect={vi.fn()}
    />
  ))}</>).container;
};

describe('Hebrew sentences', () => {
  const places = hebrew.tokens.map((t) => t.syntax!.sentence!);

  it('keeps prefixes with the clause they introduce and follows subject links', () => {
    expect(places.map((s) => s.clause)).toEqual([1, 1, 1, 2, 2, 3, 3]);
    expect(places[3]!.subject).toMatchObject({ word: hebrew.tokens[2]!.id, text: 'אֱלֹהִים', ref: '2:3' });
    // A link to another chapter's file still tells which clauses share the subject.
    expect(places[6]!.subject).toEqual({ id: 'o0100100111' });
  });

  it('shades the other clauses without changing the text', () => {
    for (const mode of ['original', 'both', 'gloss'] as const) {
      expect(shown([hebrew], hebrew.tokens[4]!.id, mode).textContent).toBe(shown([hebrew], '', mode).textContent);
    }
    const root = shown([hebrew], hebrew.tokens[4]!.id);
    expect([...root.querySelectorAll('.clause')].map((e) => e.className)).toEqual(['clause same-subject', 'clause current', 'clause']);
    expect(root.querySelector('.syn-s')?.textContent).toBe('אֱלֹהִים');
  });
});

const g = (n: number, text: string, lemma: string, attrs: string) =>
  `<w ref="JHN 1:1!${n}" xml:id="n${n}" lemma="${lemma}" after=" " ${attrs}>${text}</w>`;
const sv = (n: number, lemma: string) =>
  `<wg class="cl" rule="S-VC">${g(n, lemma, lemma, 'class="noun" role="s"')}${g(n + 1, 'ἦν', 'εἰμί', 'class="verb" role="vc"')}</wg>`;
const again = greekXmlToChapters(
  `<book><sentence><wg>${sv(1, 'λόγος')}${sv(3, 'λόγος')}${sv(5, 'ζωή')}</wg></sentence></book>`,
  { sourceId: 'test', book: bookInfo('gnt', 4)! },
)[0]!.verses[0]!;

describe('Septuagint sentences', () => {
  const read = (path: string) => readFileSync(join(__dirname, '..', 'public', path), 'utf8');
  const book = LXX_BOOKS.find((b) => b.name.startsWith('Jonah'))!;
  const jonah = LXX_WORKS.find((work) => work.bookNum === book.num)!;
  const chapters = sweteXmlToChapters(
    read('lxx/tlg0527.tlg041.1st1K-grc1.xml'), book,
    LxxMorphologySchema.parse(JSON.parse(read(`lxx-morph/${jonah.work}.json`))),
    LxxSyntaxSchema.parse(JSON.parse(read(`lxx-syntax/${jonah.work}.json`))),
  );
  const tokens = chapters.flatMap((c) => c.verses.flatMap((v) => v.tokens));

  it('gives every word a place, each clause one beginning and one end', () => {
    expect(tokens.filter((t) => !t.syntax?.sentence)).toEqual([]);
    const clauses = new Map<string, string>();
    for (const c of chapters) {
      for (const v of c.verses) {
        const slots = [...v.tokens.map((t) => [t.wordIndex, t.syntax!.sentence!] as const),
          ...Object.entries(v.lxxExtraSyntax ?? {}).map(([i, s]) => [Number(i), s.sentence!] as const)];
        for (const [, s] of slots.sort((a, b) => a[0] - b[0])) {
          const key = `${s.id}#${s.clause}`;
          clauses.set(key, (clauses.get(key) ?? '') + (s.opens ? '[' : '') + (s.closes ? ']' : ''));
        }
      }
    }
    expect(new Set(clauses.values())).toEqual(new Set(['[]']));
  });

  it('takes a repeated noun for the same subject', () => {
    const root = shown([again], again.tokens[0]!.id);
    expect([...root.querySelectorAll('.clause')].map((e) => e.className)).toEqual(['clause current', 'clause same-subject', 'clause']);
  });

  it('brackets clauses over verses without changing the text', () => {
    const across = tokens.find((t) => t.syntax!.sentence!.range.includes('–'))!;
    const { verses } = chapters[across.chapter - 1]!;
    const root = shown(verses, across.id);
    expect(root.textContent).toBe(shown(verses, '').textContent);
    expect(new Set([...root.querySelectorAll('.clause')].map((e) => e.closest('.verse')!.id)).size).toBeGreaterThan(1);
    expect(root.querySelectorAll('.opens-clause').length).toBe(root.querySelectorAll('.closes-clause').length);
  });
});
