import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LxxVerseInsertion, LxxVerseRelabel } from '@/io/lxxManifest';

const fixture = vi.hoisted(() => ({
  insertions: [] as LxxVerseInsertion[],
  relabels: [] as LxxVerseRelabel[],
}));
vi.mock('@/io/lxxBooks', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/io/lxxBooks')>();
  return {
    ...original,
    LXX_WORKS: original.LXX_WORKS.map((work, index) =>
      index === 0
        ? { ...work, verseInsertions: fixture.insertions, verseRelabels: fixture.relabels }
        : work),
  };
});

import { sweteXmlToChapters } from '@/io/lxx';
import { LXX_BOOKS, LXX_REVISION } from '@/io/lxxBooks';
import { lxxVerseFingerprint, type LxxMorphology } from '@/io/lxxMorphology';
import type { LxxSyntax } from '@/io/lxxSyntax';

const xml = `<root><div subtype="chapter" n="118">
  <div subtype="verse" n="27">ἕν.</div>
  <div subtype="verse" n="36">δύο.</div>
  <div subtype="verse" n="37">τρία.</div>
</div></root>`;
const insertedText = 'λόγος, ἐστίν.';
const insertion: LxxVerseInsertion = {
  after: '118:27', before: '118:36',
  verses: [{ label: '28', text: insertedText }, { label: '29', text: 'ἄλλο.' }],
};
const book = { ...LXX_BOOKS[0]!, chapters: 1, chapterLabels: ['118'] };

function chapters(source = xml, morphology?: LxxMorphology, syntax?: LxxSyntax) {
  return sweteXmlToChapters(source, book, morphology, syntax);
}

beforeEach(() => {
  fixture.insertions.splice(0, Infinity, insertion);
  fixture.relabels.splice(0, Infinity);
});

describe('Swete whole-verse insertions', () => {
  it('uses the normal verse pipeline with regenerated annotations and syntax', () => {
    const morphology: LxxMorphology = {
      textRevision: LXX_REVISION,
      annotationRevision: 'c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2',
      work: 'fixture',
      entries: [['λόγος', 'N-NSM', 'noun', 'reviewed'], ['εἰμί', 'V-PAI-3S', 'verb', 'reviewed']],
      verses: { '118:28': [lxxVerseFingerprint(insertedText), [1, 2]] },
    };
    const syntax: LxxSyntax = {
      version: 1, textRevision: LXX_REVISION, work: 'fixture',
      rules: ['S-V'], clauses: [1],
      verses: { '118:28': [lxxVerseFingerprint(insertedText), [1, 1, 1, 2]] },
    };
    const verses = chapters(xml, morphology, syntax)[0]!.verses;
    expect(verses.map(v => v.editionText?.label)).toEqual(['27', '28', '29', '36', '37']);
    const verse = verses[1]!;
    expect(verse.editionText?.text).toBe(insertedText);
    expect(verse.tokens.map(t => [t.surface, t.lemma, t.wordIndex])).toEqual([
      ['λόγος', 'λόγος', 1], ['ἐστίν', 'εἰμί', 2],
    ]);
    expect(verse.tokens[0]).toMatchObject({ id: `${verse.id}!1`, syntax: { role: 's' } });
    expect(verse.tokens[1]).toMatchObject({ id: `${verse.id}!2`, syntax: { role: 'v' } });
    expect(verse.tokens[0]?.lxxAnnotation?.verseLabel).toBe('28');
    expect(verse.tokens).toHaveLength(2);
    expect(chapters(xml, { ...morphology, verses: {
      '118:28': ['stale', [1, 2]],
    } }, syntax)[0]!.verses[1]!.tokens).toEqual([]);
    expect(chapters(xml, morphology, { ...syntax, verses: {
      '118:28': ['stale', [1, 1, 1, 2]],
    } })[0]!.verses[1]!.tokens[0]?.syntax).toBeUndefined();
  });

  it('restores verses at the end of a chapter', () => {
    fixture.insertions.splice(0, Infinity, { after: '118:37', before: '118:end', verses: [{ label: '38', text: 'τέλος.' }] });
    expect(chapters()[0]!.verses.map(v => v.editionText?.label)).toEqual(['27', '36', '37', '38']);
  });

  it('rejects missing, reversed and nonadjacent anchors', () => {
    for (const anchors of [
      { after: '118:26', before: '118:36' },
      { after: '118:27', before: '118:99' },
      { after: '118:36', before: '118:27' },
      { after: '118:27', before: '118:37' },
      { after: '118:36', before: '118:end' },
    ]) {
      fixture.insertions.splice(0, Infinity, { ...insertion, ...anchors });
      expect(() => chapters()).toThrow(/anchors/);
    }
  });

  it('rejects duplicate source keys, insertion anchors and labels', () => {
    expect(() => chapters(xml.replace('n="37"', 'n="27"'))).toThrow(/Duplicate/);
    fixture.insertions.push(insertion);
    expect(() => chapters()).toThrow(/duplicate/);
    for (const verses of [
      [{ label: '28', text: 'α' }, { label: '28', text: 'β' }],
      [{ label: '36', text: 'α' }],
      [{ label: '27', text: 'α' }],
      [{ label: '0', text: 'α' }],
      [{ label: '28', text: ' ' }],
      [],
    ]) {
      fixture.insertions.splice(0, Infinity, { ...insertion, verses });
      expect(() => chapters()).toThrow();
    }
  });

  it('relabels anchored misnumbered verses to resolve collisions and rejects stale relabel anchors', () => {
    const collidingXml = `<root><div subtype="chapter" n="118">
      <div subtype="verse" n="27">ἕν.</div>
      <div subtype="verse" n="36">δύο.</div>
      <div subtype="verse" n="130">τρία.</div>
      <div subtype="verse" n="31">λόγος, ἐστίν.</div>
      <div subtype="verse" n="132">τέσσαρα.</div>
      <div subtype="verse" n="33">πέντε.</div>
      <div subtype="verse" n="134">ἕξ.</div>
    </div></root>`;
    fixture.insertions.splice(0, Infinity, {
      after: '118:27', before: '118:36',
      verses: [
        { label: '28', text: 'ἄλλο.' },
        { label: '31', text: 'τρίτον.' },
        { label: '33', text: 'πέμπτον.' },
      ],
    });
    expect(() => chapters(collidingXml)).toThrow(/Duplicate Greek verse key: 118:31/);

    fixture.relabels.splice(
      0,
      Infinity,
      { after: '118:130', from: '118:31', to: '131' },
      { after: '118:132', from: '118:33', to: '133' },
    );
    const morphology: LxxMorphology = {
      textRevision: LXX_REVISION,
      annotationRevision: 'c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2',
      work: 'fixture',
      entries: [['λόγος', 'N-NSM', 'noun', 'reviewed'], ['εἰμί', 'V-PAI-3S', 'verb', 'reviewed']],
      verses: { '118:131': [lxxVerseFingerprint(insertedText), [1, 2]] },
    };
    const syntax: LxxSyntax = {
      version: 1, textRevision: LXX_REVISION, work: 'fixture',
      rules: ['S-V'], clauses: [1],
      verses: { '118:131': [lxxVerseFingerprint(insertedText), [1, 1, 1, 2]] },
    };
    const verses = chapters(collidingXml, morphology, syntax)[0]!.verses;
    expect(verses.map(v => v.editionText?.label)).toEqual([
      '27', '28', '31', '33', '36', '130', '131', '132', '133', '134',
    ]);
    const relabeled = verses[6]!;
    expect(relabeled.ref).toMatch(/118:131$/);
    expect(relabeled.verse).toBe(131);
    expect(relabeled.tokens.map(t => [t.surface, t.lemma])).toEqual([
      ['λόγος', 'λόγος'], ['ἐστίν', 'εἰμί'],
    ]);
    expect(relabeled.tokens[0]).toMatchObject({
      lxxAnnotation: { verseLabel: '131', chapterLabel: '118' },
      syntax: { role: 's' },
    });

    for (const badRelabels of [
      [{ after: '118:999', from: '118:36', to: '136' }],
      [{ after: '118:27', from: '118:99', to: '136' }],
    ]) {
      fixture.relabels.splice(0, Infinity, ...badRelabels);
      expect(() => chapters(xml)).toThrow(/relabel/i);
    }
  });
});
