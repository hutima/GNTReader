import { describe, expect, it } from 'vitest';
import type { ReadingToken } from '@/domain/schema';
import type { BsbPair } from '@/io/bsbInterlinear';
import { findBsbToken, lookupBsbToken } from '@/io/bsbWordMatch';

/** One token per word; "a|b" is one written word of two morphemes. */
function verse(chapter: number, number: number, text: string, pos: string[] = [], language = 'grc'): ReadingToken[] {
  let n = 0;
  return text.split(' ').flatMap((written, i) => written.split('|').map((surface, subIndex) => ({
    id: `${chapter}:${number}!${i + 1}.${subIndex}`, language, chapter, verse: number, wordIndex: i + 1, subIndex, surface,
    pos: pos[n++],
  }) as ReadingToken));
}
/** Pairs whose original words are already in verse order. */
const pairsOf = (text: string): BsbPair[] => text.split(' ').map((word, i) => ['x', word, i + 1]);

describe('BSB word matching', () => {
  const john = verse(3, 16, 'Οὕτως γὰρ ἠγάπησεν ὁ Θεὸς τὸν κόσμον, ὥστε τὸν Υἱὸν καὶ ζωὴν καὶ φῶς.');

  it('finds words shown in English order, and each of several repeated words', () => {
    const pairs: BsbPair[] = [
      ['For', 'γὰρ', 2], ['God', 'ὁ Θεὸς', 4, 5], ['so', 'Οὕτως', 1], ['loved', 'ἠγάπησεν', 3],
      ['the world', 'τὸν κόσμον', 6, 7], ['that', 'ὥστε', 8], ['His Son', 'τὸν Υἱὸν', 9, 10],
      ['and', 'καὶ ζωὴν', 11, 12], ['and light', 'καὶ φῶς', 13, 14],
    ];
    for (const place of [1, 5, 6, 9, 11, 13]) {
      expect(findBsbToken(pairs, 16, place, john)?.wordIndex).toBe(place);
    }
  });

  it('accepts another spelling of the same word', () => {
    const tokens = verse(1, 1, 'καὶ εἶπεν αὐτοῖς ἀλλ’ οὐ');
    const pairs = pairsOf('καὶ εἶπε αὐτοῖς ἀλλὰ οὐ');
    expect(findBsbToken(pairs, 1, 2, tokens)?.wordIndex).toBe(2);
    expect(findBsbToken(pairs, 1, 4, tokens)?.wordIndex).toBe(4);
  });

  it('returns the noun behind a Hebrew word with prefixes', () => {
    const tokens = verse(1, 1, 'וְ|הָ|אָ֗רֶץ הָיְתָ֥ה', ['conjunction', 'article', 'noun', 'verb'], 'hbo');
    expect(findBsbToken(pairsOf('וְהָאָ֗רֶץ הָיְתָ֥ה'), 1, 1, tokens)?.surface).toBe('אָ֗רֶץ');
  });

  it('picks the verse with the same number among repeated verses', () => {
    const text = 'קְעָרַת כֶּסֶף אַחַת';
    const tokens = [...verse(7, 13, text, [], 'hbo'), ...verse(7, 19, text, [], 'hbo')];
    expect(findBsbToken(pairsOf(text), 19, 2, tokens)?.verse).toBe(19);
  });

  it('follows chapter and verse offsets', async () => {
    const chapters: Record<number, ReadingToken[]> = {
      31: verse(31, 54, 'וַיִּזְבַּח יַעֲקֹב זֶבַח', [], 'hbo'),
      32: verse(32, 1, 'וַיַּשְׁכֵּם לָבָן בַּבֹּקֶר', [], 'hbo'),
    };
    const load = async (chapter: number) => {
      const tokens = chapters[chapter];
      if (!tokens) throw new Error('no chapter');
      return tokens;
    };
    const found = await lookupBsbToken(pairsOf('וַיַּשְׁכֵּם לָבָן בַּבֹּקֶר'), 31, 55, 2, load);
    expect([found?.chapter, found?.verse, found?.wordIndex]).toEqual([32, 1, 2]);
    // A Psalm title is verse 1 in Hebrew, so English verse 1 is Hebrew verse 3.
    const psalm = [...verse(51, 1, 'לַמְנַצֵּחַ מִזְמוֹר', [], 'hbo'), ...verse(51, 3, 'חָנֵּנִי אֱלֹהִים כְּחַסְדֶּךָ', [], 'hbo')];
    expect(findBsbToken(pairsOf('חָנֵּנִי אֱלֹהִים כְּחַסְדֶּךָ'), 1, 2, psalm)?.verse).toBe(3);
  });

  it('gives nothing when the chapter does not hold the verse', async () => {
    expect(findBsbToken(pairsOf('Παῦλος ἀπόστολος Χριστοῦ'), 1, 1, john)).toBeUndefined();
    expect(await lookupBsbToken(pairsOf('Παῦλος'), 3, 16, 1, async () => john)).toBeUndefined();
  });
});
