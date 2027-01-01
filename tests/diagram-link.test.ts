import { describe, expect, it } from 'vitest';
import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import { LXX_SOURCE, LXX_WORKS } from '@/io/lxxBooks';
import { diagramLink } from '@/ui/diagramLink';

const token: ReadingToken = {
  id: 't', sourceId: 'macula-greek-sblgnt-lowfat', testament: 'gnt', language: 'grc', book: 'Colossians', bookNum: 12,
  chapter: 1, verse: 8, wordIndex: 3, subIndex: 0, surface: 'δηλώσας', provenance: 'given',
};
const open = (t: Partial<ReadingToken>) => diagramLink({ ...token, ...t })?.split('#')[1];

describe('link to Scripture Diagrammer', () => {
  it('names source, book, chapter, verse and word', () => {
    expect(diagramLink(token)).toBe('https://hutima.github.io/ScriptureDiagrammer/#open=gnt:12:1:8:3');
    expect(open({ testament: 'ot', language: 'hbo', bookNum: 1 })).toBe('open=ot:1:1:8:3');
  });

  it('gives a Septuagint book by its work number and a verse by its label', () => {
    const { bookNum, work } = LXX_WORKS.find((item) => Number(item.work) !== item.bookNum)!;
    const lxx: Partial<ReadingToken> = {
      sourceId: LXX_SOURCE, testament: 'ot', bookNum,
      lxxAnnotation: { parsing: '', confidence: 'high', verseLabel: '8a' },
      syntax: { sentence: { id: 's', range: '1:8a', clause: 1 } },
    };
    const place = `open=lxx:${Number(work)}:1:8a`;
    expect(open(lxx)).toBe(place); // the verse is not at hand
    const printed = (text: string) =>
      diagramLink({ ...token, ...lxx }, { editionText: { label: '8a', text } } as ReadingVerse)?.split('#')[1];
    expect(printed('καὶ εἶπεν ὁ')).toBe(`${place}:3`);
    expect(printed('καὶ ¶ ὁ')).toBe(`${place}:2`); // a detached mark is no word
    expect(open({ ...lxx, syntax: undefined })).toBeUndefined();
  });
});
