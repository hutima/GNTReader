import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { groupHeadwords } from '@/io/greekHeadwords';
import type { GreekLexiconEntry, GreekLexiconKind } from '@/io/greekLexicon';

const kinds: GreekLexiconKind[] = ['shared', 'nt', 'lxx'];
const entries = kinds.flatMap(kind =>
  Object.entries(JSON.parse(readFileSync(`public/wordstudy/greek-lexicon-v1-${kind}.json`, 'utf8')) as
    Record<string, [string, GreekLexiconEntry['nt'], GreekLexiconEntry['lxx']]>)
    .map(([id, [lemma, nt, lxx]]): GreekLexiconEntry => ({ id, kind, lemma, nt, lxx, headwords: [lemma] })));
const groups = groupHeadwords(entries);
const rows = (lemma: string) => groups.filter(group => group.lemma === lemma);

describe('dictionary rows', () => {
  it('shows a word once, whatever its part of speech', () => {
    const [row, ...more] = rows('ἄβατος');
    expect(more).toEqual([]);
    expect(row!.lxx.map(([id]) => id.split('|')[0]).sort()).toEqual(['lxx:adjective', 'lxx:noun']);
  });

  it('joins the NT and LXX uses of a word and keeps its Strong’s number', () => {
    expect(rows('Ἀαρών')).toHaveLength(1);
    expect(rows('Ἀαρών')[0]).toMatchObject({ kind: 'shared', strongs: ['G2'] });
  });

  it('repeats no headword and loses no entry', () => {
    expect(new Set(groups.map(group => group.lemma.normalize('NFC'))).size).toBe(groups.length);
    expect(new Set(groups.map(group => group.id)).size).toBe(groups.length);
    expect(groups.reduce((sum, group) => sum + group.lxx.length, 0)).toBe(entries.reduce((sum, entry) => sum + entry.lxx.length, 0));
    expect(groups.reduce((sum, group) => sum + group.nt.length, 0)).toBe(entries.filter(entry => entry.nt).length);
  });

  it('keeps different words apart', () => {
    for (const [a, b] of [['τίς', 'τις'], ['ποῦ', 'πού'], ['γάζα', 'Γάζα'], ['ἐν', 'εἷς'], ['ἀβατόω', 'ἄβατος']]) {
      expect(rows(a!), a).toHaveLength(1);
      expect(rows(b!), b).toHaveLength(1);
      expect(rows(a!)[0]).not.toBe(rows(b!)[0]);
    }
  });
});
