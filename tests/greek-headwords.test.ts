import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { groupHeadwords } from '@/io/greekHeadwords';
import senses from '@/io/lxxNtSenses.json';
import { entryStrongs, type GreekLexiconEntry, type GreekLexiconKind } from '@/io/greekLexicon';

const kinds: GreekLexiconKind[] = ['shared', 'nt', 'lxx'];
const entries = kinds.flatMap(kind =>
  Object.entries(JSON.parse(readFileSync(`public/wordstudy/greek-lexicon-v1-${kind}.json`, 'utf8')) as
    Record<string, [string, GreekLexiconEntry['nt'], GreekLexiconEntry['lxx'], string]>)
    .map(([id, [lemma, nt, lxx, gloss]]): GreekLexiconEntry => ({ id, kind, lemma, nt, lxx, gloss, headwords: [lemma] })));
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

  it('keeps two Strong’s numbers as two rows', () => {
    expect(rows('μήν').map(row => row.strongs)).toEqual([['G3375'], ['G3376']]);
    expect(rows('ἄπειμι').map(row => [row.strongs[0], row.lxx.map(([id]) => id)])).toEqual([
      ['G548', expect.arrayContaining(['lxx:verb|ἄπειμι (i)'])], ['G549', ['lxx:verb|ἄπειμι (ii)']],
    ]);
    // Only an entry that already carries several numbers in the data shows several.
    const several = entries.filter(entry => entryStrongs(entry).length > 1).map(entry => entry.id);
    expect(groups.filter(row => row.strongs.length > 1).map(row => row.id).sort()).toEqual(several.sort());
  });

  it('files a letter numeral apart from the word its letter spells', () => {
    expect(rows('η')[0]!.lxx.map(([id]) => id)).toEqual(['lxx:numeral|η᾽']);
    expect(rows('ἤ')[0]!.lxx.every(([id]) => !id.endsWith('᾽'))).toBe(true);
  });

  it('joins reviewed spellings of one LXX name', () => {
    const [row, ...more] = groups.filter(group => group.headwords.includes('Μαγεδδώ'));
    expect(more).toEqual([]);
    expect(row!.headwords).toContain('Μαγεδώ');
  });

  it('keeps words that only look alike after the second review round apart', () => {
    for (const lemma of ['ἀρτός', 'ὥς', 'Σαμαρειά', 'Ἀραβιά']) expect(rows(lemma)[0]?.headwords, lemma).toEqual([lemma]);
    for (const [name, other] of [['Μωυσῆς', 'Μωσῆς'], ['Γαλαάδ', 'Γαλαάμ'], ['Σαφάν', 'Σαφφάν']]) {
      expect(groups.find(group => group.headwords.includes(name!))!.headwords, name).toContain(other);
    }
  });

  it('joins spellings of one word and shows its different meanings', () => {
    expect(rows('ἄγροικος')).toHaveLength(1);
    expect(rows('ἀγροῖκος')).toEqual([]);
    expect(rows('ἁμαρτωλός')[0]!.gloss).toBe('sinful; sinner');
  });

  it('adds a different LXX meaning to the one definition, but no repeat', () => {
    expect(rows('δέ')[0]!.gloss).toBe('then; but');
    expect(rows('ὡς').map(row => row.gloss)).not.toContain('as/when; as; as');
    for (const { gloss } of groups) expect(new Set(gloss.split('; ')).size, gloss).toBe(gloss.split('; ').length);
  });

  it('has a separate LXX and NT definition for every word on the list, and for no other', () => {
    const split = groups.filter(row => row.senses);
    expect(split.map(row => `${row.strongs.join()} ${row.lemma}`).sort()).toEqual(Object.keys(senses).map(key => key.normalize('NFC')).sort());
    expect(rows('δύναμις')[0]!.senses).toEqual({ lxx: 'army, force; power', nt: 'power; miracle' });
    expect(rows('διαθήκη')[0]!.senses).toBeUndefined();
  });

  it('gives each NT word its count for every book', () => {
    for (const { nt, id } of entries) {
      if (nt) expect(Object.values(nt[1]).reduce((sum, [count]) => sum + count, 0), id).toBe(nt[0]);
    }
  });

  it('joins spellings that differ in a capital, or in ει and ι', () => {
    for (const [lemma, strong, other] of [['Σαβαώθ', 'G4519', 'σαβαώθ'], ['Χριστός', 'G5547', 'χριστός'], ['οἶκος', 'G3624', 'Οἶκος'],
      ['Σιών', 'G4622', 'Σειών'], ['Λευί', 'G3017', 'Λευεί'], ['σάπφιρος', 'G4552', 'σάπφειρος'], ['Ἐλαιῶν', 'G1638', 'ἐλαιών']]) {
      expect(rows(lemma!), lemma).toHaveLength(1);
      expect(rows(lemma!)[0]!.strongs, lemma).toEqual([strong]);
      expect(rows(other!), other).toEqual([]);
    }
  });

  it('joins two Greek spellings of one name, but not a different name', () => {
    for (const [lemma, strong, ...others] of [['Σαδώκ', 'G4524', 'Σαδούχ', 'Σαδδούκ'], ['Βηθλέεμ', 'G965', 'Βαιθλέεμ', 'Βεθλέεμ'], ['Ἰωσαφάτ', 'G2498', 'Ἰωσαφάθ'], ['Ἀχάζ', 'G881', 'Ἀχάς']]) {
      expect(rows(lemma!)[0]!.strongs, lemma).toEqual([strong]);
      for (const other of others) {
        expect(rows(other), other).toEqual([]);
        expect(rows(lemma!)[0]!.lxx.some(([, spelling]) => spelling.normalize('NFC') === other), other).toBe(true);
      }
    }
    expect(rows('Σαδώκ')[0]!.gloss).toBe('Zadok');
    expect(rows('Ἀβράμ')).toHaveLength(1);
    expect(rows('Ἀβραάμ')).toHaveLength(1);
  });

  it('puts LXX uses without a number under the plain word’s number', () => {
    for (const [lemma, strongs] of Object.entries({ ἅγιος: ['G39', 'G40'], καλός: ['G2566', 'G2570'], ἐσθίω: ['G2068', 'G5315'], Ἰησοῦς: ['G2424', 'G2499'] })) {
      expect(rows(lemma).map(row => row.strongs[0]).sort(), lemma).toEqual(strongs);
    }
    expect(rows('ἅγιος').find(row => row.strongs[0] === 'G40')!.kind).toBe('shared');
  });

  it('prints plain headwords and a gloss for every row', () => {
    expect(groups.filter(row => /[^\p{Script=Greek}\p{M}()᾿’]/u.test(row.lemma)).map(row => row.lemma)).toEqual([]);
    expect(groups.filter(row => !row.gloss).map(row => row.lemma)).toEqual([]);
    expect(rows('Ἁδασάν')).toHaveLength(1);
  });

  it('marks proper nouns', () => {
    expect(rows('Ἀαρών')[0]!.name).toBe(true);
    expect(rows('Ταβέρνη')[0]!.name).toBe(true);
    expect(rows('λόγος')[0]!.name).toBe(false);
  });

  it('loses no entry', () => {
    expect(new Set(groups.map(group => group.id)).size).toBe(groups.length);
    expect(groups.reduce((sum, group) => sum + group.lxx.length, 0)).toBe(entries.reduce((sum, entry) => sum + entry.lxx.length, 0));
    expect(groups.reduce((sum, group) => sum + group.nt.length, 0)).toBe(entries.filter(entry => entry.nt).length);
  });

  it('keeps different words apart', () => {
    for (const [a, b] of [['τίς', 'τις'], ['ποῦ', 'πού'], ['γάζα', 'Γάζα'], ['λίβανος', 'Λίβανος'], ['ῥώμη', 'Ῥώμη'], ['πέτρος', 'Πέτρος'], ['ἐν', 'εἰς'], ['ἀβατόω', 'ἄβατος']]) {
      expect(rows(a!), a).toHaveLength(1);
      expect(rows(b!), b).toHaveLength(1);
      expect(rows(a!)[0]).not.toBe(rows(b!)[0]);
    }
  });
});
