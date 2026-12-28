import { useEffect, useMemo, useState } from 'react';
import { bookInfo } from '@/io/books';
import { LXX_BOOKS, LXX_WORKS } from '@/io/lxxBooks';
import { loadGreekLexicon, searchGreekLexicon, type GreekLexiconEntry, type GreekLexiconKind } from '@/io/greekLexicon';
import { lxxGlossSource } from '@/io/lxxGlosses';
import { useAppStore } from '@/state/store';

const kindLabels = { shared: 'Shared', nt: 'NT only', lxx: 'LXX only' };
const pageSize = 40;

function EntryDetails({ entry }: { entry: GreekLexiconEntry }) {
  const navigate = useAppStore(s => s.navigate);
  const nt = entry.nt;
  const strongs = [...new Set(nt?.[3].map(sourceId => sourceId.split(':')[1]).filter(Boolean))];
  const lxxCount = entry.lxx.reduce((total, [, , , , books]) =>
    total + Object.values(books).reduce((sum, [count]) => sum + count, 0), 0);
  return (
    <li className="strongs-entry-anchor" id={entry.id}>
      <details className="hit greek-lexicon-entry">
        <summary><strong className="grc">{entry.lemma}</strong> · {kindLabels[entry.kind]}</summary>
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
      </details>
    </li>
  );
}

export function GreekLexicon() {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<GreekLexiconKind | 'all'>('all');
  const [limit, setLimit] = useState(pageSize);
  const [entries, setEntries] = useState<GreekLexiconEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadGreekLexicon().then(result => {
      if (!cancelled) setEntries(result);
    }).catch(() => {
      if (!cancelled) setError(true);
    });
    return () => { cancelled = true; };
  }, [attempt]);

  const results = useMemo(() => entries ? searchGreekLexicon(entries, query, kind) : [], [entries, query, kind]);
  return (
    <>
      <p className="ws-note">SBLGNT and annotated Swete Greek in {LXX_BOOKS.map(book => book.name).join(', ')}.</p>
      <div className="field-row">
        <label className="field grow">
          <span>Greek lemma</span>
          <input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(pageSize); }} />
        </label>
        <label className="field">
          <span>Corpus</span>
          <select value={kind} onChange={event => { setKind(event.target.value as typeof kind); setLimit(pageSize); }}>
            <option value="all">All entries</option>
            {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      {error && <div className="notice" role="alert">Greek lexicon data is unavailable. <button type="button" className="link"
        onClick={() => { setError(false); setAttempt(attempt + 1); }}>Retry</button></div>}
      {!entries && !error && <div className="notice">Loading Greek lexicon…</div>}
      {entries && <p className="results-count" role="status">{results.length.toLocaleString()} entries</p>}
      <ul className="hit-list strongs-browse-list">
        {results.slice(0, limit).map(entry => <EntryDetails key={entry.id} entry={entry} />)}
      </ul>
      {results.length > limit && <button type="button" className="link"
        onClick={() => setLimit(limit + pageSize)}>Show more entries</button>}
    </>
  );
}
