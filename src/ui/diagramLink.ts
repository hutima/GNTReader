import type { ReadingToken } from '@/domain/schema';
import { LXX_SOURCE, LXX_WORKS } from '@/io/lxxBooks';

const DIAGRAMMER = 'https://hutima.github.io/ScriptureDiagrammer/';

/**
 * Opens the sentence of a word in Scripture Diagrammer: `#open=source:book:chapter:verse:word`.
 * The other app reads this format, so change both together. A Septuagint book goes by its
 * Swete work number, its verse by its printed label.
 */
export function diagramLink(token: ReadingToken): string | undefined {
  const { testament, bookNum, chapter, wordIndex } = token;
  let place = [testament === 'gnt' ? 'gnt' : 'ot', bookNum, chapter, token.verse, wordIndex];
  if (token.sourceId === LXX_SOURCE) {
    const work = LXX_WORKS.find((item) => item.bookNum === bookNum)?.work;
    const verse = token.lxxAnnotation?.verseLabel;
    if (!work || !verse || !token.syntax?.sentence) return undefined; // no tree to show
    place = ['lxx', Number(work), chapter, verse, wordIndex];
  }
  return `${DIAGRAMMER}#open=${place.join(':')}`;
}
