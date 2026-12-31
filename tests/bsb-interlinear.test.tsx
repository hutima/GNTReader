import { readFileSync, readdirSync } from 'node:fs';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReadingVerse } from '@/domain/schema';
import { bsbBookCode } from '@/io/bsb';
import { loadBsbInterlinear, type BsbPair } from '@/io/bsbInterlinear';
import { VerseView } from '@/ui/VerseView';

type Book = { version: number; book: string; chapters: Record<string, Record<string, BsbPair[]>> };
const read = (code: string) => JSON.parse(readFileSync(`public/bsb-interlinear/${code}.json`, 'utf8')) as Book;
const english = (pairs: BsbPair[]) => pairs.map(([text]) => text).filter(Boolean).join(' ');

describe('BSB reverse interlinear', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('has a file for each of the 66 books and no table markers in the text', () => {
    const codes = [...Array.from({ length: 39 }, (_, i) => bsbBookCode('ot', i + 1)!), ...Array.from({ length: 27 }, (_, i) => bsbBookCode('gnt', i + 1)!)];
    expect(readdirSync('public/bsb-interlinear').sort()).toEqual(codes.map((code) => `${code}.json`).sort());
    const wrong: string[] = [];
    for (const code of codes) {
      for (const [chapter, verses] of Object.entries(read(code).chapters)) {
        for (const [verse, pairs] of Object.entries(verses)) {
          for (const [text] of pairs) if (/vvv|\. \. \.|[[\]{}<>]|^-$/u.test(text)) wrong.push(`${code} ${chapter}:${verse} ${text}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('keeps English order, joins shared words, and puts punctuation with its phrase', () => {
    const john = read('JHN').chapters;
    expect(english(john['3']!['16']!)).toBe(
      'For God so loved the world that He gave His one and only Son, that everyone who believes in Him shall not perish but have eternal life.',
    );
    expect(john['3']!['16']).toContainEqual(['shall not perish', 'μὴ ἀπόληται']);
    expect(john['3']!['16']!.slice(0, 3)).toEqual([['For', 'γὰρ'], ['', 'ὁ'], ['God', 'Θεὸς']]);
    expect(read('GEN').chapters['1']!['1']![0]![0]).toBe('In the beginning');
    expect(read('LUK').chapters['1']!['18']![0]).toEqual(['“How', 'Κατὰ τί']);
  });

  it('loads a book once and retries after a failure', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValue({ ok: true, json: async () => read('JUD') });
    vi.stubGlobal('fetch', fetchMock);
    await expect(loadBsbInterlinear('gnt', 26)).rejects.toThrow('503');
    const [a, b] = await Promise.all([loadBsbInterlinear('gnt', 26), loadBsbInterlinear('gnt', 26)]);
    expect(a).toBe(b);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('shows the original under each phrase, and plain English without the data', () => {
    const verse = {
      id: 'berean-standard-bible-gnt:John 1:1', testament: 'gnt', language: 'grc', book: 'John', bookNum: 4,
      chapter: 1, verse: 1, ref: 'John 1:1', tokens: [],
      editionText: { label: '1', heading: '', text: 'In the beginning was the Word' },
    } as ReadingVerse;
    const props = {
      verse, mode: 'both', selectedId: null, selectedClauseId: null, syntaxOn: false, vocabOn: false, holdToSelect: true,
      knownLexemes: new Set<string>(), knownParses: new Set<string>(), onMark: () => {}, onSelect: () => {},
    } as const;
    const { container, rerender } = render(<VerseView {...props} bsbPairs={read('JHN').chapters['1']!['1']} />);
    const first = container.querySelectorAll('.bsb-pair')[1]!;
    expect(first.textContent).toBe('the beginningἀρχῇ');
    expect(first.querySelector('.under')!.getAttribute('lang')).toBe('el');
    expect(container.querySelectorAll('.bsb-pair.untranslated')).toHaveLength(1);
    rerender(<VerseView {...props} />);
    expect(container.querySelector('.bsb-pair')).toBeNull();
    expect(container.textContent).toContain('In the beginning was the Word');
  });
});
