import { existsSync, readFileSync } from 'node:fs';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { loadBsbInterlinear } from '@/io/bsbInterlinear';
import { ENGLISH_LXX_BOOKS, englishOfLxx, loadEnglishLxxChapter, lxxOfEnglish } from '@/io/englishLxx';
import { LXX_BOOKS } from '@/io/lxxBooks';
import { useAppStore } from '@/state/store';

const book = (num: number) => ENGLISH_LXX_BOOKS.find((b) => b.num === num)!;

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const path = `public/${String(url).replace(/^.*?\/(?=english-lxx|lxx)/, '').replace(/\?.*/, '')}`;
    return existsSync(path) ? new Response(readFileSync(path, 'utf8')) : new Response('', { status: 404 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('English for the Greek only books', () => {
  it('gives every LXX book outside the BSB an English text with its chapters', async () => {
    for (const b of LXX_BOOKS) if (b.num > 1000 && ![1008, 1018].includes(b.num)) expect(englishOfLxx(b.num, 1), b.name).toBeDefined();
    for (const b of ENGLISH_LXX_BOOKS) {
      const back = lxxOfEnglish(b.num, 1)!;
      expect(englishOfLxx(back.bookNum, back.chapter)).toEqual({ bookNum: b.num, chapter: 1 });
      for (let c = 1; c <= b.chapters; c++) {
        const chapter = await loadEnglishLxxChapter(b, c);
        expect(chapter.verses.length, `${b.name} ${c}`).toBeGreaterThan(0);
        expect(chapter.chapterLabel ?? '').toBe(b.chapterLabels?.[c - 1] ?? String(c));
        expect(new Set(chapter.verses.map((v) => v.id)).size).toBe(chapter.verses.length);
        for (const v of chapter.verses) expect(v.editionText!.text, v.ref).not.toMatch(/[{}|\\]|\s{2}|\p{Script=Greek}/u);
      }
    }
  });

  it('keeps Greek and English at the same place where the two share no number', () => {
    expect(englishOfLxx(19, 151)).toEqual({ bookNum: 1027, chapter: 1 });
    expect(englishOfLxx(19, 23)).toBeUndefined();
    expect(englishOfLxx(17, 4)).toEqual({ bookNum: 1019, chapter: 4 });
    expect(lxxOfEnglish(1027, 1)).toEqual({ bookNum: 19, chapter: 151 });
    expect(lxxOfEnglish(17, 4)).toBeUndefined();
  });

  it('places every Greek word of a machine translation once', async () => {
    const { chapters } = await loadBsbInterlinear('ot', 1056);
    expect(Object.keys(chapters)).toHaveLength(book(1056).chapters);
    for (const verses of Object.values(chapters)) {
      for (const pairs of Object.values(verses)) {
        const places = pairs.flatMap(([, , ...at]) => at).sort((a, b) => a - b);
        expect(places).toEqual(places.map((_, i) => i + 1));
      }
    }
  });

  it('links phrases across WEB verse boundaries to the matching Swete words', async () => {
    const macc = await loadBsbInterlinear('ot', 1023);
    const sirach = await loadBsbInterlinear('ot', 1034);
    expect(macc.chapters['9']!['12']).toContainEqual(['sounded', 'ἐσάλπισαν', 21]);
    expect(sirach.chapters['7']!['16a']).toContainEqual(['Remember', 'μνήσθητι', 7]);
    expect(sirach.chapters['7']!['17a']).toContainEqual(['Humble', 'ταπείνωσον', 1]);
    expect(sirach.chapters['38']!['34']).toContainEqual(['meditates', 'διανοουμένου', 19]);
  });

  it('keeps WEB lines and stanza gaps without changing the English wording', async () => {
    const song = await loadEnglishLxxChapter(book(1027), 1);
    expect(song.verses[0]!.editionText!.lines?.map(l => l.indent)).toEqual([1, 2, 2]);
    const sirach = await loadEnglishLxxChapter(book(1034), 1);
    expect(sirach.verses.some(v => v.editionText!.gapBefore)).toBe(true);
    for (const v of [...song.verses, ...sirach.verses]) {
      const { lines, text } = v.editionText!;
      if (lines) expect(lines.map(l => l.text).join(' ')).toBe(text);
    }
  });

  it('warns while a machine translation is open, and only then', async () => {
    useAppStore.setState({ testament: 'ot', edition: 'bsb', bookNum: 1058, chapter: 1, visibleChapter: 1, tutorialOpen: false });
    render(<App />);
    expect(screen.getByRole('note')).toHaveTextContent('Machine translation');
    await screen.findByText(/Habal|Abal/);
    act(() => useAppStore.getState().navigate('ot', 1059, 1, undefined, 'bsb'));
    await waitFor(() => expect(screen.queryByRole('note')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Greek (LXX)' }));
    expect(useAppStore.getState()).toMatchObject({ edition: 'lxx', bookNum: 1059, chapter: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(useAppStore.getState()).toMatchObject({ edition: 'bsb', bookNum: 1059, chapter: 1 });
  });
});
