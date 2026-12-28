import type { LxxMorphology } from '@/io/lxxMorphology';

export interface TbesgEntry {
  e: string;
  d: string;
  relation: string | undefined;
  u: string;
  lemma: string;
  pos: string[];
  gloss: string;
}

export type TbesgIndex = Map<string, TbesgEntry[]>;

export function buildLexicon(text: string): TbesgIndex;
export function chooseGloss(index: TbesgIndex, lemma: string, pos: string): string | undefined;
export function generateBook(
  index: TbesgIndex,
  morph: LxxMorphology,
  editorial?: Readonly<Record<string, string>>,
  openLxx?: Readonly<Record<string, string>>,
): { glossary: Record<string, string>; aligned: number; glossed: number };
