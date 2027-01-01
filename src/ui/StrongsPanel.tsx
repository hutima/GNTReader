import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReadingLanguage } from '@/domain/schema';
import { loadStrongs, searchStrongs, strongLabel, type StrongsEntry } from '@/io/strongs';
import { lxxLoansOf } from '@/io/lxxHebrewLoans';
import { preloadLexicons } from '@/io/preloadLexicons';
import { firstByLetter, initialGreekLetter, initialHebrewLetter } from '@/search/lexemes';
import { withTransliterated } from '@/search/transliteration';
import { useAppStore } from '@/state/store';
import { AlphaRail } from './AlphaRail';
import { ChunkedList } from './ChunkedList';
import { loadGreekHeadwords } from '@/io/greekHeadwords';
import { FamilyList, FamilyToggle } from './FamilyList';
import { GreekLexicon } from './GreekLexicon';
import { LexemeWindow, type Lexeme } from './LexemeWindow';
import { useSheetDrag } from './useSheetDrag';

function compareStrongNumber(a: StrongsEntry, b: StrongsEntry): number {
  const pa = a.strong.match(/^0*(\d+)([a-z]*)$/i);
  const pb = b.strong.match(/^0*(\d+)([a-z]*)$/i);
  if (!pa || !pb) return a.strong.localeCompare(b.strong, undefined, { numeric: true });
  return Number(pa[1]) - Number(pb[1]) || pa[2]!.localeCompare(pb[2]!);
}

/**
 * Strong's lexicon browser/search: blank search browses the entire lexicon in
 * Strong's-number order; a query searches by number, lemma, transliteration,
 * gloss, or KJV rendering. Browsing adds a letter rail beside the list.
 * A row opens the word's window, with its uses by book.
 */
export function StrongsPanel() {
  const testament = useAppStore((s) => s.testament);
  const initialQuery = useAppStore((s) => s.strongsQuery);
  const openPanel = useAppStore((s) => s.openPanel);
  const families = useAppStore((s) => s.wordFamilies);
  const { sheetProps } = useSheetDrag(() => openPanel('none'));

  const [language, setLanguage] = useState<ReadingLanguage>(() => {
    // A G/H-prefixed prefill picks its own language; else follow the text.
    if (/^h/i.test(initialQuery.trim())) return 'hbo';
    if (/^g/i.test(initialQuery.trim())) return 'grc';
    return testament === 'ot' ? 'hbo' : 'grc';
  });
  const [combined, setCombined] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [greekQuery, setGreekQuery] = useState('');
  const [entries, setEntries] = useState<StrongsEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => preloadLexicons(language), [language]);

  useEffect(() => {
    let cancelled = false;
    setEntries(null);
    setError(null);
    loadStrongs(language)
      .then((e) => {
        if (!cancelled) setEntries(e);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [language]);

  const browsing = query.trim().length === 0;

  const browseEntries = useMemo(
    () => (entries ? [...entries].sort(compareStrongNumber) : []),
    [entries],
  );

  const results = useMemo(
    () => (entries ? (browsing ? browseEntries : withTransliterated(searchStrongs(entries, query), entries, query, (e) => ({
      lemma: e.lemma, translit: e.translit, name: /^\p{Lu}/u.test(e.gloss ?? ''), meaning: `${e.gloss ?? ''} ${e.kjv ?? ''}`,
    }))) : []),
    [browseEntries, browsing, entries, query],
  );

  const { letters, firsts } = useMemo(
    () =>
      firstByLetter(browseEntries, (e) =>
        e.language === 'grc' ? initialGreekLetter(e.lemma) : initialHebrewLetter(e.lemma),
      ),
    [browseEntries],
  );
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [opened, setOpened] = useState<{ title: string; lexemes: Lexeme[] } | null>(null);

  async function openEntry(entry: StrongsEntry) {
    const gloss = entry.gloss ?? entry.kjv ?? '';
    if (entry.language === 'hbo') {
      setOpened({ title: entry.lemma, lexemes: [{ language: 'hbo', entry: { strongs: [`H${entry.strong}`], lemma: entry.lemma, gloss } }] });
      return;
    }
    const strong = `G${entry.strong}`;
    const words = (await loadGreekHeadwords().catch(() => null))?.filter((word) => word.strongs.includes(strong));
    if (!words) {
      setError('The Greek dictionary could not be loaded. Check your connection and try again.');
      return;
    }
    // A number that neither text uses still has its definition.
    setOpened({ title: entry.lemma, lexemes: words.length ? words.map((word) => ({ language: 'grc', entry: word }))
      : [{ language: 'grc', entry: { id: strong, members: [], kind: 'nt', lemma: entry.lemma, gloss, name: false, strongs: [strong], nt: [], lxx: [], headwords: [entry.lemma] } }] });
  }

  const revealRef = useRef<(index: number) => void>(() => {});

  function jumpToLetter(letter: string) {
    revealRef.current(results.findIndex((e) => firsts.get(e) === letter));
    scrollRef.current
      ?.querySelector<HTMLElement>(`[data-letter="${CSS.escape(letter)}"]`)
      ?.scrollIntoView({ block: 'start' });
  }

  // Between an LXX word written from Hebrew and its Hebrew entry, both ways.
  function showHebrew(number: string) {
    setOpened(null);
    setCombined(false);
    setLanguage('hbo');
    setQuery(number);
  }

  function showGreek(lemma: string) {
    setGreekQuery(lemma);
    setCombined(true);
  }

  const lexiconSwitch = (
    <div className="segmented" role="group" aria-label="Lexicon">
      <button type="button" aria-pressed={!combined} className={!combined ? 'on' : ''}
        onClick={() => setCombined(false)}>Strong’s</button>
      <button type="button" aria-pressed={combined} className={combined ? 'on' : ''}
        onClick={() => { setGreekQuery(''); setCombined(true); }}>LXX + NT</button>
    </div>
  );

  return (
    <div className="sheet-backdrop" onClick={() => openPanel('none')}>
      <section
        className="panel-sheet search-sheet"
        role="dialog"
        aria-label="Strong’s lexicon"
        {...sheetProps}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grabber" />
        <div className="panel-desktop-actions">
          <button
            type="button"
            className="close"
            aria-label="Close Strong’s lexicon"
            onClick={() => openPanel('none')}
          >
            ✕
          </button>
        </div>
        {combined ? <GreekLexicon lexiconSwitch={lexiconSwitch} initialQuery={greekQuery} onOpenStrong={showHebrew} /> : <>
          <div className="search-frozen">
            {lexiconSwitch}
            <div className="field-row">
              <label className="field grow">
                <span>Strong’s search</span>
                <input
                  type="search"
                  value={query}
                  placeholder="number (746 / G746), lemma, transliteration, gloss…"
                  onChange={(e) => setQuery(e.target.value)}
                  autoFocus={Boolean(initialQuery.trim())}
                />
              </label>
              <div className="segmented" role="tablist" aria-label="Lexicon language">
                <button
                  type="button"
                  role="tab"
                  aria-selected={language === 'grc'}
                  className={language === 'grc' ? 'on' : ''}
                  onClick={() => setLanguage('grc')}
                >
                  Greek
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={language === 'hbo'}
                  className={language === 'hbo' ? 'on' : ''}
                  onClick={() => setLanguage('hbo')}
                >
                  Hebrew
                </button>
              </div>
            </div>
            <FamilyToggle />
            {entries && !families && (
              <div className="results-count" aria-live="polite">
                {browsing
                  ? `${results.length.toLocaleString()} entries · Strong’s number order`
                  : `${results.length} search ${results.length === 1 ? 'match' : 'matches'}`}
              </div>
            )}
          </div>

          <div className="search-body">
            {families ? <FamilyList language={language} query={query} strongsOnly onOpenStrong={showHebrew} />
            : <div className="lexeme-pane">
              {browsing && letters.length > 1 && (
                <AlphaRail letters={letters} onJump={jumpToLetter} />
              )}
              <div className="search-scroll" ref={scrollRef}>
                {error && (
                  <div className="notice error" role="alert">
                    {error}
                  </div>
                )}
                {!entries && !error && <div className="notice">Loading lexicon…</div>}

                {entries && (
                  <ChunkedList
                    items={results}
                    scrollRef={scrollRef}
                    revealRef={revealRef}
                    renderRow={(e) => (
                      <li
                        key={`${e.language}${e.strong}`}
                        data-letter={browsing ? firsts.get(e) : undefined}
                      >
                        <div className="hit strongs-hit" onClick={() => void openEntry(e)}>
                          <span className="hit-ref">
                            {strongLabel(`${e.language === 'hbo' ? 'H' : 'G'}${e.strong}`)}
                          </span>
                          <span className={`hit-surface ${e.language}`}>{e.lemma}</span>
                          <span className={`hit-meta${e.language === 'hbo' && lxxLoansOf(e.strong).length ? ' has-loan' : ''}`}>
                            {e.translit ?? '—'}
                            {e.gloss ? ` · ${e.gloss}` : ''}
                            {e.language === 'hbo' && lxxLoansOf(e.strong).map((lemma) => (
                              <span key={lemma}>
                                {' · LXX '}
                                <button type="button" className="link grc" onClick={(event) => { event.stopPropagation(); showGreek(lemma); }}>{lemma}</button>
                              </span>
                            ))}
                          </span>
                          {/* The keyboard's way in; a tap anywhere on the row does the same. */}
                          <button
                            type="button"
                            className="link strongs-occurrences"
                            aria-haspopup="dialog"
                            aria-label={`Occurrences of ${e.lemma}`}
                            title="Occurrences"
                          >
                            »
                          </button>
                        </div>
                      </li>
                    )}
                  >
                    {!browsing && results.length === 0 && (
                      <li className="notice">No matches.</li>
                    )}
                  </ChunkedList>
                )}
              </div>
            </div>}
          </div>
        </>}
        {opened && <LexemeWindow {...opened} onClose={() => setOpened(null)} onOpenStrong={showHebrew} />}
      </section>
    </div>
  );
}
