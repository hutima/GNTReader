/** Rows per block of a chunked list. */
export const CHUNK_SIZE = 60;

export type ChunkRange = [start: number, end: number];

/**
 * The blocks to render when the viewport starts `top` px into the list: every
 * block within one screen of it, plus those already rendered within three.
 */
export function chunkWindow(
  heights: readonly number[], top: number, view: number, [start, end]: ChunkRange,
): ChunkRange {
  const within = (screens: number): ChunkRange => {
    const from = top - screens * view;
    const to = top + (screens + 1) * view;
    let first = 0;
    let y = 0;
    while (first < heights.length - 1 && y + heights[first]! <= from) y += heights[first++]!;
    let last = first;
    while (last < heights.length && y < to) y += heights[last++]!;
    return [first, Math.max(last, first + 1)];
  };
  const need = within(1);
  const keep = within(3);
  const kept: ChunkRange = [Math.max(start, keep[0]), Math.min(end, keep[1])];
  return kept[0] < kept[1]
    ? [Math.min(need[0], kept[0]), Math.max(need[1], kept[1])]
    : need;
}
