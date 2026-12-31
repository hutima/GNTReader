import { readFileSync, readdirSync } from 'node:fs';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReadingChapter, ReadingToken, ReadingVerse } from '@/domain/schema';
import { bookInfo } from '@/io/books';
import { chapterCacheKey } from '@/persistence/db';
import { greekBreak } from '@/ui/greekLayout';
import { bsbJsonToChapter, bsbBookCode } from '@/io/bsb';
import { loadBsbInterlinear, type BsbPair } from '@/io/bsbInterlinear';
import { loadChapter } from '@/io/sources';
import { VerseView } from '@/ui/VerseView';

vi.mock('@/io/sources', () => ({ loadChapter: vi.fn() }));

const word = (wordIndex: number, surface: string) =>
  ({ id: `t${wordIndex}`, language: 'grc', chapter: 1, verse: 1, wordIndex, subIndex: 0, surface }) as ReadingToken;
const chapterOf = (tokens: ReadingToken[]) => ({ verses: [{ tokens }] }) as ReadingChapter;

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

  it('is version 2 and places every original word exactly once', () => {
    const wrong: string[] = [];
    for (const file of readdirSync('public/bsb-interlinear')) {
      const book = read(file.replace('.json', ''));
      expect(book.version).toBe(2);
      for (const [chapter, verses] of Object.entries(book.chapters)) {
        for (const [verse, pairs] of Object.entries(verses)) {
          // Nehemiah 7:68 has English only: the Hebrew text lacks the verse.
          const places = pairs.flatMap(([, original, ...at]) => ((original ? original.split(' ').length : 0) === at.length ? at : [0]));
          if (places.sort((a, b) => a - b).some((place, i) => place !== i + 1)) wrong.push(`${file} ${chapter}:${verse}`);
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
    expect(john['3']!['16']).toContainEqual(['shall not perish', 'μὴ ἀπόληται', expect.any(Number), expect.any(Number)]);
    expect(john['3']!['16']!.slice(0, 3).map((pair) => pair.slice(0, 2))).toEqual([['For', 'γὰρ'], ['', 'ὁ'], ['God', 'Θεὸς']]);
    expect(read('GEN').chapters['1']!['1']![0]![0]).toBe('In the beginning');
    expect(read('LUK').chapters['1']!['18']![0]!.slice(0, 2)).toEqual(['“How', 'Κατὰ τί']);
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

  it('keeps the BSB title, lines, indents and stanza in both English views', () => {
    const chapter = bsbJsonToChapter({ chapter: { content: [
      { type: 'verse', number: 1, content: [
        { text: 'A Psalm of David, when he fled from his son Absalom.', descriptive: true },
        { lineBreak: true }, { text: 'O LORD, how my foes have increased!', poem: 1 },
        { text: 'How many rise up against me!', poem: 2 },
      ] },
      { type: 'line_break' },
      { type: 'verse', number: 2, content: [{ text: 'Many say of me,', poem: 1 },
        { text: '“God will not deliver him.”', poem: 2 }, 'Selah', { noteId: 5 }] },
    ] } }, bookInfo('ot', 19)!, 3);
    const [verse, next] = chapter.verses;
    expect(chapterCacheKey(chapter.sourceId, 19, 3)).not.toBe(chapter.sourceId + '/19/3');
    expect(greekBreak(verse, next!)).toBe('paragraph');
    expect(next!.editionText!.lines?.[1]?.text).toBe('“God will not deliver him.” Selah');
    const props = {
      verse: verse!, mode: 'original', selectedId: null, selectedClauseId: null, syntaxOn: false, vocabOn: false,
      holdToSelect: true, knownLexemes: new Set<string>(), knownParses: new Set<string>(), onMark: vi.fn(), onSelect: vi.fn(),
    } as const;
    const { container, rerender } = render(<VerseView {...props} />);
    expect(container.querySelector('.psalm-title')).toHaveTextContent('Absalom.');
    expect(container.querySelector('.poetry-line-1')).toHaveTextContent('O LORD');
    expect(container.querySelector('.poetry-line-2')).toHaveTextContent('How many');
    const pairs = read('PSA').chapters['3']!['1']!;
    rerender(<VerseView {...props} mode="both" bsbPairs={pairs} />);
    expect(container.querySelectorAll('.bsb-pair')).toHaveLength(pairs.length);
    expect(container.querySelector('.psalm-title')).toHaveTextContent('Absalom.');
    expect(container.querySelector('.poetry-line-2 .bsb-pair')).toHaveTextContent('How many');
  });

  it('keeps a poetry line whole where a footnote or quotation mark cuts it', () => {
    const chapter = bsbJsonToChapter({ chapter: { content: [
      { type: 'verse', number: 9, content: [
        { text: 'You called for many arrows.', poem: 1 }, 'Selah', { text: 'You split', poem: 1 }, { noteId: 1 },
        { text: 'the earth with rivers.', poem: 1 }, { noteId: 2 }, { text: '”', poem: 2 },
      ] },
    ] } }, bookInfo('ot', 35)!, 3);
    expect(chapter.verses[0]!.editionText!.lines).toEqual([
      { text: 'You called for many arrows. Selah', indent: 1 },
      { text: 'You split the earth with rivers.”', indent: 1 },
    ]);
  });

  it('shows no empty line in Gloss mode where a phrase runs over a whole line', () => {
    const verse = {
      id: 'english-lxx:Sirach 3:26', testament: 'ot', language: 'grc', book: 'Sirach', bookNum: 34,
      chapter: 3, verse: 26, ref: 'Sirach 3:26', tokens: [],
      editionText: { label: '26', heading: '', text: 'One two. Three.', lines: [{ text: 'One two.', indent: 1 }, { text: 'Three.', indent: 2 }] },
    } as unknown as ReadingVerse;
    const { container } = render(<VerseView verse={verse} mode="both" selectedId={null} selectedClauseId={null} syntaxOn={false}
      vocabOn={false} holdToSelect knownLexemes={new Set()} knownParses={new Set()} onMark={vi.fn()} onSelect={vi.fn()}
      bsbPairs={[['One two. Three.', 'α', 1]]} />);
    expect(container.querySelectorAll('.poetry-line')).toHaveLength(1);
    expect(container).toHaveTextContent('Three.');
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

  it('opens the tapped original word, and says so when there is none', async () => {
    const verse = {
      id: 'berean-standard-bible-gnt:John 1:1', testament: 'gnt', language: 'grc', book: 'John', bookNum: 4,
      chapter: 1, verse: 1, ref: 'John 1:1', tokens: [], editionText: { label: '1', heading: '', text: 'x' },
    } as ReadingVerse;
    vi.mocked(loadChapter).mockResolvedValue(chapterOf([word(1, 'Ἐν'), word(2, 'ἀρχῇ')]));
    const onSelect = vi.fn();
    const props = {
      verse, mode: 'gloss', selectedClauseId: null, syntaxOn: false, vocabOn: false, holdToSelect: true,
      knownLexemes: new Set<string>(), knownParses: new Set<string>(), onMark: () => {}, onSelect,
      bsbPairs: [['In the beginning', 'Ἐν ἀρχῇ', 1, 2], ['missing', 'λόγος', 3]] as BsbPair[],
    } as const;
    const { container, rerender } = render(<VerseView {...props} selectedId={null} />);
    const [first, second] = Array.from(container.querySelectorAll<HTMLElement>('.bsb-pair'));
    fireEvent.click(first!.firstElementChild!);
    expect(first!.getAttribute('aria-busy')).toBe('true');
    await waitFor(() => expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 't2' })));
    expect(loadChapter).toHaveBeenCalledWith('gnt', 4, 1, 'hebrew');
    rerender(<VerseView {...props} selectedId="t2" />);
    expect(first!.classList.contains('selected')).toBe(true);
    fireEvent.click(first!.querySelector('[data-place="1"]')!);
    await waitFor(() => expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 't1' })));
    onSelect.mockClear();
    await act(async () => { fireEvent.keyDown(first!, { key: 'Enter' }); });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 't2' }));
    onSelect.mockClear();
    fireEvent.pointerDown(first!, { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(first!, { clientX: 40, clientY: 0 });
    fireEvent.click(first!);
    expect(first!.getAttribute('aria-busy')).toBeNull();
    await act(async () => { fireEvent.click(second!); });
    expect(screen.getByRole('status').textContent).toBe('Word details not available');
    expect(onSelect).not.toHaveBeenCalled();
  });
});
