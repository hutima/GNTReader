import { useState } from 'react';
import { bookInfo } from '@/io/books';
import { counterpartStart, LXX_BOOKS, type OtEdition } from '@/io/lxxBooks';
import { useAppStore } from '@/state/store';
import { usePwa } from '@/pwa/pwa';
import { BookPicker } from '@/ui/BookPicker';
import { DetailPanel } from '@/ui/DetailPanel';
import { Reader } from '@/ui/Reader';
import { SearchPanel } from '@/ui/SearchPanel';
import { SettingsPanel } from '@/ui/SettingsPanel';
import { StrongsPanel } from '@/ui/StrongsPanel';
import { TutorialModal } from '@/ui/TutorialModal';
import { UpdateModal } from '@/ui/UpdateModal';

const MODES = [
  { id: 'original', label: 'Original' },
  { id: 'gloss', label: 'Gloss' },
  { id: 'both', label: 'Both' },
] as const;

export default function App() {
  const { testament, edition, bookNum, visibleChapter, displayMode, panel, navigate } = useAppStore();
  const setDisplayMode = useAppStore((s) => s.setDisplayMode);
  const openPanel = useAppStore((s) => s.openPanel);
  const openSearch = useAppStore((s) => s.openSearch);
  const openSettings = useAppStore((s) => s.openSettings);
  const pwa = usePwa();
  const [pickerEdition, setPickerEdition] = useState<OtEdition>();
  const lxx = testament === 'ot' && edition === 'lxx';

  function switchEdition(next: OtEdition) {
    if (next === edition) return;
    const target = counterpartStart(bookNum, useAppStore.getState().visibleChapter, edition);
    if (target) {
      navigate('ot', target.bookNum ?? bookNum, target.chapter, target.verse, next);
    } else {
      setPickerEdition(next);
      openPanel('picker');
    }
  }

  const book = lxx ? LXX_BOOKS.find((entry) => entry.num === bookNum) : bookInfo(testament, bookNum);

  return (
    <div className="app">
      <header className="header">
        <button
          type="button"
          className="title-button"
          onClick={() => {
            setPickerEdition(undefined);
            openPanel(panel === 'picker' ? 'none' : 'picker');
          }}
          aria-haspopup="dialog"
        >
          {book
            ? (book.chapterLabels?.[visibleChapter - 1] === ''
              ? book.name
              : `${book.name} ${book.chapterLabels?.[visibleChapter - 1] ?? visibleChapter}`)
            : 'GNT Reader'} <span className="chev">▾</span>
        </button>
        <div className="header-spacer" />
        {testament !== 'ot' && (
          <div className="segmented compact" role="tablist" aria-label="Display mode">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={displayMode === m.id}
                className={displayMode === m.id ? 'on' : ''}
                onClick={() => setDisplayMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className="icon-button"
          aria-label="Morphology search"
          onClick={() => openSearch()}
        >
          🔍
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Settings"
          onClick={() => openSettings()}
        >
          ⚙️
        </button>
        {pwa.offline && <span className="badge">offline</span>}
      </header>

      {testament === 'ot' && (
        <div className="ot-edition-bar">
          <div className="segmented compact" role="group" aria-label="Old Testament edition">
            {([['hebrew', 'Hebrew'], ['lxx', 'Greek (LXX)']] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={edition === id}
                className={edition === id ? 'on' : ''}
                onClick={() => switchEdition(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {lxx && <span className="ot-edition-label">Swete</span>}
          <div className="header-spacer" />
          <div className="segmented compact" role="tablist" aria-label="Display mode">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={displayMode === m.id}
                className={displayMode === m.id ? 'on' : ''}
                onClick={() => setDisplayMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="content">
        <Reader key={edition} />
        <DetailPanel />
      </div>

      {panel === 'picker' && <BookPicker key={pickerEdition} initialEdition={pickerEdition} />}
      {panel === 'search' && <SearchPanel />}
      {panel === 'strongs' && <StrongsPanel />}
      {panel === 'settings' && <SettingsPanel />}

      <TutorialModal />
      <UpdateModal />
    </div>
  );
}
