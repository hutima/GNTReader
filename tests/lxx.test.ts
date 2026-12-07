import { describe, expect, it, vi } from 'vitest';
import { LXX_BOOKS, LXX_SOURCE, counterpartStart, lxxBookUrl } from '@/io/lxxBooks';
import { sweteXmlToChapters } from '@/io/lxx';
import { chapterKey, clearMemoryCache, loadChapter } from '@/io/sources';

const XML = `<TEI xmlns="http://www.tei-c.org/ns/1.0"><text><body>
  <div subtype="chapter" n="1"><head>I</head>
    <lg><l>Ψαλμὸς</l><note>B</note></lg>
    <div subtype="verse" n="5a"><p>ἐν <note>apparatus</note> ἀρχῇ</p></div>
    <div subtype="verse" n="9"><p>καί</p></div>
    <div subtype="verse" n="5b"><p>λόγος.</p></div>
  </div></body></text></TEI>`;

describe('Swete reading edition', () => {
  it('preserves Greek, headings, verse suffixes, and source order', () => {
    const [chapter] = sweteXmlToChapters(XML, { ...LXX_BOOKS[0]!, chapters: 1 });
    expect(chapter).toMatchObject({ sourceId: LXX_SOURCE, testament: 'ot', language: 'grc' });
    expect(chapter!.verses.map((verse) => verse.editionText)).toEqual([
      { label: '5a', heading: 'Ψαλμὸς', text: 'ἐν ἀρχῇ' },
      { label: '9', heading: '', text: 'καί' },
      { label: '5b', heading: '', text: 'λόγος.' },
    ]);
  });

  it('requires a complete, ordered set of chapters', () => {
    expect(() => sweteXmlToChapters(XML, LXX_BOOKS[0]!)).toThrow('Incomplete Greek text');
  });

  it('keeps the Hebrew and Greek chapter caches separate and deduplicates a Greek book load', async () => {
    const xml = XML.replace('n="1"><head>I</head>', 'n="CHAPTER"><head>I</head>');
    const body = `<root>${Array.from({ length: 50 }, (_, i) =>
      xml.replace('CHAPTER', String(i + 1))).join('')}</root>`;
    const upstream = lxxBookUrl(1);
    const fetch = vi.fn(async (url: string) => url === upstream
      ? new Response(body)
      : new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetch);
    clearMemoryCache();
    try {
      expect(chapterKey('ot', 1, 1, 'lxx')).not.toBe(chapterKey('ot', 1, 1));
      const [first, second] = await Promise.all([
        loadChapter('ot', 1, 1, 'lxx'),
        loadChapter('ot', 1, 2, 'lxx'),
      ]);
      expect(first).toMatchObject({ sourceId: LXX_SOURCE, chapter: 1 });
      expect(second).toMatchObject({ sourceId: LXX_SOURCE, chapter: 2 });
      expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual([
        '/lxx-morph/001.json',
        '/lxx/tlg0527.tlg001.1st1K-grc1.xml',
        upstream,
      ]);
    } finally {
      clearMemoryCache();
      vi.unstubAllGlobals();
    }
  });

  it('maps chapter openings across combined Psalms and moved Jeremiah passages', () => {
    expect(counterpartStart(19, 23, 'hebrew')).toEqual({ chapter: 22 });
    expect(counterpartStart(19, 22, 'lxx')).toEqual({ chapter: 23 });
    expect(counterpartStart(19, 10, 'hebrew')).toEqual({ chapter: 9, verse: 22 });
    expect(counterpartStart(19, 116, 'hebrew')).toEqual({ chapter: 114 });
    expect(counterpartStart(19, 151, 'lxx')).toBeUndefined();
    expect(counterpartStart(24, 31, 'hebrew')).toEqual({ chapter: 38 });
    expect(counterpartStart(24, 38, 'lxx')).toEqual({ chapter: 31 });
    expect(counterpartStart(24, 46, 'hebrew')).toEqual({ chapter: 26, verse: 2 });
    expect(counterpartStart(2, 1, 'hebrew')).toBeUndefined();
  });
});
