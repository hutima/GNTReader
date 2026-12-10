import { useState } from 'react';
import { bookInfo } from '@/io/books';
import type { ntLexemeForLxxToken } from '@/io/lxxCrosswalk';
import { useAppStore } from '@/state/store';
import { WordStudySection } from './WordStudySection';

export function LxxNtSection({ match }: { match: NonNullable<ReturnType<typeof ntLexemeForLxxToken>> }) {
  const navigate = useAppStore(s => s.navigate);
  const openStrongs = useAppStore(s => s.openStrongs);
  const [studyOpen, setStudyOpen] = useState(false);

  return (
    <section className="word-study lxx-nt" aria-label="Also in the Greek NT">
      <h3 className="word-study-heading">Also in the Greek NT</h3>
      <p className="lxx-nt-identity">
        <strong className="grc">{match.lemma}</strong> · G{match.strong} · {match.count.toLocaleString()} {match.reviewedOccurrences ? 'verified occurrences' : 'occurrences'}
      </p>
      <p className="ws-note">
        Same lexeme. Meaning can vary by passage.
        {match.reviewedOccurrences && ' Counts and examples use individually verified NT tokens.'}
        {match.strongFamily && ` Includes ${match.strongFamily.length} Strong’s entries.`}
      </p>
      <ul className="lxx-nt-refs" aria-label="Example NT passages">
        {match.refs.map(([bookNum, chapter, verse]) => (
          <li key={`${bookNum}:${chapter}:${verse}`}>
            <button className="link" type="button" onClick={() => navigate('gnt', bookNum, chapter, verse)}>
              {bookInfo('gnt', bookNum)?.name} {chapter}:{verse}
            </button>
          </li>
        ))}
      </ul>
      {!match.reviewedOccurrences && <details className="ws-details" onToggle={event => setStudyOpen(event.currentTarget.open)}>
        <summary>NT word study</summary>
        {studyOpen && (
          <WordStudySection
            token={{ language: 'grc', lemma: match.lemma, strong: match.strong }}
            strongFamily={match.strongFamily}
            openStrongs={openStrongs}
          />
        )}
      </details>}
    </section>
  );
}
