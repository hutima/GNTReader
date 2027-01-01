import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import { LXX_SOURCE, LXX_WORKS } from '@/io/lxxBooks';
import { lxxVisibleChunks } from './lxxEditorial';

const DIAGRAMMER = 'https://hutima.github.io/ScriptureDiagrammer/';

/**
 * Opens the sentence of a word in Scripture Diagrammer: `#open=source:book:chapter:verse:word`.
 * The other app reads this format, so change both together. A Septuagint book goes by its
 * Swete work number, its verse by its printed label, and
 * its word by its place among the verse's real words: detached marks (¶ § ;) do not count.
 * That takes the `verse`; without it the link opens the whole verse.
 */
export function diagramLink(token: ReadingToken, verse?: ReadingVerse): string | undefined {
  const { testament, bookNum, chapter, wordIndex } = token;
  let place: (string | number)[] = [testament === 'gnt' ? 'gnt' : 'ot', bookNum, chapter, token.verse, wordIndex];
  if (token.sourceId === LXX_SOURCE) {
    const work = LXX_WORKS.find((item) => item.bookNum === bookNum)?.work;
    const label = token.lxxAnnotation?.verseLabel;
    if (!work || !label || !token.syntax?.sentence) return undefined; // no tree to show
    place = ['lxx', Number(work), chapter, label];
    const text = verse?.editionText;
    const words = text ? lxxVisibleChunks(text.display ?? text.text, label).filter((c) => c.parts) : [];
    const at = words.findIndex((c) => c.index === wordIndex - 1);
    if (at >= 0) place.push(at + 1);
  }
  return `${DIAGRAMMER}#open=${place.join(':')}`;
}
