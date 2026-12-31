import { readFileSync } from 'node:fs';
import { DOMParser } from '@xmldom/xmldom';
import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { ReadingVerse } from '@/domain/schema';
import { LXX_BOOKS, LXX_WORKS } from '@/io/lxxBooks';
import { sweteDocumentToChapters } from '@/io/lxx';
import layout from '@/ui/greek-layout.json';
import { greekBreak, lxxLines, lxxTitleWords, missingVersesNote } from '@/ui/greekLayout';
import { VerseView } from '@/ui/VerseView';

function chapters(work: string) {
  const entry = LXX_WORKS.find((item) => item.work === work)!;
  const book = LXX_BOOKS.find((item) => item.num === entry.bookNum)!;
  return sweteDocumentToChapters(new DOMParser().parseFromString(readFileSync(entry.swetePath, 'utf8'), 'text/xml') as unknown as Document, book,
    JSON.parse(readFileSync(`public/lxx-morph/${work}.json`, 'utf8')));
}
const verseOf = (work: string, ref: string) => chapters(work).flatMap((c) => c.verses).find((v) => v.ref.endsWith(` ${ref}`))!;
const lineTexts = (verse: ReadingVerse) => {
  const starts = lxxLines(verse); const words = verse.editionText!.text.split(' ');
  return starts.map((start, i) => words.slice(start - 1, (starts[i + 1] ?? words.length + 1) - 1).join(' '));
};

it('has a verse and a word for every line and paragraph of the LXX layout', () => {
  for (const [work, entries] of Object.entries(layout.lxx)) {
    const verses = new Map(chapters(work).flatMap((c) => c.verses).map((v) => [v.ref.slice(v.book.length + 1), v]));
    for (const [key, value] of Object.entries(entries)) {
      const verse = verses.get(key);
      expect(verse, `${work} ${key}`).toBeDefined();
      const starts = value.split(' ').filter((part) => /^\d+$/u.test(part)).map(Number);
      if (!starts.length) continue;
      expect(starts, `${work} ${key}`).toEqual([...new Set(starts)].sort((a, b) => a - b));
      expect(starts.at(-1), `${work} ${key}`).toBeLessThanOrEqual(verse!.editionText!.text.split(' ').length);
    }
  }
}, 60_000);

it('keeps a psalm title and a turned-over line end together', () => {
  expect(lineTexts(verseOf('027', '2:4'))).toEqual(['ὁ κατοικῶν ἐν οὐρανοῖς ἐκγελάσεται αὐτούς,', 'καὶ ὁ κύριος ἐκμυκτηριεῖ αὐτοὺς.']);
  expect(lineTexts(verseOf('027', '3:1'))).toHaveLength(0);
  expect(lineTexts(verseOf('027', '121:1'))).toHaveLength(1);
});

it("cuts Swete's prose into lines where the BSB sets poetry, but not in Haggai", () => {
  expect(lineTexts(verseOf('042', '1:2'))).toHaveLength(3);
  expect(lineTexts(verseOf('045', '1:6'))).toHaveLength(0);
  expect(lineTexts(verseOf('049', '40:8'))).toHaveLength(0); // prose (33:8), though its words resemble a poem elsewhere
});

it('sets psalm titles apart and leaves stanza gaps', () => {
  expect(lxxTitleWords(verseOf('027', '3:1'))).toBe(Infinity);
  expect(lxxTitleWords(verseOf('027', '50:2'))).toBe(Infinity);
  expect(lxxTitleWords(verseOf('027', '10:1'))).toBe(6);
  expect(lxxTitleWords(verseOf('027', '22:1'))).toBe(0);
  expect(lineTexts(verseOf('027', '10:1'))[0]).toMatch(/^Ἐπὶ τῷ κυρίῳ/u);
  const third = chapters('027')[2]!.verses;
  expect(greekBreak(third[0], third[1]!)).toBe('line');
  expect(greekBreak(third[1], third[2]!)).toBe('line');
  expect(greekBreak(third[2], third[3]!)).toBe('paragraph'); // after διάψαλμα
});

it.each(['original', 'gloss'] as const)('draws psalm titles in %s mode with every word', (mode) => {
  const draw = (verse: ReadingVerse) => render(<p><VerseView verse={verse} mode={mode} selectedId={null} selectedClauseId={null}
    syntaxOn={false} vocabOn={false} holdToSelect knownLexemes={new Set()} knownParses={new Set()} onMark={vi.fn()} onSelect={vi.fn()} /></p>).container;
  const split = verseOf('027', '10:1');
  const container = draw(split);
  expect(container.querySelectorAll('.psalm-title .token')).toHaveLength(6);
  expect(container.querySelectorAll('.token')).toHaveLength(split.tokens.length);
  expect(container.querySelectorAll('.verse-num')).toHaveLength(1);
  const whole = verseOf('027', '3:1');
  expect(draw(whole).querySelectorAll('.psalm-title .token')).toHaveLength(whole.tokens.length);
  expect(draw(verseOf('027', '22:1')).querySelector('.lxx-heading')?.className).toContain('psalm-title');
});

it('separates verses: paragraph in prose, a new line in poetry, nothing at the start of a chapter', () => {
  const genesis = chapters('001')[0]!.verses;
  expect(greekBreak(undefined, genesis[0]!)).toBeUndefined();
  expect(greekBreak(genesis[1], genesis[2]!)).toBe('paragraph');
  expect(greekBreak(genesis[2], genesis[3]!)).toBeUndefined();
  const psalm = chapters('027')[1]!.verses;
  expect(greekBreak(psalm[0], psalm[1]!)).toBe('line');
});

it('draws every line once, with one verse number and all words', () => {
  const verse = verseOf('027', '2:2');
  const { container } = render(<p><VerseView verse={verse} breakBefore="line" mode="original" selectedId={null} selectedClauseId={null}
    syntaxOn={false} vocabOn={false} holdToSelect knownLexemes={new Set()} knownParses={new Set()} onMark={vi.fn()} onSelect={vi.fn()} /></p>);
  expect(container.querySelectorAll('.poetry-line')).toHaveLength(3);
  expect(container.querySelectorAll('.poetry-break')).toHaveLength(3);
  expect(container.querySelectorAll('.verse-num')).toHaveLength(1);
  expect(container.querySelectorAll('.token')).toHaveLength(verse.tokens.length);
});

it('notes every gap in the verse numbers of Jeremiah, and nothing else', () => {
  for (const { chapter, verses } of chapters('049')) {
    // Some verses only stand in another place (23:7-8 close the chapter), so look at the whole chapter.
    const numbers = new Set(verses.flatMap((verse) => {
      const [first, last] = verse.editionText!.label.match(/\d+/gu)!.map(Number);
      return Array.from({ length: (last ?? first!) - first! + 1 }, (_, i) => first! + i);
    }));
    const noted = verses.flatMap((verse) => {
      const [, from, to] = /^\[Verses? (\d+)(?:–(\d+))?:/u.exec(missingVersesNote(verse) ?? '') ?? [];
      return from ? Array.from({ length: Number(to ?? from) - Number(from) + 1 }, (_, i) => Number(from) + i) : [];
    });
    const missing = Array.from({ length: Math.max(...numbers) }, (_, i) => i + 1).filter((n) => !numbers.has(n));
    expect(noted, `chapter ${chapter}`).toEqual(missing);
  }
  expect(missingVersesNote(verseOf('027', '2:4'))).toBeUndefined();
});

it('starts each verse of an English psalm on a new line', () => {
  const english = (bookNum: number, verse: number) => ({ id: `berean-standard-bible-ot:${bookNum}:1:${verse}`, bookNum, language: 'eng' }) as unknown as ReadingVerse;
  expect(greekBreak(undefined, english(19, 1))).toBeUndefined();
  expect(greekBreak(english(19, 1), english(19, 2))).toBe('line');
  expect(greekBreak(english(1, 1), english(1, 2))).toBeUndefined();
});
