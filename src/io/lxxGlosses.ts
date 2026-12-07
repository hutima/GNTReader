import type { ReadingToken } from '@/domain/schema';
import { LXX_SOURCE, LXX_WORKS } from './lxxBooks';

// Compact per-work dictionary glosses generated from STEPBible TBESG.
// Bundle in the app shell so already-downloaded Swete chapters can be glossed
// offline without invalidating or rewriting existing normalized chapters.
const glossaries = import.meta.glob<Record<string, string>>('./lxx-glosses/*.json', { eager: true, import: 'default' });

export const LXX_GLOSS_SOURCE_URL = 'https://stepbible.github.io/STEPBible-Data/';

export function lxxGlossForToken(token: ReadingToken): string | undefined {
  if (token.sourceId !== LXX_SOURCE || !token.lxxAnnotation || token.lxxAnnotation.confidence === 'low' || !token.lemma || !token.pos) return undefined;
  const work = LXX_WORKS.find(entry => entry.bookNum === token.bookNum)?.work;
  if (!work) return undefined;
  const pos = token.pos === 'participle' || token.pos === 'infinitive' ? 'verb' : token.pos;
  const lemma = token.lemma.trim().toLowerCase().normalize('NFC').replace(/ς/gu, 'σ');
  return glossaries[`./lxx-glosses/${work}.json`]?.[`${pos}|${lemma}`];
}
