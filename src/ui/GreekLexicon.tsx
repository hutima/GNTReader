import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { bookInfo } from '@/io/books';
import { LXX_BOOKS, LXX_WORKS } from '@/io/lxxBooks';
import { entryStrongs, loadGreekLexicon, searchGreekLexicon, type GreekLexiconEntry, type GreekLexiconKind } from '@/io/greekLexicon';
import { lxxGlossSource } from '@/io/lxxGlosses';
import { firstByLetter, initialGreekLetter } from '@/search/lexemes';
import { useAppStore } from '@/state/store';
import { AlphaRail } from './AlphaRail';
import { ChunkedList } from './ChunkedList';

const kindLabels = { shared: 'Shared', nt: 'NT only', lxx: 'LXX only' };

function EntryBody({ entry }: { entry: GreekLexiconEntry }) {
  const navigate = useAppStore(s => s.navigate);
  const nt = entry.nt;
  const strongs = [...new Set(nt?.[3].map(sourceId => sourceId.split(':')[1]).filter(Boolean))];
  const lxxCount = entry.lxx.reduce((total, [, , , , books]) =>
    total + Object.values(books).reduce((sum, [count]) => sum + count, 0), 0);
  return (
    <>
      {nt && (
        <section aria-label="Greek NT occurrences">
          <h4>Greek NT · {nt[0].toLocaleString()} {nt[5] ? 'verified occurrences' : 'occurrences'}</h4>
          <p>MACULA Strong’s {strongs.join(', ') || 'unassigned'}
            {nt[4] && ` · TBESG ${nt[4]}`}</p>
          {nt[2].length > 0 && <p>NT glosses · {nt[2].join(' · ')}</p>}
          <ul className="lxx-nt-refs" aria-label="Example NT passages">
            {nt[1].map(([book, chapter, verse]) => (
              <li key={`${book}:${chapter}:${verse}`}>
                <button className="link" type="button" onClick={() => navigate('gnt', book, chapter, verse)}>
                  {bookInfo('gnt', book)?.name} {chapter}:{verse}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {entry.lxx.length > 0 && (
        <section aria-label="Swete LXX occurrences">
          <h4>Swete LXX · {lxxCount.toLocaleString()} annotated occurrences</h4>
          {entry.lxx.map(([id, lemma, status, glosses, books]) => (
            <div key={id}>
              <p><span className="grc">{lemma}</span> · {id.split('|')[0]?.slice(4)}
                {status === 'ambiguous' && ' · NT identity unresolved'}
                {glosses.length > 0 && ` · ${glosses.join(' · ')} (${
                  lxxGlossSource(id.slice(4)) === 'editorial'
                    ? 'GNT Reader'
                    : lxxGlossSource(id.slice(4)) === 'openlxx'
                      ? 'Open LXX'
                      : 'TBESG'
                })`}</p>
              {Object.entries(books).map(([work, [count, refs]]) => {
                const bookNum = LXX_WORKS.find(item => item.work === work)?.bookNum;
                const book = LXX_BOOKS.find(item => item.num === bookNum);
                if (!book) return null;
                return (
                  <div key={work}>
                    <p>{book.name} · {count.toLocaleString()} · CTS tlg0527.tlg{work}</p>
                    <ul className="lxx-nt-refs" aria-label={`Example ${book.name} passages`}>
                      {refs.map(([chapter, chapterLabel, verseLabel]) => (
                        <li key={`${chapterLabel}:${verseLabel}`}>
                          <button className="link" type="button"
                            onClick={() => navigate('ot', book.num, chapter, verseLabel, 'lxx')}>
                            {chapterLabel ? `${book.name} ${chapterLabel}:${verseLabel}` : `${book.name} ${verseLabel}`}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          ))}
        </section>
      )}
      <p className="ws-note">Lexicon ID <code>{entry.id}</code></p>
    </>
  );
}

// A row builds its body only once opened. `openIds` outlives the row, which the
// list unmounts when it is far off screen.
const EntryRow = memo(function EntryRow({ entry, letter, openIds }: {
  entry: GreekLexiconEntry; letter?: string; openIds: Set<string>;
}) {
  const [open, setOpen] = useState(() => openIds.has(entry.id));
  const strong = entryStrongs(entry)[0];
  return (
    <li id={entry.id} data-letter={letter}>
      <details className="hit greek-lexicon-entry" open={open} onToggle={event => {
        const next = event.currentTarget.open;
        if (next) openIds.add(entry.id);
        else openIds.delete(entry.id);
        setOpen(next);
      }}>
        <summary>{strong && <span className="hit-ref">{strong}</span>}
          <strong className="grc">{entry.lemma}</strong> · {kindLabels[entry.kind]}</summary>
        {open && <EntryBody entry={entry} />}
      </details>
    </li>
  );
});

export function GreekLexicon({ lexiconSwitch }: { lexiconSwitch: ReactNode }) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<GreekLexiconKind | 'all'>('all');
  const [entries, setEntries] = useState<GreekLexiconEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadGreekLexicon().then(result => {
      if (!cancelled) setEntries(result);
    }).catch(() => {
      if (!cancelled) setError(true);
    });
    return () => { cancelled = true; };
  }, [attempt]);

  // Deferred so typing stays responsive while the long list re-renders.
  const shownQuery = useDeferredValue(query);
  const results = useMemo(() => entries ? searchGreekLexicon(entries, shownQuery, kind) : [], [entries, shownQuery, kind]);
  const browsing = shownQuery.trim().length === 0;
  const { letters, firsts } = useMemo(
    () => firstByLetter(browsing ? results : [], entry => initialGreekLetter(entry.lemma)),
    [browsing, results],
  );

  const openIds = useRef(new Set<string>()).current;
  const revealRef = useRef<(index: number) => void>(() => {});

  function jumpToLetter(letter: string) {
    revealRef.current(results.findIndex(entry => firsts.get(entry) === letter));
    scrollRef.current
      ?.querySelector<HTMLElement>(`[data-letter="${CSS.escape(letter)}"]`)
      ?.scrollIntoView({ block: 'start' });
  }

  return (
    <>
      <div className="search-frozen">
        {lexiconSwitch}
        <div className="field-row">
          <label className="field grow">
            <span>Greek lemma</span>
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <label className="field">
            <span>Corpus</span>
            <select value={kind} onChange={event => setKind(event.target.value as typeof kind)}>
              <option value="all">All entries</option>
              {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        {entries && <p className="results-count" role="status">{results.length.toLocaleString()} entries</p>}
      </div>
      <div className="search-body">
        <div className="lexeme-pane">
          {letters.length > 1 && <AlphaRail letters={letters} onJump={jumpToLetter} />}
          <div className="search-scroll" ref={scrollRef}>
            {error && <div className="notice" role="alert">Greek lexicon data is unavailable. <button type="button" className="link"
              onClick={() => { setError(false); setAttempt(attempt + 1); }}>Retry</button></div>}
            {!entries && !error && <div className="notice">Loading Greek lexicon…</div>}
            <ChunkedList items={results} scrollRef={scrollRef} revealRef={revealRef}
              renderRow={entry => <EntryRow key={entry.id} entry={entry} letter={firsts.get(entry)} openIds={openIds} />} />
          </div>
        </div>
      </div>
    </>
  );
}
