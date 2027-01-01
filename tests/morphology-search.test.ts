import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { greekXmlToChapters, hebrewXmlToChapters } from '@/io/lowfat';
import { GNT_BOOKS, OT_BOOKS } from '@/io/books';
import { contextLine, matchToken, parseLxxMorphologyFeatures, type SearchQuery } from '@/search/morphology';
import { bareHebrewStrong } from '@/io/strongs';
import { LXX_SOURCE } from '@/io/lxxBooks';
import type { ReadingToken } from '@/domain/schema';
import { fixtureXml } from './fixtures';

const john1 = greekXmlToChapters(fixtureXml('gnt/john-1.xml'), {
  sourceId: 'macula-greek-sblgnt-lowfat',
  book: GNT_BOOKS.find((b) => b.name === 'John')!,
})[0]!;
const gen1 = hebrewXmlToChapters(fixtureXml('ot/01-Gen-001-lowfat.xml'), {
  sourceId: 'macula-hebrew-wlc-lowfat',
  book: OT_BOOKS.find((b) => b.name === 'Genesis')!,
})[0]!;

function hits(chapter: typeof john1, q: SearchQuery) {
  return chapter.verses.flatMap((v) => v.tokens.filter((t) => matchToken(t, q)));
}

describe('morphology search on fixtures', () => {
  it('lemma search finds λόγος in John 1 (accent-insensitive, final-sigma-safe)', () => {
    const r = hits(john1, { text: 'λογος', field: 'lemma' });
    expect(r.length).toBeGreaterThanOrEqual(4); // 1:1 ×3 + 1:14
    expect(r.every((t) => t.lemma === 'λόγος')).toBe(true);
    // Verse 1 has three of them.
    expect(r.filter((t) => t.verse === 1)).toHaveLength(3);
  });

  it('a dictionary search finds its own entry only, whatever the text says', () => {
    const r = hits(john1, { text: 'not read', field: 'lemma', lexemes: ['nt:G3056:noun|λόγοσ'] });
    expect(r).toEqual(hits(john1, { text: 'λόγος', field: 'lemma' }));
    expect(hits(john1, { lexemes: ['lxx:noun|λόγοσ'] })).toEqual([]);
  });

  it('a Hebrew dictionary search finds the uses that the index counts, with or without a letter suffix', () => {
    const index = JSON.parse(readFileSync('public/wordstudy/hebrew-lexicon-v1.json', 'utf8')) as Record<string, Record<string, [number, [number, number][]]>>;
    expect(hits(gen1, { lexemes: ['hbo:H7225'] })).toHaveLength(1);
    expect(index['7225']!['1']![1][0]).toEqual([1, 1]);
    const inGenesis1 = new Set(gen1.verses.flatMap((v) => v.tokens.flatMap((t) => (t.strong ? [bareHebrewStrong(t.strong)] : []))));
    for (const strong of inGenesis1) {
      const first = index[strong]!['1']![1].filter(([chapter]) => chapter === 1).map(([, verse]) => verse);
      const verses = [...new Set(hits(gen1, { lexemes: [`hbo:H${strong}`] }).map((t) => t.verse))];
      expect(verses.slice(0, 3), strong).toEqual(first);
    }
  });

  it('gloss search works', () => {
    const r = hits(john1, { text: 'beginning', field: 'gloss' });
    expect(r.length).toBeGreaterThanOrEqual(2); // 1:1, 1:2 ἀρχή
    expect(r.every((t) => t.lemma === 'ἀρχή')).toBe(true);
  });

  it('tense + mood filters: imperfect indicatives of εἰμί in John 1:1', () => {
    const r = hits(john1, { text: 'ειμι', field: 'lemma', tense: 'imperfect', mood: 'indicative' });
    expect(r.length).toBeGreaterThanOrEqual(3); // ἦν ×3 in verse 1 alone
    expect(r.every((t) => t.morphology?.tense === 'imperfect')).toBe(true);
  });

  it('case filter: datives matching surface αρχη are found, nominatives are not', () => {
    const dat = hits(john1, { text: 'αρχ', field: 'surface', case: 'dative' });
    expect(dat.length).toBeGreaterThan(0);
    expect(dat.every((t) => t.morphology?.case === 'dative')).toBe(true);
    const voc = hits(john1, { text: 'αρχ', field: 'surface', case: 'vocative' });
    expect(voc).toHaveLength(0);
  });

  it('Strong’s occurrence search works on Greek and Hebrew fixtures', () => {
    const logos = hits(john1, { strong: 'G3056' });
    expect(logos.length).toBeGreaterThanOrEqual(4);
    expect(logos.every((t) => t.strong === '3056')).toBe(true);

    const elohim = hits(gen1, { strong: 'H430' });
    expect(elohim.length).toBeGreaterThanOrEqual(30); // אלהים ~32× in Gen 1
    expect(elohim.every((t) => t.lemma?.normalize('NFC') === 'אֱלֹהִים'.normalize('NFC'))).toBe(
      true,
    );
  });

  it('Hebrew morphology filter: qal qatal verbs in Genesis 1 include ברא', () => {
    const r = hits(gen1, { pos: 'verb', person: 'third', gender: 'masculine', number: 'singular' });
    expect(r.length).toBeGreaterThan(0);
    expect(r.some((t) => t.lemma?.normalize('NFC') === 'בָּרָא'.normalize('NFC'))).toBe(true);
  });

  it('context line centers on the hit and truncates with ellipses', () => {
    const v1 = john1.verses[0]!;
    const logos = v1.tokens[4]!; // first λόγος
    const ctx = contextLine(v1, logos);
    expect(ctx).toContain('λόγος');
    expect(ctx.endsWith('…')).toBe(true);
  });

  it('matches LXX tokens by lemma, dictionary gloss, Strong’s crosswalk, and alternative morphology parses', () => {
    const lxxToken: ReadingToken = {
      id: `${LXX_SOURCE}:Genesis 1:1!2`,
      sourceId: LXX_SOURCE,
      testament: 'ot',
      language: 'grc',
      book: 'Genesis',
      bookNum: 1,
      chapter: 1,
      verse: 1,
      wordIndex: 2,
      subIndex: 0,
      surface: 'ἀρχῇ',
      lemma: 'ἀρχή',
      pos: 'noun',
      provenance: 'converted',
      lxxAnnotation: {
        parsing: 'fem nom/dat sg',
        confidence: 'high',
        chapterLabel: '1',
        verseLabel: '1',
      },
    };
    const parsed = parseLxxMorphologyFeatures('aor ptc mid/pass fem nom/voc pl');
    expect(parsed.tense.has('aorist')).toBe(true);
    expect(parsed.mood.has('participle')).toBe(true);
    expect(parsed.voice.has('middle')).toBe(true);
    expect(parsed.voice.has('passive')).toBe(true);
    expect(parsed.case.has('nominative')).toBe(true);
    expect(parsed.case.has('vocative')).toBe(true);

    expect(matchToken(lxxToken, { text: 'αρχη', field: 'lemma' })).toBe(true);
    expect(matchToken(lxxToken, { text: 'beginning', field: 'gloss' })).toBe(true);
    expect(matchToken(lxxToken, { strong: 'G746' })).toBe(true);
    expect(matchToken(lxxToken, { pos: 'noun', case: 'dative', gender: 'feminine', number: 'singular' })).toBe(true);
    expect(matchToken(lxxToken, { pos: 'noun', case: 'nominative' })).toBe(true);
    expect(matchToken(lxxToken, { pos: 'noun', case: 'accusative' })).toBe(false);
  });
});
