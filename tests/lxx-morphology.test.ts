import { describe, expect, it } from 'vitest';
import { alignLxxMorphology, spelling } from '../scripts/generate/lxx-morphology';
import { sweteXmlToChapters } from '@/io/lxx';
import { LXX_BOOKS } from '@/io/lxxBooks';
import { lxxWordParts, type LxxAnnotation } from '@/io/lxxMorphology';

const book = { ...LXX_BOOKS[0]!, chapters: 1 };
const xml = `<TEI xmlns="http://www.tei-c.org/ns/1.0"><div subtype="chapter" n="1">
  <div subtype="verse" n="1">ΕΝ ΑΡΧΗ ἐποίησεν ὁ θεὸς.</div>
  <div subtype="verse" n="2">καὶ ἔστιν οὗ νῦν λόγος.</div>
  <div subtype="verse" n="5a">ἄνθρωπος ἦλθεν εἰς τὸν οἶκον.</div>
</div></TEI>`;

function upstream(ref: string, text: string) {
  return {
    ref,
    words: text.split(' ').map((surface) => ({
      surface,
      lemma: surface.startsWith('ἐποίησεν') ? 'ποιέω' : surface,
      parsing: surface.startsWith('ἐποίησεν') ? 'aor ind act 3rd sg' : '',
      pos: 'verb',
      confidence: 'high',
    })),
  };
}

const source = [
  upstream('Gen 1:1', 'ἐν ἀρχῇ ἐποίησεν ὁ θεός'),
  upstream('Gen 1:2', 'καὶ ἔστιν οὐ νῦν λόγος'),
  upstream('Gen 2:10', 'ἄνθρωπος ἦλθεν εἰς τὸν οἶκον'),
];

describe('LXX morphology alignment', () => {
  it('transfers the lemma and parse to matching Swete words, including a moved verse', () => {
    const { data } = alignLxxMorphology('001', sweteXmlToChapters(xml, book), source);
    const [chapter] = sweteXmlToChapters(xml, book, data);
    expect(chapter!.verses[0]!.tokens[2]).toMatchObject({
      surface: 'ἐποίησεν',
      lemma: 'ποιέω',
      lxxAnnotation: { parsing: 'aor ind act 3rd sg', confidence: 'high', verseLabel: '1' },
    });
    expect(chapter!.verses[1]!.tokens.map((token) => token.surface)).not.toContain('οὗ');
    expect(chapter!.verses[2]!.tokens[0]!.lxxAnnotation?.verseLabel).toBe('5a');
  });

  it('transfers morphology through leading quotation punctuation and preserves elision', () => {
    const text = xml.replace('καὶ ἔστιν οὗ νῦν λόγος.', 'ʼἈνάστηθι μετʼ ἐμοῦ.');
    const entry = upstream('Gen 1:2', 'ἀνάστηθι μετʼ ἐμοῦ');
    entry.words[0]!.lemma = 'ἀνίστημι';
    entry.words[0]!.parsing = 'aor imperat act 2nd sg';
    const { data } = alignLxxMorphology('001', sweteXmlToChapters(text, book), [entry]);
    const verse = sweteXmlToChapters(text, book, data)[0]!.verses[1]!;
    expect(verse.editionText?.text).toBe('ʼἈνάστηθι μετʼ ἐμοῦ.');
    expect(verse.tokens.map((part) => part.surface)).toEqual(['Ἀνάστηθι', 'μετʼ', 'ἐμοῦ']);
    expect(verse.tokens[0]).toMatchObject({
      lemma: 'ἀνίστημι', lxxAnnotation: { parsing: 'aor imperat act 2nd sg' },
    });
  });

  it('aligns distinct elision marks without changing the printed form', () => {
    const text = xml.replace('καὶ ἔστιν οὗ νῦν λόγος.', 'καθ’ ὁμοιότητα.');
    const entry = upstream('Gen 1:2', 'καθ᾿ ὁμοιότητα');
    Object.assign(entry.words[0]!, { lemma: 'κατά', pos: 'preposition' });
    const { data } = alignLxxMorphology('001', sweteXmlToChapters(text, book), [entry]);
    const verse = sweteXmlToChapters(text, book, data)[0]!.verses[1]!;
    expect(verse.tokens[0]).toMatchObject({ surface: 'καθ’', lemma: 'κατά', pos: 'preposition' });
  });

  it('requires consensus for duplicate moved passages and preserves the raw fingerprint', () => {
    const { data } = alignLxxMorphology('001', sweteXmlToChapters(xml, book), [
      ...source, upstream('Gen 3:10', 'ἄνθρωπος ἦλθεν εἰς τὸν οἶκον'),
    ]);
    const [chapter] = sweteXmlToChapters(xml.replace('θεὸς.', 'θεὸς!'), book, data);
    expect(chapter!.verses[0]!.tokens).toEqual([]);
    expect(chapter!.verses[2]!.tokens.map(token => token.wordIndex)).toEqual([2, 3, 4]);
  });

  it('recovers the middle word of a unique accented context in a longer seed verse', () => {
    const moved = upstream('Gen 3:1', 'ἀδελφὸς αὐτοῦ ἐκεῖ ἄνθρωπος ἦλθεν εἰς τὸν οἶκον ἐν τῇ πόλει');
    Object.assign(moved.words[5]!, { lemma: 'εἰς', pos: 'preposition' });
    const chapters = sweteXmlToChapters(xml, book);
    const { data } = alignLxxMorphology('001', chapters, [moved]);
    const verse = sweteXmlToChapters(xml, book, data)[0]!.verses[2]!;
    expect(verse.tokens).toMatchObject([{ wordIndex: 3, lemma: 'εἰς', pos: 'preposition' }]);
    const duplicate = { ...moved, ref: 'Gen 3:2' };
    const repeated = alignLxxMorphology('001', chapters, [moved, duplicate]).data;
    expect(sweteXmlToChapters(xml, book, repeated)[0]!.verses[2]!.tokens.map(token => token.wordIndex))
      .toEqual([2, 3, 4]);
  });

  it('only adds explicit reviewed forms to empty positions and respects a withheld annotation', () => {
    const chapters = sweteXmlToChapters(xml, book);
    const reviewed = new Map<string, LxxAnnotation>([
      ['οἶκον'.normalize('NFD'), ['οἶκος', 'masc acc sg', 'noun', 'reviewed']],
      ['εἰσ'.normalize('NFD'), ['εἰς', '', 'preposition', 'reviewed']],
    ]);
    const normal = alignLxxMorphology('001', chapters, source, [], reviewed);
    expect(sweteXmlToChapters(xml, book, normal.data)[0]!.verses[2]!.tokens[4]!.lemma).toBe('οἶκον');
    const withheld = alignLxxMorphology('001', chapters, [], [{
      ref: '1:5a', index: 5, word: 'οἶκον', annotation: null, note: 'An editor withheld the annotation.',
    }], reviewed);
    expect(sweteXmlToChapters(xml, book, withheld.data)[0]!.verses[2]!.tokens).toMatchObject([
      { wordIndex: 3, lemma: 'εἰς', pos: 'preposition' },
    ]);
  });

  it('uses repeated exact attestations for isolated words and withholds disputed lemmas', () => {
    const chapters = sweteXmlToChapters(xml.replace('καὶ ἔστιν οὗ νῦν λόγος.', 'λέγει.'), book);
    const examples = Array.from({ length: 5 }, (_, i) => {
      const verse = upstream(`Gen 3:${i + 1}`, 'λέγει');
      Object.assign(verse.words[0]!, { lemma: 'λέγω', parsing: 'pres ind act 3rd sg' });
      return verse;
    });
    const target = (input: typeof examples) => alignLxxMorphology('001', chapters, input).data.verses['1:2'];
    expect(target(examples.slice(0, 4))).toBeUndefined();
    expect(target(examples)).toBeDefined();
    const conflict = upstream('Gen 3:6', 'λέγει');
    expect(target([...examples, conflict])).toBeUndefined();
    examples[4]!.words[0]!.parsing = 'pres ind mid/pass 2nd sg';
    const reviewed = alignLxxMorphology('001', chapters, examples).data;
    expect(reviewed.entries).toContainEqual(['λέγω', 'pres ind act 3rd sg or pres ind mid/pass 2nd sg', 'verb', 'medium']);
  });

  it('uses gap forms only for words nothing else parses', () => {
    const chapters = sweteXmlToChapters(xml, book);
    const plain = alignLxxMorphology('001', chapters, source).data;
    const words = chapters.flatMap((c) => c.verses.flatMap((v) => v.editionText!.text.split(' ')
      .map((chunk) => lxxWordParts(chunk)?.word).filter((word): word is string => Boolean(word))));
    const gaps = new Map(words.map((word) => [spelling(word), ['gap', '', 'particle', 'medium'] as LxxAnnotation]));
    const filled = alignLxxMorphology('001', chapters, source, [], new Map(), undefined, undefined, undefined, undefined, gaps).data;
    let added = 0;
    for (const [ref, [, ids]] of Object.entries(filled.verses)) {
      ids.forEach((id, index) => {
        const before = plain.verses[ref]?.[1][index];
        if (before) expect(filled.entries[id - 1]).toEqual(plain.entries[before - 1]);
        else if (id) { expect(filled.entries[id - 1]![0]).toBe('gap'); added++; }
      });
    }
    expect(added).toBeGreaterThan(0);
  });

  it('supports native named sections and compound verse labels for later books', () => {
    const esther = { ...book, num: 17, name: 'Esther', chapterLabels: ['prologue'] };
    const text = xml.replace('n="1"', 'n="prologue"').replace('n="5a"', 'n="5a1"');
    const chapters = sweteXmlToChapters(text, esther);
    const { data } = alignLxxMorphology('019', chapters, source);
    expect(chapters[0]).toMatchObject({ chapter: 1, chapterLabel: 'prologue' });
    expect(chapters[0]!.verses[2]!.ref).toBe('Esther prologue:5a1');
    expect(data.verses['prologue:5a1']).toBeDefined();
  });

  it('applies word-checked editorial overrides and rejects stale corrections', () => {
    const chapters = sweteXmlToChapters(xml, book);
    const correction = {
      ref: '1:2', index: 3, word: 'οὗ', annotation: ['ὅς', 'gen sg', 'pronoun'] as [string, string, string],
      note: 'Swete reads the relative pronoun.',
    };
    const { data } = alignLxxMorphology('001', chapters, source, [correction]);
    const [chapter] = sweteXmlToChapters(xml, book, data);
    expect(chapter!.verses[1]!.tokens[2]).toMatchObject({
      lemma: 'ὅς', lxxAnnotation: { confidence: 'reviewed' },
    });
    expect(() => alignLxxMorphology('001', chapters, source, [{ ...correction, word: 'οὐ' }]))
      .toThrow('Stale correction');
  });
});
