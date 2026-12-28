import { useEffect, useRef, useState } from 'react';
import type { Testament } from '@/domain/schema';
import { booksOf } from '@/io/books';
import { LXX_BOOKS } from '@/io/lxxBooks';
import { useAppStore } from '@/state/store';
import { useSheetDrag } from './useSheetDrag';

/**
 * Book/chapter selector — a modal sheet with a testament segmented control,
 * book grid, then chapter grid. Two taps from anywhere to any chapter.
 */
export function BookPicker({ initialEdition }: { initialEdition?: 'hebrew' | 'lxx' } = {}) {
  const currentTestament = useAppStore((s) => s.testament);
  const currentEdition = useAppStore((s) => s.edition);
  const currentBookNum = useAppStore((s) => s.bookNum);
  // The chapter actually scrolled to, not just last-navigated (FL-008) — so
  // the highlight below follows continuous-scroll reading, not just taps.
  const currentVisibleChapter = useAppStore((s) => s.visibleChapter);
  const navigate = useAppStore((s) => s.navigate);
  const openPanel = useAppStore((s) => s.openPanel);

  const [edition, setEdition] = useState<'gnt' | 'hebrew' | 'lxx'>(
    initialEdition ?? (currentTestament === 'gnt' ? 'gnt' : currentEdition === 'lxx' ? 'lxx' : 'hebrew'),
  );
  const testament: Testament = edition === 'gnt' ? 'gnt' : 'ot';
  const books = edition === 'lxx' ? LXX_BOOKS : booksOf(testament);
  const isCurrentEdition = testament === currentTestament && (testament === 'gnt' || edition === currentEdition);
  const goTo = (num: number, chapter: number) =>
    navigate(testament, num, chapter, undefined, edition === 'lxx' ? 'lxx' : 'hebrew');
  const [bookNum, setBookNum] = useState<number | null>(null);
  const sheetRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (sheetRef.current) sheetRef.current.scrollTop = 0;
  }, [bookNum, edition]);

  const { grabberProps, sheetStyle } = useSheetDrag(() => openPanel('none'));

  const book = books.find((b) => b.num === bookNum);

  return (
    <div className="sheet-backdrop" onClick={() => openPanel('none')}>
      <section
        ref={sheetRef}
        className="panel-sheet"
        role="dialog"
        aria-label="Choose book and chapter"
        onClick={(e) => e.stopPropagation()}
        style={sheetStyle}
      >
        <div className="grabber" {...grabberProps} />
        <div className="panel-desktop-actions">
          <button
            type="button"
            className="close"
            aria-label="Close book picker"
            onClick={() => openPanel('none')}
          >
            ✕
          </button>
        </div>
        <div className="segmented" role="tablist" aria-label="Testament">
          {([
            ['hebrew', 'Hebrew OT'],
            ['lxx', 'Greek OT (LXX)'],
            ['gnt', 'Greek NT'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={edition === id}
              className={edition === id ? 'on' : ''}
              onClick={() => {
                setEdition(id);
                setBookNum(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {!book ? (
          <div className="grid books">
            {books.map((b) => {
              const isCurrent = isCurrentEdition && b.num === currentBookNum;
              return (
                <button
                  key={b.num}
                  type="button"
                  className={isCurrent ? 'cell current' : 'cell'}
                  aria-current={isCurrent ? 'true' : undefined}
                  onClick={() => {
                    if (b.chapters === 1) {
                      goTo(b.num, 1);
                    } else {
                      setBookNum(b.num);
                    }
                  }}
                >
                  {b.name}
                </button>
              );
            })}
          </div>
        ) : (
          <>
            <div className="picker-bar">
              <button type="button" className="link" onClick={() => setBookNum(null)}>
                ‹ Books
              </button>
              <strong>{book.name}</strong>
            </div>
            <div className="grid chapters">
              {Array.from({ length: book.chapters }, (_, i) => i + 1).map((c) => {
                const isCurrent =
                  isCurrentEdition &&
                  book.num === currentBookNum &&
                  c === currentVisibleChapter;
                return (
                  <button
                    key={c}
                    type="button"
                    className={isCurrent ? 'cell num current' : 'cell num'}
                    aria-current={isCurrent ? 'true' : undefined}
                    onClick={() => goTo(book.num, c)}
                  >
                    {book.chapterLabels?.[c - 1] ?? c}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
