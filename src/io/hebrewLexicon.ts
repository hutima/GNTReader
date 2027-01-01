import { bareHebrewStrong } from './strongs';
import revision from './hebrewLexiconRevision.json';

/** For each bare Hebrew Strong's number: book number → count and first verses (scripts/generate/hebrew-lexicon.ts). */
export type HebrewLexicon = Record<string, Record<string, [count: number, verses: [chapter: number, verse: number][]]>>;

let cache: Promise<HebrewLexicon> | undefined;

export function loadHebrewLexicon(): Promise<HebrewLexicon> {
  const base = import.meta.env.BASE_URL.replace(/\/$/u, '');
  cache ??= fetch(`${base}/wordstudy/hebrew-lexicon-v1.json?rev=${revision}`).then(async (response) => {
    if (!response.ok) throw new Error(`Hebrew lexicon HTTP ${response.status}`);
    return (await response.json()) as HebrewLexicon;
  }).catch((error: unknown) => {
    cache = undefined;
    throw error;
  });
  return cache;
}

export function clearHebrewLexiconCache(): void {
  cache = undefined;
}

/** A Hebrew or Aramaic word; `strongs` has several numbers where a list joins them (H7791, H7792 "wall"). */
export interface HebrewWord {
  strongs: string[];
  lemma: string;
  gloss: string;
}

export const hebrewSourceId = (strong: string) => `hbo:H${bareHebrewStrong(strong)}`;
