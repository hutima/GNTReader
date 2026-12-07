// Only canonical Unicode, case and final-sigma differences are interchangeable.
export function accentedGreekLemma(lemma: string): string {
  return lemma.trim().toLowerCase().normalize('NFC').replace(/ς/gu, 'σ');
}

export function greekLexicalPos(pos: string): string {
  return pos === 'participle' || pos === 'infinitive' ? 'verb' : pos;
}

export function greekLexicalKey(lemma: string, pos: string): string {
  return greekLexicalPos(pos) + '|' + accentedGreekLemma(lemma);
}
