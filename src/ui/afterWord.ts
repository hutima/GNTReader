import type { ReadingToken } from '@/domain/schema';
import type { DisplayMode } from '@/state/store';
import { displayGloss } from './morph';

/**
 * The source `after` attribute is a bare separator: " " (word break), Greek
 * punctuation (· , . ; ’ — a space follows it in running text), Hebrew maqqef
 * "־" (joins the next word, NO space) or sof pasuq "׃". Absent/empty means
 * the next morpheme joins directly (Hebrew prefixes).
 */
export function afterParts(after: string | undefined): { mark: string; space: boolean } {
  if (!after) return { mark: '', space: false };
  if (after === ' ') return { mark: '', space: true };
  return { mark: after, space: after !== '־' };
}

/** Whether running text has a space after this word and its punctuation. Hebrew glosses stand apart. */
export const spaceAfter = (token: ReadingToken, mode: DisplayMode) =>
  afterParts(token.after).space || (mode === 'gloss' && token.language === 'hbo' && Boolean(displayGloss(token)));
