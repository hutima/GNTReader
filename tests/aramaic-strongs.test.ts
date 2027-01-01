import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import glosses from '@/io/aramaicGlosses.json';
import numbers from '@/io/aramaicStrongs.json';
import { askedAramaicStrong, isAramaicStrong, matchesStrong, searchStrongs, strongLabel, type StrongsEntry } from '@/io/strongs';
import { searchFamilies, type WordFamily } from '@/search/families';

const raw = JSON.parse(readFileSync('public/lexicon/strongs-hebrew.json', 'utf8')) as Record<string, { l: string; t?: string; g?: string; k?: string }>;
const entries = Object.entries(raw).map(([strong, { l, t, g, k }]): StrongsEntry => ({ strong, language: 'hbo', lemma: l, translit: t, gloss: g, kjv: k }));
const found = (query: string) => searchStrongs(entries, query).map(({ strong }) => strong);

describe('strongLabel', () => {
  it('marks the numbers of Aramaic entries', () => {
    expect(['H2', 'H0002', 'H426', 'H576', 'H1799a', 'H4430'].map(strongLabel)).toEqual(['H2(A)', 'H2(A)', 'H426(A)', 'H576(A)', 'H1799a(A)', 'H4430(A)']);
  });

  it('leaves Hebrew and Greek entries, shared names and the numbers of endings', () => {
    expect(['H1', 'H0430', 'H746', 'H1254a', 'G2', 'H2967b', 'H0001b'].map(strongLabel)).toEqual(['H1', 'H430', 'H746', 'H1254a', 'G2', 'H2967b', 'H1b']);
    expect(isAramaicStrong('2967')).toBe(true);
  });
});

describe('searching with (A)', () => {
  it.each(['H2(A)', 'h2(a)', '2(A)', 'H2A', '2a', 'H0002 (A)'])('finds H2 by %s', (query) => expect(found(query)).toEqual(['2']));

  it('still finds H2 by its plain number, first', () => {
    expect(found('H2')[0]).toBe('2');
    expect(found('2')[0]).toBe('2');
  });

  it('asks for nothing Aramaic by a Hebrew or Greek number', () => {
    expect(['H1(A)', 'H1254a', 'G2(A)', 'H2', 'aba'].map(askedAramaicStrong)).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it('matches the words of the text', () => {
    const matches = (language: 'hbo' | 'grc', strong: string, asked: string) => matchesStrong({ language, strong, pos: 'noun' }, asked);
    expect(matches('hbo', '0002', 'H2(A)')).toBe(true);
    expect(matches('hbo', '1799a', '1799(A)')).toBe(true);
    expect(matches('hbo', '1254a', '1254a')).toBe(true);
    expect(matches('hbo', '2967b', '2967(A)')).toBe(false);
    expect(matches('grc', '2', '2(A)')).toBe(false);
  });

  it('finds a word family', () => {
    const word = (key: string, lemma: string): WordFamily => ({ id: key, others: [], words: [{ key, language: 'hbo', lemma, gloss: 'father', strongs: [`H${key}`], counts: { hbo: 1 }, name: false }] });
    expect(searchFamilies([word('1', 'אָב'), word('2', 'אַב')], 'H2(A)').map(({ id }) => id)).toEqual(['2']);
  });
});

describe('the Aramaic lists', () => {
  it('has each number in the dictionary', () => {
    expect(numbers).toHaveLength(683);
    expect(numbers.filter((n) => !raw[n])).toEqual([]);
  });

  it('gives its own meanings to Aramaic entries only, none left without one', () => {
    expect(Object.keys(glosses).filter((n) => !isAramaicStrong(n))).toEqual([]);
    expect(numbers.filter((n) => !raw[n]!.g && !(n in glosses))).toEqual([]);
    expect(numbers.filter((n) => /^(?:properly|a|to be|figuratively)$/u.test(raw[n]!.g ?? '') && !(n in glosses))).toEqual([]);
  });
});
