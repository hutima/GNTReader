import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { entryStrongs, greekLexiconShard, searchGreekLexicon, type GreekLexiconEntry } from '@/io/greekLexicon';
import { groupHeadwords } from '@/io/greekHeadwords';
import { chunkWindow } from '@/ui/chunkWindow';

const entry = (lemma: string, ids: string[], tbesg: string | null = null): GreekLexiconEntry => ({
  id: lemma, kind: 'nt', lemma, nt: [1, [], [], ids, tbesg, false], lxx: [], gloss: '', headwords: [lemma],
});

describe('LXX + NT Strong’s numbers', () => {
  const bole = entry('βολή', ['nt:G1000:noun|βολή'], 'G1000');
  const two = entry('λόγος', ['nt:G3056:noun|λόγος', 'nt:G3057:noun|λόγος']);
  const none = entry('δισμυριάς', ['nt::noun|δισμυριάσ']);

  it('takes MACULA’s numbers, else TBESG’s, else none', () => {
    expect(entryStrongs(two)).toEqual(['G3056', 'G3057']);
    expect(entryStrongs(entry('α', ['nt::noun|α'], 'G0001'))).toEqual(['G1']);
    expect(entryStrongs(none)).toEqual([]);
    expect(entryStrongs({ nt: null })).toEqual([]);
  });

  it('finds by number as well as by lemma', () => {
    const find = (query: string) => searchGreekLexicon(groupHeadwords([bole, two, none]), query, 'all').map(e => e.lemma);
    expect(find('G1000')).toEqual(['βολή']);
    expect(find('3057')).toEqual(['λόγος']);
    expect(find('g100')).toEqual([]);
    expect(find('βολ')).toEqual(['βολή']);
  });

  it('ships shards that satisfy the full schema', () => {
    for (const kind of ['shared', 'nt', 'lxx']) {
      const file = readFileSync(`public/wordstudy/greek-lexicon-v1-${kind}.json`, 'utf8');
      expect(greekLexiconShard.safeParse(JSON.parse(file)).success).toBe(true);
    }
  }, 30_000);
});

describe('chunkWindow', () => {
  const heights = Array<number>(100).fill(1000);

  it('renders the blocks within a screen and unloads those past three', () => {
    expect(chunkWindow(heights, 0, 500, [0, 1])).toEqual([0, 1]);
    expect(chunkWindow(heights, 800, 500, [0, 1])).toEqual([0, 2]);
    expect(chunkWindow(heights, 2000, 500, [0, 2])).toEqual([0, 3]);
    expect(chunkWindow(heights, 5000, 500, [0, 3])).toEqual([4, 6]);
    expect(chunkWindow(heights, 50_000, 500, [4, 6])).toEqual([49, 51]);
  });

  it('stays within the list', () => {
    expect(chunkWindow(heights, 500_000, 500, [0, 1])).toEqual([99, 100]);
    expect(chunkWindow(heights, -900, 500, [0, 1])).toEqual([0, 1]);
  });
});
