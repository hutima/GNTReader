import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { abbottSenses, firstSenses, type Sense } from '@/io/abbottSmith';

/** Book names for verse buttons, in the app's book order. */
const BOOKS = (
  'Matt,Mark,Luke,John,Acts,Rom,1 Cor,2 Cor,Gal,Eph,Phil,Col,1 Thess,2 Thess,1 Tim,2 Tim,' +
  'Titus,Phlm,Heb,Jas,1 Pet,2 Pet,1 John,2 John,3 John,Jude,Rev'
).split(',');

type OnVerse = (bookNum: number, chapter: number, verse: number) => void;

/** A text with its Greek words in the Greek face. */
function greek(text: string): ReactNode {
  const word = String.raw`\p{Script=Greek}[\p{Script=Greek}\p{M}᾽’']*`;
  const run = new RegExp(String.raw`(${word}(?:[\s.,·;…()\-]+${word})*)`, 'u');
  return text.split(run).map((part, i) =>
    i % 2 ? <span key={i} className="grc" lang="grc">{part}</span> : part);
}

/** A sense that only holds others stands for nothing by itself. */
function topSenses(senses: Sense[]): Sense[] {
  const [first] = senses;
  const bare = first && senses.length === 1 && Object.keys(first).every((field) => field === 's');
  return bare ? topSenses(first.s!) : senses;
}

const plain = (text: string) => text.toLowerCase().replace(/[\s.;,:]+/gu, ' ').trim();

/** Nothing but the words of the definition above. */
function repeats(senses: Sense[], definition: string | undefined): boolean {
  const [only] = senses;
  if (!definition || senses.length !== 1 || !only || only.g?.some(([, label]) => label)) return false;
  if (only.h || only.t || only.s || only.r || only.x) return false;
  return plain([...(only.g ?? []).map(([text]) => text), only.d ?? ''].join(', ')) === plain(definition);
}

function SenseList({ senses, absent, onVerse }: { senses: Sense[]; absent?: boolean; onVerse: OnVerse }) {
  return (
    // The role keeps list semantics in Safari, which drops them without list markers.
    <ol className="senses" role="list">
      {senses.map((sense, i) => (
        <li key={i} className={sense.x && !absent ? 'sense-absent' : undefined}>
          {sense.n && <span className="sense-number">{sense.n}.</span>}
          <div className="sense-body">
            {sense.h && <span className="sense-heading">{greek(sense.h)} </span>}
            {sense.g?.map(([text, label], j) => (
              <Fragment key={j}>
                {j > 0 && '; '}
                {greek(text)}
                {label && <span className="sense-note"> ({greek(label)})</span>}
              </Fragment>
            ))}
            {sense.d && <span className="sense-note">{sense.g ? ' — ' : ''}{greek(sense.d)}</span>}
            {sense.x && !absent && <span className="sense-note"> (not in the NT)</span>}
            {sense.r && (
              <span className="sense-refs">
                {sense.r.map((ref, j) => {
                  const book = Math.floor(ref / 1_000_000);
                  const chapter = Math.floor(ref / 1000) % 1000;
                  return (
                    <button key={j} type="button" className="link" onClick={() => onVerse(book, chapter, ref % 1000)}>
                      {BOOKS[book - 1]} {chapter}:{ref % 1000}
                    </button>
                  );
                })}
              </span>
            )}
            {sense.t && <span className="sense-note sense-lead">{greek(sense.t)}</span>}
            {sense.s && <SenseList senses={sense.s} absent={absent || Boolean(sense.x)} onVerse={onVerse} />}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** The "Senses" row of the word details; nothing until the entry is there. */
export function AbbottSenses({ lemma, strong, definition, onVerse }: {
  lemma: string;
  strong: string;
  /** Today's definition, so that an entry which only repeats it is left out. */
  definition?: string;
  onVerse: OnVerse;
}) {
  const key = `${lemma}|${strong}`;
  const [found, setFound] = useState<{ key: string; senses: Sense[] } | null>(null);
  const [allFor, setAllFor] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setAllFor(null);
    abbottSenses(lemma, strong)
      .then((senses) => {
        if (!cancelled && senses) setFound({ key: `${lemma}|${strong}`, senses: topSenses(senses) });
      })
      .catch(() => {
        // Optional: nothing is shown, and the next word asks again.
      });
    return () => {
      cancelled = true;
    };
  }, [lemma, strong]);

  if (found?.key !== key || repeats(found.senses, definition)) return null;
  const all = allFor === key;
  const { shown, cut } = firstSenses(found.senses);

  return (
    <div className="row senses-row">
      <dt>Senses</dt>
      <dd>
        <SenseList senses={all ? found.senses : shown} onVerse={onVerse} />
        {cut && (
          <button type="button" className="mini senses-more" aria-expanded={all} onClick={() => setAllFor(all ? null : key)}>
            {all ? 'Show fewer' : 'Show all senses'}
          </button>
        )}
        <span className="definition-source">— Abbott-Smith, 1922</span>
      </dd>
    </div>
  );
}
