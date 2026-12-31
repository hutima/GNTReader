import { describe, expect, it } from 'vitest';
import { bookInfo } from '@/io/books';
import { bsbBookCode, bsbChapterUrl, bsbJsonToChapter, isEnglishSource } from '@/io/bsb';
import { counterpartStart } from '@/io/lxxBooks';

describe('Berean Standard Bible (BSB) adapter', () => {
  it('maps all 66 canonical OT and NT books to USFM codes', () => {
    expect(bsbBookCode('ot', 1)).toBe('GEN');
    expect(bsbBookCode('ot', 9)).toBe('1SA');
    expect(bsbBookCode('ot', 39)).toBe('MAL');
    expect(bsbBookCode('gnt', 1)).toBe('MAT');
    expect(bsbBookCode('gnt', 4)).toBe('JHN');
    expect(bsbBookCode('gnt', 27)).toBe('REV');
    expect(bsbChapterUrl('gnt', 4, 1)).toBe('https://bible.helloao.org/api/BSB/JHN/1.json');
  });

  it('parses BSB chapter JSON headings and verses while ignoring footnote markers', () => {
    const book = bookInfo('gnt', 4)!;
    const chapter = bsbJsonToChapter(
      {
        chapter: {
          number: 1,
          content: [
            { type: 'heading', content: ['The Beginning'] },
            { type: 'verse', number: 1, content: ['In the beginning was the Word.'] },
            {
              type: 'verse',
              number: 5,
              content: ['The Light shines in the darkness', { noteId: 0 }, ', and the darkness has not overcome it.'],
            },
          ],
        },
      },
      book,
      1,
    );
    expect(isEnglishSource(chapter.sourceId)).toBe(true);
    expect(chapter.verses).toHaveLength(2);
    expect(chapter.verses[0]?.editionText).toEqual({
      label: '1',
      heading: 'The Beginning',
      text: 'In the beginning was the Word.',
    });
    expect(chapter.verses[1]?.editionText?.text).toBe(
      'The Light shines in the darkness, and the darkness has not overcome it.',
    );
  });

  it('aligns BSB English OT chapters with LXX counterparts', () => {
    expect(counterpartStart(9, 1, 'bsb')).toEqual({ chapter: 1 });
    expect(counterpartStart(19, 23, 'bsb')).toEqual({ chapter: 22 });
    expect(counterpartStart(16, 2, 'bsb')).toEqual({ bookNum: 1018, chapter: 12 });
  });
});
