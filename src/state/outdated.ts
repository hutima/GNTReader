import { create } from 'zustand';
import { downloadAllScripture, type DownloadProgress } from '@/io/download';
import { outdatedBooks, type OutdatedBooks } from '@/io/outdated';

interface OutdatedState {
  /** Undefined until the first check. */
  outdated?: OutdatedBooks;
  progress: DownloadProgress | null;
  /** The last download left some books as they were. */
  failed: boolean;
  /** The notice over the text was closed; Settings still shows it. */
  hidden: boolean;
  check(): Promise<void>;
  update(): Promise<void>;
  hide(): void;
}

/** Saved books that an update of the app has left behind. */
export const useOutdated = create<OutdatedState>((set, get) => ({
  progress: null,
  failed: false,
  hidden: false,
  async check() {
    set({ outdated: await outdatedBooks() });
  },
  async update() {
    if (get().progress) return;
    set({ progress: { done: 0, total: 0, label: '' }, failed: false });
    // Some may have been read again since the check.
    const { chapters } = await outdatedBooks();
    await downloadAllScripture({ only: chapters, onProgress: (progress) => set({ progress }) });
    // Without a connection the loader gives the old copy and reports no failure.
    const outdated = await outdatedBooks();
    set({ outdated, progress: null, failed: outdated.books > 0 });
  },
  hide: () => set({ hidden: true }),
}));
