import { useState } from 'react';
import { englishLxxBook, englishOfLxx, lxxOfEnglish, readerBook } from '@/io/englishLxx';
import { counterpartStart, type OtEdition } from '@/io/lxxBooks';
import { useAppStore } from '@/state/store';
import { usePwa } from '@/pwa/pwa';
import { BookPicker } from '@/ui/BookPicker';
import { ColorGuide } from '@/ui/ColorGuide';
import { VariantSheet } from '@/ui/VariantSheet';
import { DetailPanel } from '@/ui/DetailPanel';
import { OutdatedNotice } from '@/ui/OutdatedNotice';
import { Reader } from '@/ui/Reader';
import { SearchPanel } from '@/ui/SearchPanel';
import { SettingsPanel } from '@/ui/SettingsPanel';
import { StrongsPanel } from '@/ui/StrongsPanel';
import { TutorialModal } from '@/ui/TutorialModal';
import { UpdateModal } from '@/ui/UpdateModal';

const MODES = [
  { id: 'original', label: 'Original' },
  { id: 'both', label: 'Gloss' },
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
  const bsb = edition === 'bsb';

  function switchEdition(next: OtEdition) {
    if (next === edition) return;
    const ch = useAppStore.getState().visibleChapter;
    if (testament === 'gnt') {
      navigate('gnt', bookNum, ch, undefined, next);
      return;
    }
    const greek = edition === 'bsb' ? lxxOfEnglish(bookNum, ch) : undefined;
    const english = edition === 'lxx' && next === 'bsb' ? englishOfLxx(bookNum, ch) : undefined;
    if (english || (greek && next === 'lxx')) {
      const to = (english ?? greek)!;
      navigate('ot', to.bookNum, to.chapter, undefined, next);
      return;
    }
    if (!greek && ((edition === 'hebrew' && next === 'bsb') || (edition === 'bsb' && next === 'hebrew'))) {
      navigate('ot', bookNum, ch, undefined, next);
      return;
    }
    const target = greek ? counterpartStart(greek.bookNum, greek.chapter, 'lxx') : counterpartStart(bookNum, ch, edition);
    if (target) {
      navigate('ot', target.bookNum ?? bookNum, target.chapter, target.verse, next);
    } else {
      setPickerEdition(next);
      openPanel('picker');
    }
  }

  const book = readerBook(testament, bookNum, edition);
  const englishKind = englishLxxBook(testament, bookNum, edition)?.kind;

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
        <button
          type="button"
          className="icon-button"
          aria-label="Highlight colors"
          aria-haspopup="dialog"
          onClick={() => openPanel('colors')}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" />
            <path d="M12 11v6M12 7.2v.1" />
          </svg>
        </button>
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

      <div className="ot-edition-bar">
        {testament === 'ot' ? (
          <div className="segmented compact" role="group" aria-label="Old Testament edition">
            {([['hebrew', 'Hebrew'], ['lxx', 'Greek (LXX)'], ['bsb', 'English']] as const).map(([id, label]) => (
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
        ) : (
          <div className="segmented compact" role="group" aria-label="New Testament edition">
            {([['hebrew', 'Greek'], ['bsb', 'English']] as const).map(([id, label]) => (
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
        )}
        {lxx && <span className="ot-edition-label">Swete</span>}
        {bsb && <span className="ot-edition-label">{englishKind === 'web' ? 'WEB Updated' : englishKind === 'machine' ? 'Machine' : 'BSB'}</span>}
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

      <OutdatedNotice />
      <div className="content">
        <Reader key={edition} />
        <DetailPanel />
      </div>

      {panel === 'picker' && <BookPicker key={pickerEdition} initialEdition={pickerEdition} />}
      {panel === 'search' && <SearchPanel />}
      {panel === 'strongs' && <StrongsPanel />}
      {panel === 'settings' && <SettingsPanel />}
      {panel === 'colors' && <ColorGuide />}
      {panel === 'variant' && <VariantSheet />}

      <TutorialModal />
      <UpdateModal />
    </div>
  );
}
