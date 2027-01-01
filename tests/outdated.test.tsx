import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { outdatedBooks } from '@/io/outdated';
import { chapterKey, loadChapter } from '@/io/sources';
import { getCachedChapter, getCachedKeys } from '@/persistence/db';
import { useOutdated } from '@/state/outdated';
import { OutdatedNotice } from '@/ui/OutdatedNotice';

vi.mock('@/persistence/db', async (original) => ({
  ...(await original<typeof import('@/persistence/db')>()), getCachedKeys: vi.fn(), getCachedChapter: vi.fn(),
}));
vi.mock('@/io/sources', async (original) => ({
  ...(await original<typeof import('@/io/sources')>()), loadChapter: vi.fn(),
}));

let keys: Set<string>;
beforeEach(() => {
  keys = new Set([
    'macula-greek-sblgnt-lowfat-v3/19/1', 'macula-greek-sblgnt-lowfat-v5/19/2', // old, twice
    'macula-greek-sblgnt-lowfat-v3/4/1', chapterKey('gnt', 4, 1), // read again
    'macula-hebrew-wlc-lowfat-v2/1/2', 'macula-hebrew-wlc-lowfat-v2/1/3', chapterKey('ot', 1, 3),
    chapterKey('ot', 32, 1, 'lxx'), // the same key, but other files
    'berean-standard-bible-ot-lines-v2/1/1',
  ]);
  vi.mocked(getCachedKeys).mockImplementation(async () => keys);
  vi.mocked(getCachedChapter).mockResolvedValue(undefined);
  vi.mocked(loadChapter).mockReset();
  useOutdated.setState({ outdated: undefined, progress: null, failed: false, hidden: false });
});

describe('saved books from an older version', () => {
  it('finds the chapters that were not read again', async () => {
    const { chapters, books } = await outdatedBooks();
    expect(books).toBe(3);
    expect([...chapters.gnt]).toEqual([[19, [1, 2]]]);
    expect([...chapters.hbo]).toEqual([[1, [2]]]);
    expect([...chapters.lxx]).toEqual([[32, [1]]]);
    vi.mocked(getCachedChapter).mockResolvedValue({} as never);
    expect((await outdatedBooks()).chapters.lxx.size).toBe(0);
  });

  it('downloads only those, then goes away', async () => {
    vi.mocked(loadChapter).mockImplementation(async (testament, book, chapter, edition) => {
      if (testament === 'gnt') for (const c of [1, 2]) keys.add(chapterKey('gnt', book, c));
      else if (edition === 'lxx') vi.mocked(getCachedChapter).mockResolvedValue({} as never);
      else keys.add(chapterKey('ot', book, chapter));
      return undefined as never;
    });
    render(<OutdatedNotice inSettings />);
    await userEvent.click(await screen.findByRole('button', { name: /^Download again/ }));
    await vi.waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    expect(vi.mocked(loadChapter).mock.calls).toEqual([['gnt', 19, 13], ['ot', 1, 2], ['ot', 32, 1, 'lxx']]);
  });

  it('says so when the old copies are still there', async () => {
    vi.mocked(loadChapter).mockResolvedValue(undefined as never); // the old copy, offline
    render(<OutdatedNotice inSettings />);
    await userEvent.click(await screen.findByRole('button', { name: /^Download again/ }));
    expect(await screen.findByText(/3 saved books could not be updated/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
