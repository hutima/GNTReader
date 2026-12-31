import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { bookInfo } from '@/io/books';
import { kindLabels, type GreekHeadword } from '@/io/greekHeadwords';
import { LXX_BOOKS, LXX_WORKS } from '@/io/lxxBooks';
import { lxxGlossSource } from '@/io/lxxGlosses';
import { hebrewLoan } from '@/io/lxxHebrewLoans';
import { useAppStore } from '@/state/store';
import { HebrewLoan } from './HebrewLoan';

const glossSources = { editorial: 'GNT Reader', openlxx: 'Open LXX' } as const;

const occurrences = (count: number, verified?: boolean) =>
  `${count.toLocaleString()} ${verified ? 'verified ' : ''}occurrence${count === 1 ? '' : 's'}`;

function EntryBody({ entry, onOpenStrong }: { entry: GreekHeadword; onOpenStrong(query: string): void }) {
  const navigate = useAppStore(s => s.navigate);
  return (
    <>
      {entry.nt.map(([count, refs, glosses, sources, tbesg, verified]) => {
        const strongs = [...new Set(sources.map(source => source.split(':')[1]).filter(Boolean))];
        const forms = [...new Set(sources.map(source => source.split(':')[2]?.split('|')[0]).filter(Boolean))];
        return (
          <section key={sources.join()} aria-label="Greek NT occurrences">
            <h4>Greek NT · {occurrences(count, verified)}</h4>
            <p>{[forms.join(', '), glosses.join(' · ')].filter(Boolean).join(' · ')}</p>
            <p className="hint">MACULA Strong’s {strongs.join(', ') || 'unassigned'}{tbesg && ` · TBESG ${tbesg}`}</p>
            <ul className="lxx-nt-refs" aria-label="Example NT passages">
              {refs.map(([book, chapter, verse]) => (
                <li key={`${book}:${chapter}:${verse}`}>
                  <button className="link" type="button" onClick={() => navigate('gnt', book, chapter, verse)}>
                    {bookInfo('gnt', book)?.name} {chapter}:{verse}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {entry.lxx.map(([id, lemma, status, glosses, books]) => {
        const source = lxxGlossSource(id.slice(4));
        const loan = hebrewLoan(id.slice(4));
        const total = Object.values(books).reduce((sum, [count]) => sum + count, 0);
        return (
          <section key={id} aria-label="Swete LXX occurrences">
            <h4>Swete LXX · {occurrences(total)}</h4>
            <p>{lemma !== entry.lemma && <><span className="grc">{lemma}</span> · </>}{id.split('|')[0]?.slice(4)}
              {glosses.length > 0 && ` · ${glosses.join(' · ')} (${
                source === 'editorial' || source === 'openlxx' ? glossSources[source] : 'TBESG'})`}
              {status === 'ambiguous' && entry.nt.length === 0 && ' · NT identity unresolved'}</p>
            {loan && <p>From Hebrew: <HebrewLoan number={loan} onOpen={onOpenStrong} /></p>}
            {Object.entries(books).map(([work, [count, refs]]) => {
              const bookNum = LXX_WORKS.find(item => item.work === work)?.bookNum;
              const book = LXX_BOOKS.find(item => item.num === bookNum);
              if (!book) return null;
              return (
                <div key={work} className="entry-book">
                  <span>{book.name} · {count.toLocaleString()}</span>
                  <ul className="lxx-nt-refs" aria-label={`Example ${book.name} passages`}>
                    {refs.map(([chapter, chapterLabel, verseLabel]) => (
                      <li key={`${chapterLabel}:${verseLabel}`}>
                        <button className="link" type="button"
                          aria-label={`${book.name} ${chapterLabel ? `${chapterLabel}:` : ''}${verseLabel}`}
                          onClick={() => navigate('ot', book.num, chapter, verseLabel, 'lxx')}>
                          {chapterLabel ? `${chapterLabel}:${verseLabel}` : verseLabel}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        );
      })}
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
          <p>({kindLabels[entry.kind]}){entry.gloss && ` - ${entry.gloss}`}</p>
          <EntryBody entry={entry} onOpenStrong={onOpenStrong} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
