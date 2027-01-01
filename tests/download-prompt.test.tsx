import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GreekHeadword } from '@/io/greekHeadwords';
import { missingBooks } from '@/io/download';
import { isBookDownloaded, loadChapter } from '@/io/sources';
import { useAppStore } from '@/state/store';
import { GreekEntryModal } from '@/ui/GreekEntryModal';

vi.mock('@/io/sources', () => ({ isBookDownloaded: vi.fn(), loadChapter: vi.fn() }));

const entry: GreekHeadword = {
  id: 'x', members: ['x'], lemma: 'λόγος', kind: 'shared', gloss: 'word', name: false, strongs: ['G3056'], headwords: ['λόγος'],
  nt: [[1, { 4: [1, [[1, 1]]] }, ['word'], ['nt:G3056:noun|λόγοσ'], null, false]],
  lxx: [['lxx:noun|λόγοσ', 'λόγος', 'matched', ['word'], { '001': [1, [[4, '4', '23']]] }]],
};
const openSearch = vi.fn();
const onClose = vi.fn();
const tapOt = () => userEvent.click(screen.getByRole('button', { name: /^Search all .* Old Testament/ }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadChapter).mockResolvedValue(undefined as never);
  useAppStore.setState({ openSearch } as never);
  render(<GreekEntryModal entry={entry} onClose={onClose} onOpenStrong={() => {}} />);
});

describe('a testament search over books that are not downloaded', () => {
  it('searches at once when the books with the word are on the device', async () => {
    vi.mocked(isBookDownloaded).mockImplementation(async (_testament, book) => book === 1);
    await tapOt();
    expect(openSearch).toHaveBeenCalledWith(expect.anything(), 'all-ot');
    expect(screen.queryByText('This search will be slow')).toBeNull();
  });

  it('warns with a size, and searches anyway when the download is declined', async () => {
    vi.mocked(isBookDownloaded).mockResolvedValue(false);
    await tapOt();
    expect(await screen.findByRole('button', { name: 'Download all (about 7 MB)' })).toBeInTheDocument();
    expect(openSearch).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Search anyway' }));
    expect(openSearch).toHaveBeenCalledWith(expect.anything(), 'all-ot');
    expect(loadChapter).not.toHaveBeenCalled();
  });

  it('downloads that testament only, then searches', async () => {
    vi.mocked(isBookDownloaded).mockResolvedValue(false);
    await tapOt();
    await userEvent.click(await screen.findByRole('button', { name: /^Download all/ }));
    await vi.waitFor(() => expect(openSearch).toHaveBeenCalledWith(expect.anything(), 'all-ot'));
    expect(vi.mocked(loadChapter).mock.calls.every(call => call[0] === 'ot' && call[3] === 'lxx')).toBe(true);
    expect(loadChapter).toHaveBeenCalledTimes((await missingBooks('lxx')).total);
  });

  it('does not search by itself when a book fails', async () => {
    vi.mocked(isBookDownloaded).mockResolvedValue(false);
    vi.mocked(loadChapter).mockRejectedValueOnce(new Error('offline'));
    await tapOt();
    await userEvent.click(await screen.findByRole('button', { name: /^Download all/ }));
    expect(await screen.findByText(/1 book could not be downloaded/)).toBeInTheDocument();
    expect(openSearch).not.toHaveBeenCalled();
  });

  it('Escape closes the warning and keeps the word open', async () => {
    vi.mocked(isBookDownloaded).mockResolvedValue(false);
    await tapOt();
    await screen.findByText('This search will be slow');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByText('This search will be slow')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });
});
