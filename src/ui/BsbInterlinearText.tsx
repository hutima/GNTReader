import { Fragment, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import type { BsbPair } from '@/io/bsbInterlinear';
import { lookupBsbToken } from '@/io/bsbWordMatch';
import { lxxOfEnglish } from '@/io/englishLxx';
import { loadChapter } from '@/io/sources';
import { DivineName } from './DivineName';

const LONG_PRESS_MS = 450;
const MOVE_CANCEL_PX = 10;
const NOTICE_MS = 2500;

// Shared by all pairs, so that a later tap anywhere supersedes a slow load.
let latestTap = 0;

interface PairProps {
  pairs: BsbPair[];
  pair: BsbPair;
  verse: ReadingVerse;
  selectedId: string | null;
  onSelect(token: ReadingToken): void;
}

/** One phrase: tapping it opens its translated (last) word; tapping one of several words opens that one. */
function Pair({ pairs, pair, verse, selectedId, onSelect }: PairProps) {
  const [english, original, ...places] = pair;
  const hebrew = verse.language === 'hbo';
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hit, setHit] = useState<string | null>(null);
  const mounted = useRef(true);
  const timer = useRef<number>();
  const press = useRef<{ x: number; y: number; at: number; cancelled: boolean } | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  const open = async (place: number) => {
    const tap = ++latestTap;
    clearTimeout(timer.current);
    setFailed(false);
    setBusy(true);
    const greek = verse.testament === 'ot' ? lxxOfEnglish(verse.bookNum, verse.chapter) : undefined;
    const token = await lookupBsbToken(pairs, greek?.chapter ?? verse.chapter, verse.verse, place, async (chapter) =>
      (await loadChapter(verse.testament, greek?.bookNum ?? verse.bookNum, chapter, greek ? 'lxx' : 'hebrew')).verses.flatMap((v) => v.tokens),
    ).catch(() => undefined);
    if (!mounted.current) return;
    setBusy(false);
    if (tap !== latestTap) return;
    if (token) {
      setHit(token.id);
      onSelect(token);
    } else {
      setFailed(true);
      timer.current = window.setTimeout(() => setFailed(false), NOTICE_MS);
    }
  };

  const onClick = (e: ReactMouseEvent<HTMLSpanElement>) => {
    const start = press.current;
    press.current = null;
    // A hold, scroll or drag selects text; so does the tap that dismisses a selection.
    if (start && (start.cancelled || Date.now() - start.at >= LONG_PRESS_MS)) return;
    if (window.getSelection()?.toString()) return;
    const word = (e.target as Element).closest<HTMLElement>('[data-place]');
    void open(Number(word?.dataset.place ?? places[places.length - 1]));
  };

  return (
    <span
      role="button"
      tabIndex={0}
      aria-busy={busy || undefined}
      className={`token selectable token-stack bsb-pair${english ? '' : ' untranslated'}${
        hit !== null && hit === selectedId ? ' selected' : ''
      }`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          void open(places[places.length - 1]!);
        }
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        press.current = { x: e.clientX, y: e.clientY, at: Date.now(), cancelled: Boolean(window.getSelection()?.toString()) };
      }}
      onPointerMove={(e) => {
        const start = press.current;
        if (start && (Math.abs(e.clientX - start.x) > MOVE_CANCEL_PX || Math.abs(e.clientY - start.y) > MOVE_CANCEL_PX)) {
          start.cancelled = true;
        }
      }}
    >
      <span><DivineName text={english} /></span>
      <span className={`under ${hebrew ? 'hbo' : 'grc'}`} lang={hebrew ? 'he' : 'el'}>
        {original.split(' ').map((word, i) => (
          <Fragment key={i}>
            {i > 0 && ' '}
            <span data-place={places[i]}>{word}</span>
          </Fragment>
        ))}
      </span>
      {failed && <span className="gloss-bubble" role="status">Word details not available</span>}
    </span>
  );
}

/** BSB reverse interlinear: each English phrase over its Greek or Hebrew. */
export function BsbInterlinearText({ pairs, visible = pairs, ...rest }: Omit<PairProps, 'pair'> & { visible?: BsbPair[] }) {
  return (
    <span className="bsb-text">
      {visible.map((pair, index) => (
        <Fragment key={index}>
          <Pair pairs={pairs} pair={pair} {...rest} />
          {pair[0] && ' '}
        </Fragment>
      ))}
    </span>
  );
}
