import { expect, it } from 'vitest';
import type { ReadingVerse } from '@/domain/schema';
import { acrosticLetter } from '@/ui/acrostic';

const verse = (chapter: number, n: number, language = 'hbo', bookNum = 19) =>
  ({ testament: 'ot', bookNum, chapter, verse: n, language, tokens: [] }) as unknown as ReadingVerse;

it('marks every eighth verse of Psalm 119 (Greek 118) with its letter, and nothing else', () => {
  const letters = Array.from({ length: 176 }, (_, i) => acrosticLetter(verse(119, i + 1))).filter(Boolean);
  expect(letters).toHaveLength(22);
  expect(acrosticLetter(verse(119, 1))).toEqual(['א', 'Aleph']);
  expect(acrosticLetter(verse(119, 169))).toEqual(['ת', 'Taw']);
  expect(acrosticLetter(verse(118, 9, 'grc'))).toEqual(['ב', 'Beth']);
  expect(acrosticLetter(verse(118, 9))).toBeUndefined();
  expect(acrosticLetter(verse(119, 9, 'grc'))).toBeUndefined();
  expect(acrosticLetter(verse(119, 9, 'hbo', 20))).toBeUndefined();
});
