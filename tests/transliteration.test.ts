import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadWords } from '@/io/roots';
import { soundingOf, type FamilyWord } from '@/search/families';
import { isLatinWord, transliterated } from '@/search/transliteration';

let greek: FamilyWord[];
let hebrew: FamilyWord[];
beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => ({ ok: true, json: async () =>
    JSON.parse(readFileSync(`public/${/(?:wordstudy|lexicon)\/[\w-]+\.json/u.exec(String(url))![0]}`, 'utf8')) as unknown }));
  [greek, hebrew] = await Promise.all([loadWords('grc'), loadWords('hbo')]);
  vi.unstubAllGlobals();
});
const first = (words: FamilyWord[], query: string) => transliterated(words, query, soundingOf)[0]?.strongs[0];

describe('transliterations', () => {
  it.each(Object.entries({
    H2617: 'hesed chesed khesed ḥesed Hesed', H7965: 'shalom', H7307: 'ruach ruah', H8451: 'torah tora', H430: 'elohim', H3068: 'yahweh yhwh',
    H5315: 'nefesh nephesh', H6666: 'tzedakah tsedaqah zedakah', H4941: 'mishpat', H7676: 'shabbat shabbath', H1285: 'berit brit berith',
    H4428: 'melek melech melekh', H776: 'eretz erets', H2451: 'hokmah chokhmah', H4899: 'mashiach moshiach', H120: 'adam',
  }))('finds %s from %s', (strong, queries) => {
    for (const query of queries.split(' ')) expect(first(hebrew, query), query).toBe(strong);
  });

  it.each(Object.entries({
    G3056: 'logos', G26: 'agape', G266: 'hamartia amartia', G1343: 'dikaiosyne dikaiosune', G1577: 'ekklesia ecclesia', G5590: 'psyche psuche',
    G2962: 'kyrios kurios', G2098: 'euangelion evangelion', G5485: 'charis haris', G4561: 'sarx', G907: 'baptizo', G2222: 'zoe', G4487: 'rhema',
  }))('finds %s from %s', (strong, queries) => {
    for (const query of queries.split(' ')) expect(first(greek, query), query).toBe(strong);
  });

  it('leaves English, Greek letters and nonsense alone', () => {
    for (const query of ['love', 'mercy', 'king', 'sin', 'God', 'word', 'Peter']) expect(first(greek, query), query).toBeUndefined();
    for (const query of ['love', 'king', 'sin', 'God', 'mercy']) expect(first(hebrew, query), query).toBeUndefined();
    expect(first(greek, 'qwrtplk')).toBeUndefined();
    expect(isLatinWord('λόγος')).toBe(false);
    expect(isLatinWord('do good')).toBe(false);
  });
});
