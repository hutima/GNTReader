import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Testament } from '@/domain/schema';
import { bookInfo, booksOf, type BookInfo } from '@/io/books';
import { ENGLISH_LXX_BOOKS } from '@/io/englishLxx';
import { LXX_BOOKS, type OtEdition } from '@/io/lxxBooks';
import { useAppStore } from '@/state/store';

type PickerEdition = 'gnt' | 'hebrew' | 'lxx' | 'bsb';

/** The English Bible has both testaments in one list, with English chapter counts. */
const ENGLISH_BOOKS: BookInfo[] = (['ot', 'gnt'] as const).flatMap((testament) =>
  booksOf(testament).map((b) => bookInfo(testament, b.num, 'bsb') ?? b),
);

function sectionsOf(edition: PickerEdition): { heading?: string; books: readonly BookInfo[] }[] {
  if (edition === 'bsb') {
    return [
      { heading: 'Old Testament', books: ENGLISH_BOOKS.filter((b) => b.testament === 'ot') },
      { heading: 'Greek only books', books: ENGLISH_LXX_BOOKS },
      { heading: 'New Testament', books: ENGLISH_BOOKS.filter((b) => b.testament === 'gnt') },
    ];
  }
  return [{ books: edition === 'lxx' ? LXX_BOOKS : booksOf(edition === 'gnt' ? 'gnt' : 'ot') }];
}

/**
 * Book/chapter selector — a full-screen page with an edition segmented control,
 * book grid, then chapter grid. Two taps from anywhere to any chapter.
 */
export function BookPicker({ initialEdition }: { initialEdition?: OtEdition } = {}) {
  const currentTestament = useAppStore((s) => s.testament);
  const currentEdition = useAppStore((s) => s.edition);
  const currentBookNum = useAppStore((s) => s.bookNum);
  // The chapter actually scrolled to, not just last-navigated (FL-008) — so
  // the highlight below follows continuous-scroll reading, not just taps.
  const currentVisibleChapter = useAppStore((s) => s.visibleChapter);
  const navigate = useAppStore((s) => s.navigate);
  const openPanel = useAppStore((s) => s.openPanel);

  const readingEdition: PickerEdition =
    currentEdition === 'bsb' ? 'bsb' : currentTestament === 'gnt' ? 'gnt' : currentEdition;
  const [edition, setEdition] = useState<PickerEdition>(initialEdition ?? readingEdition);
  const sections = sectionsOf(edition);
  const goTo = (b: BookInfo, chapter: number) =>
    navigate(b.testament, b.num, chapter, undefined, edition === 'gnt' ? 'hebrew' : edition);
  const isCurrentBook = (b: BookInfo) =>
    edition === readingEdition && b.testament === currentTestament && b.num === currentBookNum;
  // In English both testaments are listed, so a book number alone is not enough.
  const [picked, setPicked] = useState<{ testament: Testament; num: number } | null>(null);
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
    // The English list is long: start at the one being read.
    if (!picked && edition === 'bsb') {
      bodyRef.current?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'center' });
    }
    // A step change can remove the focused button; keep focus inside.
    if (!pageRef.current?.contains(document.activeElement)) pageRef.current?.focus();
  }, [picked, edition]);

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

  const book = picked
    ? sections.flatMap((s) => s.books).find((b) => b.testament === picked.testament && b.num === picked.num)
    : undefined;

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
            <button type="button" className="link" onClick={() => setPicked(null)}>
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
        <div className="segmented" role="tablist" aria-label="Edition">
          {([
            ['hebrew', 'Hebrew OT'],
            ['lxx', 'Greek OT (LXX)'],
            ['gnt', 'Greek NT'],
            ['bsb', 'English'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={edition === id}
              className={edition === id ? 'on' : ''}
              onClick={() => {
                setEdition(id);
                setPicked(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div ref={bodyRef} className="picker-body">
        {!book ? (
          sections.map(({ heading, books }) => (
            <section key={heading ?? edition} aria-label={heading}>
              {heading && <h3 className="picker-section">{heading}</h3>}
              <div className="grid books">
                {books.map((b) => {
                  const isCurrent = isCurrentBook(b);
                  return (
                    <button
                      key={b.num}
                      type="button"
                      className={isCurrent ? 'cell current' : 'cell'}
                      aria-current={isCurrent ? 'true' : undefined}
                      onClick={() => {
                        if (b.chapters === 1) {
                          goTo(b, 1);
                        } else {
                          setPicked({ testament: b.testament, num: b.num });
                        }
                      }}
                    >
                      {b.name}
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        ) : (
          <div className="grid chapters">
            {Array.from({ length: book.chapters }, (_, i) => i + 1).map((c) => {
              const isCurrent = isCurrentBook(book) && c === currentVisibleChapter;
              return (
                <button
                  key={c}
                  type="button"
                  className={isCurrent ? 'cell num current' : 'cell num'}
                  aria-current={isCurrent ? 'true' : undefined}
                  onClick={() => goTo(book, c)}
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
