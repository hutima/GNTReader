import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { kindLabels, loadGreekHeadwords, type GreekHeadword } from '@/io/greekHeadwords';
import { searchGreekLexicon, type GreekLexiconKind } from '@/io/greekLexicon';
import { firstByLetter, initialGreekLetter } from '@/search/lexemes';
import { withTransliterated } from '@/search/transliteration';
import { AlphaRail } from './AlphaRail';
import { ChunkedList } from './ChunkedList';
import { FamilyList, FamilyToggle } from './FamilyList';
import { useAppStore } from '@/state/store';
import { GreekEntryModal } from './GreekEntryModal';

export function GreekLexicon({ lexiconSwitch, initialQuery = '', onOpenStrong }: {
  lexiconSwitch: ReactNode;
  initialQuery?: string;
  onOpenStrong(query: string): void;
}) {
  const families = useAppStore(s => s.wordFamilies);
  const [query, setQuery] = useState(initialQuery);
  const [kind, setKind] = useState<GreekLexiconKind | 'all'>('all');
  const [entries, setEntries] = useState<GreekHeadword[] | null>(null);
  const [opened, setOpened] = useState<GreekHeadword | null>(null);
  const [namesHidden, setNamesHidden] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadGreekHeadwords().then(result => {
      if (!cancelled) setEntries(result);
    }).catch(() => {
      if (!cancelled) setError(true);
    });
    return () => { cancelled = true; };
  }, [attempt]);

  // Deferred so typing stays responsive while the long list re-renders.
  const shownQuery = useDeferredValue(query);
  const results = useMemo(() => {
    const shown = (entries ?? []).filter(entry => !namesHidden || !entry.name);
    return withTransliterated(searchGreekLexicon(shown, shownQuery, kind), shown.filter(entry => kind === 'all' || entry.kind === kind), shownQuery,
      entry => ({ lemma: entry.lemma, name: entry.name, meaning: entry.gloss }));
  },
  [entries, shownQuery, kind, namesHidden]);
  const browsing = shownQuery.trim().length === 0;
  const { letters, firsts } = useMemo(
    () => firstByLetter(browsing ? results : [], entry => initialGreekLetter(entry.lemma)),
    [browsing, results],
  );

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
        <div className="field-row">
          <label className="check-label">
            <input type="checkbox" checked={namesHidden} onChange={event => setNamesHidden(event.target.checked)} />
            Exclude proper nouns
          </label>
          <FamilyToggle />
        </div>
        {entries && !families && <p className="results-count" role="status">{results.length.toLocaleString()} {results.length === 1 ? 'entry' : 'entries'}</p>}
      </div>
      <div className="search-body">
        {families ? <FamilyList language="grc" query={query} kind={kind} namesHidden={namesHidden} onOpenStrong={onOpenStrong} />
        : <div className="lexeme-pane">
          {letters.length > 1 && <AlphaRail letters={letters} onJump={jumpToLetter} />}
          <div className="search-scroll" ref={scrollRef}>
            {error && <div className="notice" role="alert">Greek lexicon data is unavailable. <button type="button" className="link"
              onClick={() => { setError(false); setAttempt(attempt + 1); }}>Retry</button></div>}
            {!entries && !error && <div className="notice">Loading Greek lexicon…</div>}
            <ChunkedList items={results} scrollRef={scrollRef} revealRef={revealRef}
              renderRow={entry => (
                <li key={entry.id} id={entry.id} data-letter={firsts.get(entry)}>
                  <button type="button" className="hit greek-lexicon-entry" aria-haspopup="dialog" onClick={() => setOpened(entry)}>
                    {entry.strongs[0] && <span className="hit-ref">{entry.strongs[0]}</span>}
                    <span><strong className="grc">{entry.lemma}</strong> {entry.senses
                      ? `(LXX) - ${entry.senses.lxx} (NT) - ${entry.senses.nt}`
                      : `(${kindLabels[entry.kind]})${entry.gloss && ` - ${entry.gloss}`}`}</span>
                  </button>
                </li>
              )} />
          </div>
        </div>}
      </div>
      {opened && <GreekEntryModal entry={opened} onClose={() => setOpened(null)} onOpenStrong={onOpenStrong} />}
    </>
  );
}
