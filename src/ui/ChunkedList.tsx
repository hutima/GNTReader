import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MutableRefObject, ReactNode, RefObject } from 'react';
import { flushSync } from 'react-dom';
import { CHUNK_SIZE, chunkWindow, type ChunkRange } from './chunkWindow';

/**
 * A long list that keeps only the blocks near the viewport in the DOM; two
 * spacer rows stand for the rest. `revealRef` renders the block of a row (and
 * its neighbours) at once, so that the caller can scroll to it.
 */
export function ChunkedList<T>({ items, renderRow, scrollRef, revealRef, children }: {
  items: readonly T[];
  renderRow(item: T): ReactNode;
  scrollRef: RefObject<HTMLDivElement>;
  revealRef?: MutableRefObject<(index: number) => void>;
  children?: ReactNode;
}) {
  const [state, setState] = useState({ items, range: [0, 1] as ChunkRange, row: 45 });
  if (state.items !== items) setState({ items, range: [0, 1], row: state.row });
  const [start, end] = state.items === items ? state.range : [0, 1];
  const listRef = useRef<HTMLUListElement | null>(null);
  // Measured block heights; the others are estimated from the row height.
  const measured = useRef({ items, heights: new Map<number, number>() });
  if (measured.current.items !== items) measured.current = { items, heights: new Map() };

  const count = Math.ceil(items.length / CHUNK_SIZE);
  const heights = Array.from({ length: count }, (_, block) => measured.current.heights.get(block)
    ?? Math.min(CHUNK_SIZE, items.length - block * CHUNK_SIZE) * state.row);
  const sum = (from: number, to: number) => heights.slice(from, to).reduce((a, b) => a + b, 0);

  /** Record the heights of the rendered blocks; returns the mean row height. */
  function measure(): number {
    const rows = listRef.current!.children;
    const shown = Math.min(end * CHUNK_SIZE, items.length) - start * CHUNK_SIZE;
    for (let at = 0; at < shown; at += CHUNK_SIZE) {
      const first = rows[1 + at] as HTMLElement;
      const next = rows[1 + Math.min(at + CHUNK_SIZE, shown)] as HTMLElement;
      const height = next.offsetTop - first.offsetTop;
      if (height > 0) measured.current.heights.set(start + at / CHUNK_SIZE, height);
    }
    const top = (rows[1] as HTMLElement | undefined)?.offsetTop ?? 0;
    const bottom = (rows[1 + shown] as HTMLElement | undefined)?.offsetTop ?? 0;
    return bottom > top ? (bottom - top) / shown : state.row;
  }

  /** Render another range, holding still the rows that stay on the page. */
  function show([from, to]: ChunkRange, row: number) {
    const scroller = scrollRef.current;
    const common = Math.max(from, start);
    const anchor = common < Math.min(to, end)
      ? listRef.current!.children[1 + (common - start) * CHUNK_SIZE]
      : undefined;
    const before = anchor?.getBoundingClientRect().top ?? 0;
    flushSync(() => setState({ items, range: [from, to], row }));
    const shift = anchor ? anchor.getBoundingClientRect().top - before : 0;
    if (scroller && Math.abs(shift) >= 1) scroller.scrollTop += shift;
  }

  const update = useRef(() => {});
  // A layout effect, so a scroll event never meets the previous render's range.
  useLayoutEffect(() => {
    update.current = () => {
      const scroller = scrollRef.current;
      const list = listRef.current;
      if (!scroller || !list || !scroller.clientHeight || !items.length) return;
      const row = measure();
      const top = scroller.getBoundingClientRect().top - list.getBoundingClientRect().top;
      const next = chunkWindow(heights, top, scroller.clientHeight, [start, end]);
      if (next[0] !== start || next[1] !== end || Math.abs(row - state.row) > 1) show(next, row);
    };
    if (revealRef) revealRef.current = (index) => {
      const block = Math.floor(index / CHUNK_SIZE);
      if (index < 0 || block >= count) return;
      measure();
      show([Math.max(0, block - 1), Math.min(count, block + 2)], state.row);
    };
  });

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const onScroll = () => update.current();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(onScroll);
    observer?.observe(scroller);
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      observer?.disconnect();
    };
  }, [scrollRef]);

  // New results start at the top, with the spacers sized from real rows.
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    const frame = requestAnimationFrame(() => update.current());
    return () => cancelAnimationFrame(frame);
  }, [items, scrollRef]);

  return (
    <ul className="hit-list lexeme-list chunked-list" ref={listRef}>
      <li className="chunk-spacer" aria-hidden="true" style={{ height: sum(0, start) }} />
      {items.slice(start * CHUNK_SIZE, end * CHUNK_SIZE).map(renderRow)}
      <li className="chunk-spacer" aria-hidden="true" style={{ height: sum(end, count) }} />
      {children}
    </ul>
  );
}
