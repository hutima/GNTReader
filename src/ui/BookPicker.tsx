import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Testament } from '@/domain/schema';
import { booksOf } from '@/io/books';
import { LXX_BOOKS } from '@/io/lxxBooks';
import { useAppStore } from '@/state/store';

/**
 * Book/chapter selector — a full-screen page with a testament segmented control,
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
  const pageRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Move focus in on open, and hand it back to the opening button on close.
  useEffect(() => {
    const opener = document.activeElement;
    pageRef.current?.focus();
    return () => {
      // Safari does not focus a clicked button, so fall back to the title button.
      const target =
        opener instanceof HTMLElement && opener !== document.body && opener.isConnected
          ? opener
          : document.querySelector<HTMLElement>('.title-button');
      target?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    // A step change can remove the focused button; keep focus inside.
    if (!pageRef.current?.contains(document.activeElement)) pageRef.current?.focus();
  }, [bookNum, edition]);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      openPanel('none');
      return;
    }
    if (e.key !== 'Tab') return;
    const buttons = pageRef.current?.querySelectorAll('button');
    const first = buttons?.[0];
    const last = buttons?.[buttons.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === pageRef.current)) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first?.focus();
    }
  }

  const book = books.find((b) => b.num === bookNum);

  return (
    <div
      ref={pageRef}
      className="picker-page"
      role="dialog"
      aria-modal="true"
      aria-label="Choose book and chapter"
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <header className="picker-header">
        <div className="picker-title-row">
          {book && (
            <button type="button" className="link" onClick={() => setBookNum(null)}>
              ‹ Books
            </button>
          )}
          <h2 className="picker-title">{book ? book.name : 'Choose a book'}</h2>
          <button
            type="button"
            className="picker-close"
            aria-label="Close book picker"
            onClick={() => openPanel('none')}
          >
            ✕ Close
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
      </header>

      <div ref={bodyRef} className="picker-body">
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
        )}
      </div>
    </div>
  );
}
