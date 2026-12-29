import { describe, expect, it } from 'vitest';
import type { GreekLexiconEntry } from '@/io/greekLexicon';
import type { StrongsEntry } from '@/io/strongs';
import {
  buildAlphaRailItems,
  buildRawGreekLexemes,
  buildRawHebrewLexemes,
  cleanDictionaryGloss,
  formatLemmaPreview,
  formatStrongsPrefix,
  mergeEnglishGlosses,
  mergeOriginalLexemes,
  normalizeEnglishHeadword,
  pickGreekDictionaryGloss,
  pickStrongsDictionaryGloss,
  queryForEnglishGloss,
  queryForOriginalLexeme,
} from '@/search/lexemes';

describe('cleanDictionaryGloss & normalizeEnglishHeadword', () => {
  it('strips verse-context brackets, parentheticals, quotes, and dangling conjunctions', () => {
    expect(cleanDictionaryGloss('[the] north')).toBe('north');
    expect(cleanDictionaryGloss('[and] precious')).toBe('precious');
    expect(cleanDictionaryGloss('deep [sea]')).toBe('deep');
    expect(cleanDictionaryGloss('(woad)')).toBe('woad');
    expect(cleanDictionaryGloss("'cummin'")).toBe('cummin');
    expect(cleanDictionaryGloss('wide or')).toBe('wide');
    expect(cleanDictionaryGloss('-a ship or')).toBe('a ship');
    expect(cleanDictionaryGloss('-')).toBe('');
  });

  it('rejects Strongs meta-only boilerplate', () => {
    expect(cleanDictionaryGloss('properly')).toBe('');
    expect(cleanDictionaryGloss('by implication')).toBe('');
    expect(cleanDictionaryGloss('figuratively')).toBe('');
    expect(cleanDictionaryGloss('a')).toBe('');
  });

  it('normalizes leading articles and infinitive "to " while preserving standalone function words', () => {
    expect(normalizeEnglishHeadword('a wall')).toBe('wall');
    expect(normalizeEnglishHeadword('an architect')).toBe('architect');
    expect(normalizeEnglishHeadword('the north')).toBe('north');
    expect(normalizeEnglishHeadword('to create')).toBe('create');
    expect(normalizeEnglishHeadword("a 'drachma'")).toBe('drachma');
    expect(normalizeEnglishHeadword('the')).toBe('the');
    expect(normalizeEnglishHeadword('to')).toBe('to');
  });
});

describe('pickStrongsDictionaryGloss & pickGreekDictionaryGloss', () => {
  it('falls back to KJV renderings when Strongs gloss is boilerplate or bare "to be"', () => {
    expect(
      pickStrongsDictionaryGloss({ gloss: 'properly', kjv: 'after that, -ward, again' }),
    ).toBe('after that');
    expect(
      pickStrongsDictionaryGloss({ gloss: 'a', kjv: 'foundation' }),
    ).toBe('foundation');
    expect(
      pickStrongsDictionaryGloss({ gloss: 'to be', kjv: 'defer, draw out, lengthen' }),
    ).toBe('defer');
    expect(
      pickStrongsDictionaryGloss({ gloss: undefined, kjv: '-ward, island, isle' }),
    ).toBe('island');
  });

  it('prefers clean non-bracketed NT gloss, then Strongs Greek, then LXX, then cleaned NT', () => {
    const entryWithCleanSecond: GreekLexiconEntry = {
      id: 'nt:G1005',
      kind: 'shared',
      lemma: 'βορρᾶς',
      nt: [2, [], ['[the] north', 'north'], ['nt:G1005:noun|βορρᾶσ'], 'G1005', false],
      lxx: [],
      headwords: ['βορρᾶς'],
    };
    expect(pickGreekDictionaryGloss(entryWithCleanSecond)).toBe('north');

    const entryWithOnlyBracketedNt: GreekLexiconEntry = {
      id: 'nt:G1004',
      kind: 'nt',
      lemma: 'βόρβορος',
      nt: [1, [], ['in [the] mire'], ['nt:G1004:noun|βόρβοροσ'], 'G1004', false],
      lxx: [],
      headwords: ['βόρβορος'],
    };
    const strongsMap = new Map<string, StrongsEntry>([
      ['1004', { strong: '1004', language: 'grc', lemma: 'βόρβορος', gloss: 'mud', kjv: 'mire' }],
    ]);
    expect(pickGreekDictionaryGloss(entryWithOnlyBracketedNt, strongsMap)).toBe('mud');
  });
});

describe('merging lexemes and English glosses', () => {
  it('merges duplicate Greek lemmas across POS and LXX and merges English glosses', () => {
    const entries: GreekLexiconEntry[] = [
      {
        id: 'nt:G2193:conjunction|ἕωσ',
        kind: 'nt',
        lemma: 'ἕως',
        nt: [10, [], ['until'], ['nt:G2193:conjunction|ἕωσ'], 'G2193', false],
        lxx: [],
        headwords: ['ἕως'],
      },
      {
        id: 'nt:G2193:preposition|ἕωσ',
        kind: 'nt',
        lemma: 'ἕως',
        nt: [5, [], ['Until'], ['nt:G2193:preposition|ἕωσ'], 'G2193', false],
        lxx: [],
        headwords: ['ἕως'],
      },
      {
        id: 'lxx:adverb|ἕωσ',
        kind: 'lxx',
        lemma: 'ἕως',
        nt: null,
        lxx: [['lxx:adverb|ἕωσ', 'ἕως', 'unmatched', ['until'], {}]],
        headwords: ['ἕως'],
      },
      {
        id: 'nt:G891',
        kind: 'nt',
        lemma: 'ἄχρι',
        nt: [8, [], ['until'], ['nt:G891:preposition|ἄχρι'], 'G891', false],
        lxx: [],
        headwords: ['ἄχρι'],
      },
    ];

    const raw = buildRawGreekLexemes(entries);
    const mergedOrig = mergeOriginalLexemes(raw, 'grc');
    expect(mergedOrig).toHaveLength(2);
    const heos = mergedOrig.find((r) => r.lemma === 'ἕως')!;
    expect(heos.strongs).toEqual(['G2193']);
    expect(heos.gloss).toBe('until');
    expect(heos.hasUnnumbered).toBe(true);
    expect(queryForOriginalLexeme(heos)).toEqual({
      field: 'lemma',
      strongs: ['G2193'],
      lemmas: ['ἕως'],
    });

    const mergedEng = mergeEnglishGlosses(raw, 'grc');
    expect(mergedEng).toHaveLength(1);
    expect(mergedEng[0]!.gloss).toBe('until');
    expect(mergedEng[0]!.strongs).toEqual(['G891', 'G2193']);
    expect(mergedEng[0]!.unnumberedLemmas).toEqual(['ἕως']);
    expect(queryForEnglishGloss(mergedEng[0]!)).toEqual({
      field: 'lemma',
      strongs: ['G891', 'G2193'],
      lemmas: ['ἕως'],
    });
  });

  it('merges Hebrew same-lemma same-gloss duplicates while preserving homographs', () => {
    const entries: StrongsEntry[] = [
      { strong: '7791', language: 'hbo', lemma: 'שׁוּר', gloss: 'a wall' },
      { strong: '7792', language: 'hbo', lemma: 'שׁוּר', gloss: 'a wall' },
      { strong: '7793', language: 'hbo', lemma: 'שׁוּר', gloss: 'Shur' },
      { strong: '2346', language: 'hbo', lemma: 'חוֹמָה', gloss: 'wall' },
    ];

    const raw = buildRawHebrewLexemes(entries);
    const mergedOrig = mergeOriginalLexemes(raw, 'hbo');
    // H7791 + H7792 collapse into one "wall" entry; H7793 ("Shur") stays separate
    expect(mergedOrig).toHaveLength(3);
    const shurWall = mergedOrig.find((r) => r.lemma === 'שׁוּר' && r.gloss === 'wall')!;
    expect(shurWall.strongs).toEqual(['H7791', 'H7792']);
    expect(formatStrongsPrefix(shurWall.strongs)).toBe('H7791, H7792');
    expect(queryForOriginalLexeme(shurWall)).toEqual({
      field: 'lemma',
      strongs: ['H7791', 'H7792'],
    });

    const mergedEng = mergeEnglishGlosses(raw, 'hbo');
    expect(mergedEng.map((r) => r.gloss)).toEqual(['Shur', 'wall']);
    const wall = mergedEng.find((r) => r.gloss === 'wall')!;
    expect(wall.strongs).toEqual(['H2346', 'H7791', 'H7792']);
    expect(formatLemmaPreview(wall.lemmas)).toBe('חוֹמָה, שׁוּר');
  });

  it('groups digit-leading English glosses under "#" before A–Z rather than by an internal letter', () => {
    const merged = mergeEnglishGlosses(
      [
        { id: '1', lemma: 'α', gloss: '1 winter yearling' },
        { id: '2', lemma: 'β', gloss: 'apple' },
        { id: '3', lemma: 'γ', gloss: 'water' },
      ],
      'grc',
    );
    expect(merged.map((r) => [r.letter, r.gloss])).toEqual([
      ['#', '1 winter yearling'],
      ['A', 'apple'],
      ['W', 'water'],
    ]);
  });
});

describe('buildAlphaRailItems', () => {
  const alphabet = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

  it('returns all letters unchanged when they fit', () => {
    const items = buildAlphaRailItems(alphabet, 30);
    expect(items).toHaveLength(alphabet.length);
    expect(items.every((i) => i.kind === 'letter')).toBe(true);
  });

  it('condenses with middots to fit maxSlots while preserving first and last letters', () => {
    const items = buildAlphaRailItems(alphabet, 15);
    expect(items.length).toBeLessThanOrEqual(15);
    expect(items[0]).toEqual({ kind: 'letter', label: '#', target: '#' });
    expect(items[items.length - 1]).toEqual({ kind: 'letter', label: 'Z', target: 'Z' });
    expect(items.some((i) => i.kind === 'dot' && i.label === '·')).toBe(true);
  });
});
