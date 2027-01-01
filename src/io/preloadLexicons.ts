import type { ReadingLanguage } from '@/domain/schema';
import { loadGreekLexicon } from './greekLexicon';
import { loadHebrewLexicon } from './hebrewLexicon';
import { preloadRoots } from './roots';
import { loadStrongs } from './strongs';

/** Start the loads early; failures stay silent and are retried on real use. */
export function preloadLexicons(language: ReadingLanguage): void {
  void loadStrongs(language).catch(() => {});
  preloadRoots();
  if (language === 'grc') void loadGreekLexicon().catch(() => {});
  else void loadHebrewLexicon().catch(() => {});
}
