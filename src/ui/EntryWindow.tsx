import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Corpus } from '@/io/download';
import type { SearchQuery } from '@/search/morphology';
import { useAppStore } from '@/state/store';
import { CORPORA, EXAMPLES, type BookUse } from './bookUses';
import { useTestamentSearch } from './useTestamentSearch';

const hasMore = (book: BookUse) => book.passages.length === EXAMPLES && book.count > EXAMPLES;

/** One testament of a word: the arrow folds the list, the title searches the testament, and "All" one book. */
export function Testament({ corpus, books, query }: { corpus: Corpus; books: BookUse[]; query: SearchQuery }) {
  const navigate = useAppStore(s => s.navigate);
  const openSearch = useAppStore(s => s.openSearch);
  const [open, setOpen] = useState(true);
  const [searchAll, prompt] = useTestamentSearch(corpus);
  if (!books.length) return null;
  const { title, name, testament, edition } = CORPORA[corpus];
  const total = books.reduce((sum, book) => sum + book.count, 0).toLocaleString();

  return (
    <section className="entry-testament" aria-label={title}>
      <h3>
        <button type="button" className="entry-fold" aria-expanded={open} aria-label={`${name} books`}
          onClick={() => setOpen(!open)}>{open ? '▾' : '▸'}</button>
        <button type="button" className="link" aria-label={`Search all ${total} in the ${name}`}
          onClick={() => void searchAll(query)}>{title} ({total})</button>
      </h3>
      {open && books.map(book => (
        <div key={book.num} className="entry-book">
          <h4>{book.name} ({book.count.toLocaleString()})</h4>
          <ul className="lxx-nt-refs" aria-label={`Example ${book.name} passages`}>
            {book.passages.map(passage => (
              <li key={passage.label}>
                <button className="link" type="button" aria-label={`${book.name} ${passage.label}`}
                  onClick={() => navigate(testament, book.num, passage.chapter, passage.verse, edition)}>{passage.label}</button>
              </li>
            ))}
            {hasMore(book) && (
              <li>
                <button className="link entry-all" type="button" aria-label={`All ${book.count.toLocaleString()} in ${book.name}`}
                  onClick={() => openSearch(query, `${corpus}:${book.num}`)}>All {book.count.toLocaleString()}</button>
              </li>
            )}
          </ul>
        </div>
      ))}
      {prompt}
    </section>
  );
}

/** A window over a word list: the heading and Close stay put, the rest scrolls. */
export function EntryWindow({ label, heading, onClose, children }: {
  label: string; heading: ReactNode; onClose(): void; children: ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      opener?.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div className="modal-backdrop" onClick={event => { event.stopPropagation(); onClose(); }}>
      <div className="modal entry-modal" role="dialog" aria-modal="true" aria-label={label}
        onClick={event => event.stopPropagation()}>
        <div className="entry-modal-head">
          <h2 className="modal-title">{heading}</h2>
          <button type="button" className="mini" ref={closeRef} onClick={onClose}>Close</button>
        </div>
        <div className="entry-modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
