import { useEffect, useState } from 'react';
import {
  findLxxWordStudy,
  loadGreekLexicon,
  type LxxWordStudyMatch,
} from '@/io/greekLexicon';
import { useAppStore } from '@/state/store';

type State =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'missing' }
  | { kind: 'ready'; match: LxxWordStudyMatch };

const TOP_WORKS = 6;

export function LxxWordStudySection({ lexicalKey }: { lexicalKey: string }) {
  const navigate = useAppStore((s) => s.navigate);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [refsOpen, setRefsOpen] = useState(false);

  useEffect(() => {
    setState({ kind: 'loading' });
    setRefsOpen(false);
    let cancelled = false;
    loadGreekLexicon()
      .then((entries) => {
        if (cancelled) return;
        const match = findLxxWordStudy(entries, lexicalKey);
        setState(match ? { kind: 'ready', match } : { kind: 'missing' });
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [lexicalKey]);

  if (state.kind === 'missing') return null;

  return (
    <section className="word-study lxx-word-study" aria-label="Septuagint word study">
      <h3 className="word-study-heading">In the Septuagint</h3>
      {state.kind === 'loading' ? (
        <p className="notice ws-notice">Loading LXX word study…</p>
      ) : state.kind === 'error' ? (
        <p className="notice ws-notice error">
          LXX word-study data couldn’t be loaded (offline, or not downloaded yet).
        </p>
      ) : (
        <LxxWordStudyReady
          match={state.match}
          refsOpen={refsOpen}
          onToggleRefs={setRefsOpen}
          onNavigate={(bookNum, chapter, verseLabel) =>
            navigate('ot', bookNum, chapter, verseLabel, 'lxx')
          }
        />
      )}
    </section>
  );
}

function LxxWordStudyReady({
  match,
  refsOpen,
  onToggleRefs,
  onNavigate,
}: {
  match: LxxWordStudyMatch;
  refsOpen: boolean;
  onToggleRefs: (open: boolean) => void;
  onNavigate: (bookNum: number, chapter: number, verseLabel: string) => void;
}) {
  const top = match.works.slice(0, TOP_WORKS);
  const rest = match.works.slice(TOP_WORKS);
  const otherCount = rest.reduce((sum, w) => sum + w.count, 0);
  const scale = Math.max(top[0]?.count ?? 0, otherCount, 1);

  return (
    <>
      <p className="ws-total">
        <strong>{match.totalCount.toLocaleString()}×</strong> across{' '}
        {match.works.length} LXX {match.works.length === 1 ? 'work' : 'works'}
      </p>
      <ul className="ws-bars" aria-label="Occurrences by LXX work">
        {top.map((w) => (
          <li key={w.work} className="ws-bar-row">
            <span className="ws-bar-label">{w.bookName}</span>
            <span className="ws-bar-track">
              <span className="ws-bar-fill" style={{ width: `${(w.count / scale) * 100}%` }} />
            </span>
            <span className="ws-bar-count">{w.count.toLocaleString()}</span>
          </li>
        ))}
        {rest.length > 0 && (
          <li className="ws-bar-row ws-bar-other">
            <span className="ws-bar-label">Other ({rest.length})</span>
            <span className="ws-bar-track">
              <span className="ws-bar-fill" style={{ width: `${(otherCount / scale) * 100}%` }} />
            </span>
            <span className="ws-bar-count">{otherCount.toLocaleString()}</span>
          </li>
        )}
      </ul>
      <details
        className="ws-details"
        onToggle={(event) => onToggleRefs(event.currentTarget.open)}
      >
        <summary>
          Example passages ({match.works.length}{' '}
          {match.works.length === 1 ? 'work' : 'works'})
        </summary>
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
                        onClick={() => onNavigate(w.bookNum, chapter, verseLabel)}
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
    </>
  );
}
