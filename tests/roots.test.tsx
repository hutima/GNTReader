import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGreekLexiconCache, type GreekLexiconEntry } from '@/io/greekLexicon';
import { groupHeadwords, loadGreekHeadwords } from '@/io/greekHeadwords';
import { clearHebrewLexiconCache } from '@/io/hebrewLexicon';
import { clearRootsCache, loadFamilies } from '@/io/roots';
import { clearStrongsCache } from '@/io/strongs';
import { buildFamilies, searchFamilies, type FamilyWord } from '@/search/families';
import { useAppStore } from '@/state/store';
import { SearchPanel } from '@/ui/SearchPanel';
import { StrongsPanel } from '@/ui/StrongsPanel';
import { plausible } from '../scripts/generate/greek-roots';
import { closeness } from '../scripts/generate/meanings';
import { hebrewFamilies } from '../scripts/generate/hebrew-roots';

const read = (path: string) => JSON.parse(readFileSync(`public/${path}`, 'utf8')) as unknown;
const roots = read('wordstudy/roots-v1.json') as { grc: [string, string[], number[][]][]; hbo: [string, string[], string[], number[][]][] };
const hebrew = (root: string) => roots.hbo.find(([name]) => name === root)!;

beforeEach(() => {
  clearGreekLexiconCache(); clearHebrewLexiconCache(); clearRootsCache(); clearStrongsCache();
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const path = new URL(String(input), 'http://localhost/').pathname;
    const file = /(?:wordstudy|lexicon)\/[\w-]+\.json$/u.exec(path)?.[0];
    return file ? { ok: true, status: 200, json: async () => read(file) } : { ok: false, status: 404 };
  });
  useAppStore.setState({ searchPrefill: null, searchTarget: null });
});
afterEach(() => {
  vi.unstubAllGlobals();
  useAppStore.setState({ wordFamilies: false, strongsQuery: '' });
});

describe('root families', () => {
  it('names only words that the dictionaries hold, with at least two to a root', () => {
    const entries = (['shared', 'nt', 'lxx'] as const).flatMap((kind) => Object.entries(read(`wordstudy/greek-lexicon-v1-${kind}.json`) as Record<string, [string, GreekLexiconEntry['nt'], GreekLexiconEntry['lxx'], string]>)
      .map(([id, [lemma, nt, lxx, gloss]]): GreekLexiconEntry => ({ id, kind, lemma, nt, lxx, gloss, headwords: [lemma] })));
    const rows = new Set(groupHeadwords(entries).map(({ id }) => id));
    expect(roots.grc.filter(([, ids]) => ids.length < 2 || ids.some((id) => !rows.has(id)))).toEqual([]);
    const numbers = read('wordstudy/hebrew-lexicon-v1.json') as object;
    expect(roots.hbo.filter(([, words, aramaic]) => words.length + aramaic.length < 2 || [...words, ...aramaic].some((n) => !(n in numbers)))).toEqual([]);
  });

  it('puts Aramaic with the Hebrew root it corresponds to, apart from the Hebrew words', () => {
    expect(hebrew('טוב').slice(0, 3)).toEqual(['טוב', ['2895', '2896', '2898'], ['2868', '2869']]);
    expect(hebrew('מלך')[2]).toEqual(['4430', '4433', '4437']);
  });

  it('joins neither εὖ with εὐθύς nor words whose root alone is shared', async () => {
    const lemmas = new Map((await loadGreekHeadwords()).map(({ id, lemma }) => [id, lemma]));
    const of = (root: string) => roots.grc.find(([name]) => name === root)![1].map((id) => lemmas.get(id));
    expect(roots.grc.some(([name]) => name === 'εὖ')).toBe(false);
    expect(of('εὐθύς')).toContain('κατευθύνω');
    expect(of('εὐθύς')).not.toContain('εὐαγγελίζομαι');
  });

  it('compares meanings by the words that definitions share', () => {
    const [good, doGood, valor, be] = [{ gloss: 'good', more: 'benefit' }, { gloss: 'to do good', more: 'well' }, { gloss: 'valor', more: 'valiant deed' }, { gloss: 'to be', more: '' }];
    const near = closeness([good, doGood, valor, be, { gloss: 'stone', more: '' }]);
    expect(near(good, doGood)).toBe(1);
    expect(near(good, valor)).toBe(0);
    expect(near(be, be)).toBe(0);
  });

  it('follows a derivation only where the spelling bears it out', () => {
    expect(plausible('φύλαξ', 'φυλάσσω')).toBe(true);
    expect(plausible('βάπτισμα', 'βαπτίζω')).toBe(true);
    expect(plausible('ἀνάγω', 'ἄγω')).toBe(true);
    expect(plausible('ἄγγελος', 'ἄγω')).toBe(false);
    expect(plausible('δῆμος', 'δέω')).toBe(false);
  });

  it('leaves a word out of a family that Strong’s only guesses at', () => {
    const index = '<entry id="aaa"><w>אב</w><xref strong="1"/><etym root="אב" type="main">aab</etym></entry><entry id="aab"><w>אבי</w><xref strong="2"/><etym type="sub">aaa</etym></entry>';
    const strong = '<entry id="H3"><w xml:lang="heb">א</w><source>probably from <w src="H1">1</w>;</source></entry><entry id="H4"><w xml:lang="arc">אב</w><source>(Aramaic) corresponding to <w src="H1">1</w></source></entry>';
    expect(hebrewFamilies(index, strong, new Set(['1', '2', '3', '4']))).toEqual([['אב', ['1', '2'], ['4']]]);
  });
});

describe('word families', () => {
  const word = (key: string, gnt: number, extra: Partial<FamilyWord> = {}): FamilyWord =>
    ({ key, language: 'grc', lemma: key, gloss: '', strongs: [], counts: { gnt }, name: false, ...extra });

  it('splits a root by meaning, under the commonest word, and leaves no word out', () => {
    const words = [word('λόγος', 9), word('λέγω', 2), word('ἐκλογή', 5), word('ἐκλεκτός', 6), word('ἄλογος', 1), word('οἶκος', 3)];
    const families = buildFamilies(words, [{ root: 'λέγω', keys: ['λέγω', 'λόγος', 'ἐκλογή', 'ἐκλεκτός', 'ἄλογος'], close: [[1], [], [3], [], []] }]);
    expect(families.map((family) => family.words.map(({ key }) => key)))
      .toEqual([['λόγος', 'λέγω'], ['ἐκλεκτός', 'ἐκλογή'], ['ἄλογος'], ['οἶκος']]);
    expect(families[0]!.others.map(({ key }) => key)).toEqual(['ἐκλεκτός', 'ἐκλογή', 'ἄλογος']);
  });

  it('finds a family by any of its words, however it is typed', async () => {
    const greek = await loadFamilies('grc');
    const first = (query: string) => searchFamilies(greek, query)[0]!.words.map(({ lemma }) => lemma);
    for (const query of ['λόγος', 'λογοσ', 'ΛΟΓΟΣ', 'logos', 'G3056', '3056']) expect(first(query)[0], query).toBe('λόγος');
    expect(first('euthys')).toContain('εὐθύς');
    expect(first('ἀγαθωσύνη')).toContain('ἀγαθός');
    expect(first('ἀγαθωσύνη')).not.toContain('ἀνδραγαθία');
    const hebrewWords = await loadFamilies('hbo');
    const leads = (query: string) => searchFamilies(hebrewWords, query).slice(0, 2).flatMap(({ words }) => words.map(({ key }) => key));
    expect(leads('sin')).toEqual(expect.arrayContaining(['2398', '2403']));
    expect(searchFamilies(hebrewWords, 'king')[0]!.words[0]!.key).toBe('4428');
    expect(leads('shalom')).toContain('7965');
    expect(leads('chesed')).toContain('2617');
    const sets = hebrewWords.map(({ words }) => words.map(({ key }) => key).sort().join());
    expect(new Set(sets).size).toBe(sets.length);
    expect(searchFamilies(greek, 'love').slice(0, 2).map(({ words }) => words[0]!.lemma).sort()).toEqual(['φιλέω', 'ἀγαπάω'].sort());
    for (const query of ['מלך', 'H4428', 'melek']) expect(searchFamilies(hebrewWords, query)[0]!.words.map(({ key }) => key), query).toEqual(expect.arrayContaining(['4428', '4427', '4430']));
  });

  it('holds every word of the dictionary', async () => {
    const keys = new Set((await loadFamilies('grc')).flatMap(({ words }) => words.map(({ key }) => key)));
    expect((await loadGreekHeadwords()).filter(({ id }) => !keys.has(id))).toEqual([]);
  });

  it('rearranges the list, opens a family, then one of its words, and searches the ticked ones', async () => {
    useAppStore.setState({ testament: 'gnt', edition: 'hebrew', bookNum: 4, chapter: 1, wordFamilies: false });
    const user = userEvent.setup();
    render(<SearchPanel />);
    await user.click(screen.getByRole('tab', { name: 'By lexeme' }));
    await user.click(screen.getByRole('checkbox', { name: 'Word families' }));
    fireEvent.change(screen.getByLabelText('Filter'), { target: { value: 'agathos' } });
    await user.click(await screen.findByRole('button', { name: /^ἀγαθός - good/ }));
    let family = screen.getByRole('dialog', { name: 'ἀγαθός word family' });
    await user.click(within(family).getByRole('button', { name: /^ἀγαθοποιέω/ }));
    const card = await screen.findByRole('dialog', { name: 'ἀγαθοποιέω' });
    expect(within(card).getByRole('region', { name: 'New Testament' })).toHaveTextContent('New Testament (10)');
    await user.keyboard('{Escape}');

    family = screen.getByRole('dialog', { name: 'ἀγαθός word family' });
    const ticked = within(family).getAllByRole('checkbox', { checked: true }).length;
    await user.click(within(family).getByRole('checkbox', { name: 'Include φιλάγαθος' }));
    await user.click(within(family).getByRole('button', { name: /in the NT/ }));
    await user.click(await screen.findByRole('button', { name: 'Search anyway' }));
    expect(await screen.findByLabelText('Text')).toHaveValue(`ἀγαθός + ${ticked - 2}`);
    expect(screen.queryByRole('dialog', { name: 'ἀγαθός word family' })).not.toBeInTheDocument();
  }, 20_000);

  it('shows Hebrew families in the dictionary, with the Aramaic words marked', async () => {
    useAppStore.setState({ testament: 'ot', edition: 'hebrew', bookNum: 1, chapter: 1, wordFamilies: true, strongsQuery: 'H2896' });
    const user = userEvent.setup();
    render(<StrongsPanel />);
    await user.click(await screen.findByRole('button', { name: /^טוֹב - good/ }));
    const family = screen.getByRole('dialog', { name: 'טוֹב word family' });
    expect(within(family).getByRole('button', { name: /^טָב .*Aramaic/ })).toBeInTheDocument();
    expect(within(family).getByRole('button', { name: /^Search 5 words in the OT/ })).toBeInTheDocument();
  });
});
