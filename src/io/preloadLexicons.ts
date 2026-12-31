import type { ReadingLanguage } from '@/domain/schema';
import { loadGreekLexicon } from './greekLexicon';
import { loadStrongs } from './strongs';

/** Start the loads early; failures stay silent and are retried on real use. */
export function preloadLexicons(language: ReadingLanguage): void {
  void loadStrongs(language).catch(() => {});
  if (language === 'grc') void loadGreekLexicon().catch(() => {});
}
