/**
 * Swete's Greek Old Testament verse -> English BSB verse(s), from
 * public/lxx-verse-map.json (format: scripts/generate/lxx_verse_map.py).
 */
export interface LxxVerseMapWork {
  code: string;
  map?: Record<string, string>;
  none?: Record<string, string>;
}

export interface LxxVerseMap {
  version: 1;
  works: Record<string, LxxVerseMapWork>;
}

export interface BsbVerseRef {
  code: string;
  chapter: number;
  verse: number;
}

const wholeNumber = /^\d+$/;

/** How far `verse` lies into `span` ("5", "35a" or "3-9"), or undefined if it is outside. */
function offsetIn(span: string, verse: string): number | undefined {
  if (span === verse) return 0;
  const [first, last] = span.split('-');
  if (last === undefined || !wholeNumber.test(verse)) return undefined;
  const n = Number(verse);
  return n >= Number(first) && n <= Number(last) ? n - Number(first) : undefined;
}

/** Empty when the work is not mapped or the Greek verse has no English verse. */
export function lxxToBsb(data: LxxVerseMap, work: string, chapter: string, verse: string): BsbVerseRef[] {
  const entry = data.works[work];
  if (!entry) return [];
  if (entry.none?.[chapter]?.split(',').some((span) => offsetIn(span, verse) !== undefined)) return [];
  for (const item of entry.map?.[chapter]?.split(' ') ?? []) {
    const [span, targets] = item.split('=');
    const offset = offsetIn(span!, verse);
    if (offset === undefined) continue;
    return targets!.split('+').map((target) => {
      const same = target.endsWith('*');
      const parts = target.replace('*', '').split(':');
      const [c, v] = parts[parts.length - 1]!.split('.').map(Number);
      return { code: parts.length > 1 ? parts[0]! : entry.code, chapter: c!, verse: v! + (same ? 0 : offset) };
    });
  }
  // Unlisted: the same numbers, which only a numeric chapter and verse can have.
  return wholeNumber.test(chapter) && wholeNumber.test(verse)
    ? [{ code: entry.code, chapter: Number(chapter), verse: Number(verse) }]
    : [];
}
