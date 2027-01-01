import type { BookVariants, VariantNote } from '@/io/variants';

export type VariantSetting = 'off' | 'main' | 'all';

/** A note as shown: lettered within its verse. */
export interface ShownVariant {
  letter: string;
  /** "chapter:verse" */
  ref: string;
  note: VariantNote;
}

/** A verse's shown notes, by the word each letter follows. */
export type VerseVariants = Map<number, ShownVariant[]>;

const MAIN = ['WH', '⟦WH⟧', 'Treg', 'NA27', 'NA28'];

/** Whether Westcott-Hort, Tregelles or Nestle-Aland has another reading in its text. */
export const isMainVariant = (note: VariantNote) =>
  note[3].some(([, editions]) => editions.split(' ').some((edition) => MAIN.includes(edition)));

/** Letters are given after filtering, so each verse starts at a. */
export function shownVariants(book: BookVariants, setting: VariantSetting): Map<string, VerseVariants> {
  const verses = new Map<string, VerseVariants>();
  if (setting === 'off') return verses;
  for (const [ref, notes] of Object.entries(book)) {
    const words: VerseVariants = new Map();
    notes.filter((note) => setting === 'all' || isMainVariant(note)).forEach((note, index) => {
      const shown = { letter: String.fromCharCode(97 + index), ref, note };
      words.set(note[0], [...(words.get(note[0]) ?? []), shown]);
    });
    if (words.size) verses.set(ref, words);
  }
  return verses;
}

const EDITION_NAMES: Record<string, string> = {
  WH: 'Westcott-Hort 1881',
  '⟦WH⟧': 'Westcott-Hort 1881, in double brackets',
  WHmarg: 'Westcott-Hort 1881, margin',
  WHapp: 'Westcott-Hort 1881, appendix',
  Treg: 'Tregelles 1857–79',
  Tregmarg: 'Tregelles 1857–79, margin',
  NA27: 'Nestle-Aland 27',
  NA28: 'Nestle-Aland 28',
  RP: 'Robinson-Pierpont Byzantine text 2005',
  TR: 'Textus Receptus',
  NIV: 'the Greek text behind the NIV',
  Holmes: 'Michael W. Holmes, editor of this text',
  Greeven: 'Greeven',
};

/** "WH em NA28" in words; "em" marks the next edition's reading as an emendation. */
export function editionNames(editions: string): string {
  const names: string[] = [];
  let emended = false;
  for (const edition of editions.split(' ')) {
    if (edition === 'em') {
      emended = true;
      continue;
    }
    const name = EDITION_NAMES[edition] ?? edition;
    names.push(emended ? `${name} (an emendation, a conjectured wording)` : name);
    emended = false;
  }
  return names.join('; ');
}

/** What an edition does with the noted text: the words to say, then the Greek, if any. */
export function readingParts(reading: string, text: string): [say: string, greek: string] {
  if (reading === '–') return ['leaves out', text];
  if (reading === '⟦⟧') return ['prints these words in double brackets', ''];
  // The parser's only English: added verses, with or without their words.
  const verses = /^\+ ((?:the intermediate ending and )?verses [\d–:]+)(?:: (.*))?$/u.exec(reading);
  if (verses) return [`adds ${verses[1]}`, verses[2] ?? ''];
  if (reading.startsWith('+ ')) return ['adds', reading.slice(2)];
  return ['', reading];
}
