import { readFileSync } from 'node:fs';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { PartOfSpeech, ReadingToken } from '@/domain/schema';
import withoutEntry from '@/io/hebrewNumbersWithoutEntry.json';
import { askedLetteredStrong, hebrewEntryNumber, hebrewEntryOf, isGrammaticalPart, matchesStrong, searchStrongs, strongLabel, type StrongsEntry } from '@/io/strongs';
import { searchFamilies, type WordFamily } from '@/search/families';
import { matchToken } from '@/search/morphology';
import { useAppStore } from '@/state/store';
import { DetailPanel } from '@/ui/DetailPanel';

const raw = JSON.parse(readFileSync('public/lexicon/strongs-hebrew.json', 'utf8')) as Record<string, { l: string; g?: string }>;
const entries = Object.entries(raw).map(([strong, { l, g }]): StrongsEntry => ({ strong, language: 'hbo', lemma: l, gloss: g }));
const index = JSON.parse(readFileSync('public/wordstudy/hebrew-lexicon-v1.json', 'utf8')) as Record<string, Record<string, [number, unknown]>>;
const uses = (strong: string) => Object.values(index[strong]!).reduce((sum, [count]) => sum + count, 0);

const word = (strong: string, pos: PartOfSpeech): ReadingToken => ({
  id: `${strong}-${pos}`, sourceId: 'test', testament: 'ot', language: 'hbo', book: 'Daniel', bookNum: 27,
  chapter: 2, verse: 23, wordIndex: 1, subIndex: 0, surface: 'א', provenance: 'given', strong, pos,
});

describe('numbers of grammatical parts', () => {
  it.each([
    ['0001b', 'article'], ['2050b', 'conjunction'], ['0871b', 'preposition'], ['1886d', 'pronoun'], ['1886b', 'particle'],
    ['1886c', 'unknown'], ['2967a', 'pronoun'], ['7578a', 'particle'],
  ] as const)('%s (%s) has no entry', (strong, pos) => {
    expect(isGrammaticalPart({ strong, pos })).toBe(true);
    expect(hebrewEntryOf({ strong, pos })).toBe('');
    expect(hebrewEntryNumber(strong)).toBe('');
  });

  it.each([
    ['1254a', 'verb', '1254'], ['1799a', 'noun', '1799'], ['0859a', 'pronoun', '859'], ['1931a', 'pronoun', '1931'],
    ['1931b', 'pronoun', '1932'], ['0870a', 'preposition', '870'], ['3861a', 'conjunction', '3861'], ['4478a', 'pronoun', '4478'],
    ['0001', 'noun', '1'], ['2004', 'pronoun', '2004'],
  ] as const)('%s (%s) is a word of H%3$s', (strong, pos, entry) => expect(hebrewEntryOf({ strong, pos })).toBe(entry));

  it('tells a word from its ending where both have one number', () => {
    expect(hebrewEntryOf({ strong: '4445a', pos: 'noun' })).toBe('4445');
    expect(hebrewEntryOf({ strong: '4445a', pos: 'pronoun' })).toBe('');
    expect(hebrewEntryOf({ strong: '7969a', pos: 'preposition' })).toBe('');
  });

  it('does not take Lebo for the heart', () => expect(hebrewEntryOf({ strong: '3820b', pos: 'propernoun' })).toBe(''));

  it('marks the Aramaic "she, it"', () => expect(strongLabel('H1931b')).toBe('H1931b(A)'));
});

describe('the counts of the dictionary', () => {
  it('has the uses of the word only', () => {
    expect(['1', '871', '1886', '2050', '3820', '1932'].map(uses)).toEqual([1210, 1, 3, 1, 600, 22]);
  });

  it('lists numbers with a letter only', () => expect(withoutEntry.filter((number) => !/^\d+[a-z]$/.test(number))).toEqual([]));
});

describe('searching by number', () => {
  const found = (query: string) => searchStrongs(entries, query).map(({ strong }) => strong);

  it('opens the entry of a word with a letter, and none for a part', () => {
    expect([found('H1254a'), found('1254a'), found('H0859a')]).toEqual([['1254'], ['1254'], ['859']]);
    expect([found('H1b'), found('H2050b')]).toEqual([[], []]);
    expect(['H1254a', 'H1b', 'H1254', 'father'].map(askedLetteredStrong)).toEqual(['1254', '', undefined, undefined]);
  });

  it('finds a word family the same way', () => {
    const family = (key: string, lemma: string): WordFamily => ({ id: key, others: [], words: [{ key, language: 'hbo', lemma, gloss: '', strongs: [`H${key}`], counts: { hbo: 1 }, name: false }] });
    const families = [family('1', 'אָב'), family('1254', 'בָּרָא')];
    expect(searchFamilies(families, 'H1254a').map(({ id }) => id)).toEqual(['1254']);
    expect(searchFamilies(families, 'H1b')).toEqual([]);
  });

  it('finds in the text what the dictionary counts', () => {
    const [father, article, create] = [word('0001', 'noun'), word('0001b', 'article'), word('1254a', 'verb')];
    for (const query of [{ strong: 'H1' }, { strongs: ['H1'] }, { lexemes: ['hbo:H1'] }]) {
      expect([father, article, create].map((token) => matchToken(token, query))).toEqual([true, false, false]);
    }
    expect([{ strong: '1254' }, { strong: 'H1254a' }, { lexemes: ['hbo:H1254'] }].map((query) => matchToken(create, query))).toEqual([true, true, true]);
    expect(matchesStrong(create, 'H1254b')).toBe(false);
    expect(matchesStrong(article, 'H1b')).toBe(true);
    expect(matchToken(article, { lexemes: ['hbo:H'] })).toBe(false);
  });
});

describe('word details', () => {
  afterEach(() => act(() => useAppStore.getState().selectToken(null)));
  const show = (token: ReadingToken) => {
    act(() => useAppStore.getState().selectToken(token));
    render(<DetailPanel />);
  };

  it('link a word to the dictionary', async () => {
    show(word('1254a', 'verb'));
    await userEvent.click(screen.getByRole('button', { name: 'H1254a' }));
    expect(useAppStore.getState().strongsQuery).toBe('H1254a');
  });

  it('say that a part has no entry', () => {
    show(word('0001b', 'article'));
    expect(screen.getByText('No entry of its own')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^H\d/ })).not.toBeInTheDocument();
  });
});
