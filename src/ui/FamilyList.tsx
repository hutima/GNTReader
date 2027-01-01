import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { GreekLexiconKind } from '@/io/greekLexicon';
import { loadFamilies } from '@/io/roots';
import { familyUses, searchFamilies, type WordFamily } from '@/search/families';
import { firstByLetter, initialGreekLetter, initialHebrewLetter } from '@/search/lexemes';
import { useAppStore } from '@/state/store';
import { AlphaRail } from './AlphaRail';
import { ChunkedList } from './ChunkedList';
import { FamilyWindow, FamilyWordWindow } from './FamilyWindow';

/** Turns any word list into one of word families; all lists share the setting. */
export function FamilyToggle() {
  const on = useAppStore((s) => s.wordFamilies);
  const setOn = useAppStore((s) => s.setWordFamilies);
  return (
    <label className="check-label">
      <input type="checkbox" checked={on} onChange={(event) => setOn(event.target.checked)} />
      <span>Word families</span>
    </label>
  );
}

/** Words named beside the head of a family in the list. */
const PREVIEW = 4;

/** A word list by family: a family opens its own window, and a word without one its normal window. */
export function FamilyList({ language, query, english = false, strongsOnly = false, kind = 'all', namesHidden = false, onOpenStrong }: {
  language: 'grc' | 'hbo'; query: string;
  /** In the order of the English meanings. */
  english?: boolean;
  strongsOnly?: boolean; kind?: GreekLexiconKind | 'all'; namesHidden?: boolean;
  onOpenStrong(query: string): void;
}) {
  const [families, setFamilies] = useState<WordFamily[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [opened, setOpened] = useState<WordFamily | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const revealRef = useRef<(index: number) => void>(() => {});

  useEffect(() => {
    let cancelled = false;
    setFamilies(null);
    setError(false);
    loadFamilies(language).then((found) => { if (!cancelled) setFamilies(found); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [language, attempt]);

  const sorted = useMemo(() => {
    const shown = (families ?? []).flatMap((family) => {
      const words = family.words.filter((word) => (!strongsOnly || word.strongs.length > 0)
        && (kind === 'all' || word.kind === kind) && (!namesHidden || !word.name));
      return words.length === family.words.length ? [family] : words.length ? [{ ...family, words }] : [];
    });
    const title = ({ words: [head] }: WordFamily) => english ? head!.gloss.replace(/^\W*(?:(?:to|a|an|the|be)\s+)?/iu, '') || head!.lemma : head!.lemma;
    const collator = new Intl.Collator(english ? 'en' : language === 'grc' ? 'el' : 'he');
    return shown.map((family) => ({ family, title: title(family) })).sort((a, b) => collator.compare(a.title, b.title));
  }, [families, strongsOnly, kind, namesHidden, english, language]);

  const asked = useDeferredValue(query);
  const browsing = !asked.trim();
  const results = useMemo(() => searchFamilies(sorted.map(({ family }) => family), asked), [sorted, asked]);
  const { letters, firsts } = useMemo(() => {
    const found = firstByLetter(browsing ? sorted : [], ({ title }) => english ? /^[a-z]/iu.exec(title)?.[0].toUpperCase() ?? '#'
      : language === 'grc' ? initialGreekLetter(title) : initialHebrewLetter(title));
    return { letters: found.letters, firsts: new Map([...found.firsts].map(([{ family }, letter]) => [family, letter])) };
  }, [browsing, sorted, english, language]);

  function jumpToLetter(letter: string) {
    revealRef.current(results.findIndex((family) => firsts.get(family) === letter));
    scrollRef.current?.querySelector<HTMLElement>(`[data-letter="${CSS.escape(letter)}"]`)?.scrollIntoView({ block: 'start' });
  }

  const close = () => setOpened(null);
  const many = results.filter(({ words }) => words.length > 1).length;
  return (
    <div className="lexeme-pane">
      {letters.length > 1 && <AlphaRail letters={letters} onJump={jumpToLetter} />}
      <div className="search-scroll" ref={scrollRef}>
        {error && <div className="notice" role="alert">Word families are unavailable. <button type="button" className="link"
          onClick={() => setAttempt(attempt + 1)}>Retry</button></div>}
        {!families && !error && <div className="notice">Loading word families…</div>}
        {families && <p className="results-count" role="status">
          {many.toLocaleString()} {many === 1 ? 'family' : 'families'} · {(results.length - many).toLocaleString()} single {results.length - many === 1 ? 'word' : 'words'}
        </p>}
        <ChunkedList items={results} scrollRef={scrollRef} revealRef={revealRef} renderRow={(family) => {
          const [head, ...rest] = family.words;
          return (
            <li key={family.id} data-letter={firsts.get(family)}>
              <button type="button" className="hit family-hit" aria-haspopup="dialog" onClick={() => setOpened(family)}>
                <span><strong className={language}>{head!.lemma}</strong>{head!.gloss && ` - ${head!.gloss}`}</span>
                {rest.length > 0 && <span className="hit-meta">
                  {family.words.length} words · {familyUses(family).toLocaleString()} uses ·{' '}
                  <span className={language}>{rest.slice(0, PREVIEW).map(({ lemma }) => lemma).join(', ')}{rest.length > PREVIEW && '…'}</span>
                </span>}
              </button>
            </li>
          );
        }} />
      </div>
      {opened && (opened.words.length > 1
        ? <FamilyWindow family={opened} onClose={close} onOpenStrong={onOpenStrong} />
        : <FamilyWordWindow word={opened.words[0]!} onClose={close} onOpenStrong={onOpenStrong} />)}
    </div>
  );
}
