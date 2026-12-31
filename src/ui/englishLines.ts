import type { BsbPair } from '@/io/bsbInterlinear';

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** Keep each tap target intact and pass the complete verse to word lookup.
 * Match words rather than punctuation, which differs between BSB editions.
 * If a phrase crosses a line break it stays on the line where it begins. */
export function englishLinePairs(lines: { text: string }[], pairs: BsbPair[]): BsbPair[][] {
  if (lines.length < 2) return [pairs];
  const groups = lines.map((): BsbPair[] => []);
  const source = lines.flatMap(({ text }, line) => words(text).map((word) => ({ word, line })));
  let at = 0;
  for (const pair of pairs) {
    const phrase = words(pair[0]);
    // Resynchronise after a word absent from the interlinear, without
    // jumping to a distant occurrence of a common word.
    if (phrase.length && source[at]?.word !== phrase[0]) {
      const skip = source.slice(at, at + 5).findIndex(({ word }) => word === phrase[0]);
      if (skip > 0) at += skip;
    }
    const line = source[at]?.line ?? lines.length - 1;
    groups[line]!.push(pair);
    at += phrase.length;
  }
  return groups;
}
