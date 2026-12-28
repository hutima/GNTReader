import { useEffect, useState } from 'react';
import {
  findGntLxxMatches,
  loadGreekLexicon,
  type LxxWordStudyMatch,
} from '@/io/greekLexicon';
import { useAppStore } from '@/state/store';

export function GntLxxSection({ strong }: { strong: string }) {
  const navigate = useAppStore((s) => s.navigate);
  const [match, setMatch] = useState<LxxWordStudyMatch | null>(null);
  const [refsOpen, setRefsOpen] = useState(false);

  useEffect(() => {
    setMatch(null);
    setRefsOpen(false);
    let cancelled = false;
    loadGreekLexicon()
      .then((entries) => {
        if (!cancelled) setMatch(findGntLxxMatches(entries, strong));
      })
      .catch(() => {
        // Optional cross-corpus link; omit cleanly when lexicon shard is unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, [strong]);

  if (!match) return null;

  const previewRefs = match.works
    .slice(0, 3)
    .flatMap((w) =>
      w.refs.slice(0, 1).map(([chapter, chapterLabel, verseLabel]) => ({
        bookNum: w.bookNum,
        bookName: w.bookName,
        chapter,
        chapterLabel,
        verseLabel,
      })),
    );

  return (
    <section className="word-study gnt-lxx" aria-label="Also in the Septuagint">
      <h3 className="word-study-heading">Also in the Septuagint</h3>
      <p className="lxx-nt-identity">
        <strong className="grc">{match.lemma}</strong> · {match.totalCount.toLocaleString()}{' '}
        annotated occurrences across {match.works.length}{' '}
        {match.works.length === 1 ? 'work' : 'works'}
      </p>
      <p className="ws-note">Same lexeme. Meaning can vary by passage.</p>
      <ul className="lxx-nt-refs" aria-label="Example LXX passages">
        {previewRefs.map(({ bookNum, bookName, chapter, chapterLabel, verseLabel }) => (
          <li key={`${bookNum}:${chapterLabel}:${verseLabel}`}>
            <button
              className="link"
              type="button"
              onClick={() => navigate('ot', bookNum, chapter, verseLabel, 'lxx')}
            >
              {chapterLabel ? `${bookName} ${chapterLabel}:${verseLabel}` : `${bookName} ${verseLabel}`}
            </button>
          </li>
        ))}
      </ul>
      {match.works.length > 3 && (
        <details
          className="ws-details"
          onToggle={(event) => setRefsOpen(event.currentTarget.open)}
        >
          <summary>All {match.works.length} LXX works</summary>
          {refsOpen && (
            <div className="lxx-ws-works">
              {match.works.map((w) => (
                <div key={w.work}>
                  <p className="ws-note">
                    {w.bookName} · {w.count.toLocaleString()}×
                  </p>
                  <ul className="lxx-nt-refs" aria-label={`Example ${w.bookName} passages`}>
                    {w.refs.map(([chapter, chapterLabel, verseLabel]) => (
                      <li key={`${chapterLabel}:${verseLabel}`}>
                        <button
                          className="link"
                          type="button"
                          onClick={() => navigate('ot', w.bookNum, chapter, verseLabel, 'lxx')}
                        >
                          {chapterLabel
                            ? `${w.bookName} ${chapterLabel}:${verseLabel}`
                            : `${w.bookName} ${verseLabel}`}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </details>
      )}
    </section>
  );
}
