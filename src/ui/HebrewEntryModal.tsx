import { useEffect, useState } from 'react';
import { OT_BOOKS } from '@/io/books';
import { hebrewSourceId, loadHebrewLexicon, type HebrewLexicon, type HebrewWord } from '@/io/hebrewLexicon';
import { bareHebrewStrong, editorialGloss, isAramaicStrong, strongLabel } from '@/io/strongs';
import { bookUses, passagesOf, type Passage } from './bookUses';
import { EntryWindow, Testament } from './EntryWindow';

/** One Hebrew or Aramaic word: its definition, then its uses in the Hebrew OT. */
export function HebrewEntryModal({ word, onClose }: { word: HebrewWord; onClose(): void }) {
  const [lexicon, setLexicon] = useState<HebrewLexicon | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    loadHebrewLexicon()
      .then(data => { if (!cancelled) setLexicon(data); })
      .catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [attempt]);

  const numbers = [...new Set(word.strongs.map(bareHebrewStrong))];
  const books = lexicon ? bookUses(OT_BOOKS, numbers.flatMap(number =>
    Object.entries(lexicon[number] ?? {}).map(([num, [count, verses]]): [number, number, Passage[]] =>
      [Number(num), count, passagesOf(verses)]))) : [];

  return (
    <EntryWindow label={word.lemma} onClose={onClose} heading={<>
      <span className="hit-ref">{word.strongs.map(strongLabel).join(', ')}</span>
      <span className="hbo" lang="he" dir="rtl">{word.lemma}</span>
    </>}>
      {/* A row may join a Hebrew and an Aramaic word; its numbers then tell which is which. */}
      <p>(OT) - {word.strongs.every(isAramaicStrong) && 'Aramaic - '}{word.gloss}</p>
      {error && <div className="notice" role="alert">The list of passages is unavailable. <button type="button" className="link"
        onClick={() => setAttempt(attempt + 1)}>Retry</button></div>}
      {!lexicon && !error && <div className="notice">Loading passages…</div>}
      <Testament corpus="hbo" books={books} query={{
        text: word.lemma, field: 'lemma',
        lexemes: numbers.map(hebrewSourceId),
        lexemeBooks: books.map(({ num }) => `hbo:${num}`),
      }} />
      {lexicon && <p className="hint">{books.length ? 'Each book lists up to three examples.' : 'This number is not used in the text of this app.'} Definition: {numbers.some(editorialGloss) ? 'GNT Reader' : 'Strong’s'}.</p>}
    </EntryWindow>
  );
}
