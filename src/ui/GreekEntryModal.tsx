import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { GNT_BOOKS } from '@/io/books';
import { kindLabels, printed, type GreekHeadword } from '@/io/greekHeadwords';
import { LXX_BOOKS, LXX_WORKS } from '@/io/lxxBooks';
import { lxxGlossSource } from '@/io/lxxGlosses';
import { hebrewLoan } from '@/io/lxxHebrewLoans';
import { useAppStore } from '@/state/store';
import { HebrewLoan } from './HebrewLoan';

const glossSources = { editorial: 'GNT Reader', openlxx: 'Open LXX', tbesg: 'STEPBible TBESG' } as const;

interface Passage { label: string; chapter: number; verse: number | string }
interface BookUse { num: number; name: string; count: number; passages: Passage[] }

const byPlace = (a: Passage, b: Passage) => a.chapter - b.chapter ||
  String(a.verse).localeCompare(String(b.verse), 'en', { numeric: true });

/** Adds up the uses of each book over the spellings and parts of speech of one word. */
function bookUses(books: readonly { num: number; name: string }[], uses: Iterable<[num: number | undefined, count: number, passages: Passage[]]>): BookUse[] {
  const found = new Map<number, BookUse>(books.map(({ num, name }) => [num, { num, name, count: 0, passages: [] }]));
  for (const [num, count, passages] of uses) {
    const book = num === undefined ? undefined : found.get(num);
    if (!book) continue;
    book.count += count;
    for (const passage of passages) if (!book.passages.some(known => known.label === passage.label)) book.passages.push(passage);
  }
  return [...found.values()].filter(book => book.count > 0)
    .map(book => ({ ...book, passages: book.passages.sort(byPlace) }));
}

const lxxUses = (entry: GreekHeadword) => bookUses(LXX_BOOKS, entry.lxx.flatMap(([, , , , works]) =>
  Object.entries(works).map(([work, [count, refs]]): [number | undefined, number, Passage[]] => [
    LXX_WORKS.find(item => item.work === work)?.bookNum, count,
    refs.map(([chapter, chapterLabel, verse]) => ({ chapter, verse, label: chapterLabel ? `${chapterLabel}:${verse}` : verse })),
  ])));

const ntUses = (entry: GreekHeadword) => bookUses(GNT_BOOKS, entry.nt.flatMap(([, books]) =>
  Object.entries(books).map(([num, [count, refs]]): [number, number, Passage[]] => [
    Number(num), count, refs.map(([chapter, verse]) => ({ chapter, verse, label: `${chapter}:${verse}` })),
  ])));

/** The generator keeps three verses for each book, so a book with more uses than that may have further verses. */
const hasMore = (book: BookUse) => book.passages.length >= 3 && book.count > book.passages.length;

function Testament({ title, name, books, onOpen, onSearch }: {
  title: string; name: string; books: BookUse[]; onOpen(book: number, passage: Passage): void;
  /** Searches one book, or the testament. */
  onSearch(book?: number): void;
}) {
  if (!books.length) return null;
  const total = books.reduce((sum, book) => sum + book.count, 0);
  return (
    <details className="entry-testament" open>
      <summary>{title} ({total.toLocaleString()})</summary>
      {books.length > 1 && books.some(hasMore) && (
        <button className="link entry-all" type="button" onClick={() => onSearch()}>
          All {total.toLocaleString()} in the {name}
        </button>
      )}
      {books.map(book => (
        <div key={book.num} className="entry-book">
          <h4>{book.name} ({book.count.toLocaleString()})</h4>
          <ul className="lxx-nt-refs" aria-label={`Example ${book.name} passages`}>
            {book.passages.map(passage => (
              <li key={passage.label}>
                <button className="link" type="button" aria-label={`${book.name} ${passage.label}`}
                  onClick={() => onOpen(book.num, passage)}>{passage.label}</button>
              </li>
            ))}
            {hasMore(book) && (
              <li>
                <button className="link entry-all" type="button" aria-label={`All ${book.count.toLocaleString()} in ${book.name}`}
                  onClick={() => onSearch(book.num)}>All {book.count.toLocaleString()}</button>
              </li>
            )}
          </ul>
        </div>
      ))}
    </details>
  );
}

function EntryBody({ entry, onOpenStrong }: { entry: GreekHeadword; onOpenStrong(query: string): void }) {
  const navigate = useAppStore(s => s.navigate);
  const openSearch = useAppStore(s => s.openSearch);
  const ot = lxxUses(entry);
  const nt = ntUses(entry);
  const search = (target: string) => openSearch({
    text: entry.lemma, field: 'lemma',
    lexemes: [...entry.lxx.map(([id]) => id), ...entry.nt.flatMap(([, , , ids]) => ids)],
    lexemeBooks: [...ot.map(({ num }) => `lxx:${num}`), ...nt.map(({ num }) => `gnt:${num}`)],
  }, target);
  const loans = [...new Set(entry.lxx.flatMap(([id]) => hebrewLoan(id.slice(4)) ?? []))];
  const spellings = [...new Set(entry.lxx.map(([, lemma]) => printed(lemma)))].filter(lemma => lemma !== entry.lemma);
  const sources = new Set(entry.lxx.flatMap(([id]) => lxxGlossSource(id.slice(4)) ?? []));
  if (entry.nt.length) sources.add('tbesg');
  if (entry.senses) {
    sources.clear();
    sources.add('editorial');
  }
  return (
    <>
      {entry.senses
        ? <><p>(LXX) - {entry.senses.lxx}</p><p>(NT) - {entry.senses.nt}</p></>
        : <p>({kindLabels[entry.kind]}){entry.gloss && ` - ${entry.gloss}`}</p>}
      {spellings.length > 0 && <p>Also spelled <span className="grc">{spellings.join(', ')}</span></p>}
      {loans.map(loan => <p key={loan}>From Hebrew: <HebrewLoan number={loan} onOpen={onOpenStrong} /></p>)}
      {!entry.nt.length && entry.lxx.some(([, , status]) => status === 'ambiguous') &&
        <p className="hint">NT identity unresolved</p>}
      <Testament title="Old Testament (LXX)" name="Old Testament" books={ot}
        onSearch={book => search(book === undefined ? 'all-ot' : `lxx:${book}`)}
        onOpen={(book, { chapter, verse }) => navigate('ot', book, chapter, verse, 'lxx')} />
      <Testament title="New Testament" name="New Testament" books={nt}
        onSearch={book => search(book === undefined ? 'all-nt' : `gnt:${book}`)}
        onOpen={(book, { chapter, verse }) => navigate('gnt', book, chapter, verse)} />
      <p className="hint">Each book lists its first few verses.{sources.size > 0 &&
        ` Definition${entry.senses ? 's' : ''}: ${[...sources].map(source => glossSources[source]).join(', ')}.`}</p>
    </>
  );
}

/** One dictionary word over the list: the heading and Close stay put, the rest scrolls. */
export function GreekEntryModal({ entry, onClose, onOpenStrong }: {
  entry: GreekHeadword; onClose(): void; onOpenStrong(query: string): void;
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
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal entry-modal" role="dialog" aria-modal="true" aria-label={entry.lemma}
        onClick={event => event.stopPropagation()}>
        <div className="entry-modal-head">
          <h2 className="modal-title">
            {entry.strongs.length > 0 && <span className="hit-ref">{entry.strongs.join(', ')}</span>}
            <span className="grc">{entry.lemma}</span>
          </h2>
          <button type="button" className="mini" ref={closeRef} onClick={onClose}>Close</button>
        </div>
        <div className="entry-modal-body">
          <EntryBody entry={entry} onOpenStrong={onOpenStrong} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
