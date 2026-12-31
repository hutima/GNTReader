import type { ReadingVerse } from '@/domain/schema';

const LETTERS = [
  ['א', 'Aleph'], ['ב', 'Beth'], ['ג', 'Gimel'], ['ד', 'Daleth'], ['ה', 'He'], ['ו', 'Waw'], ['ז', 'Zayin'], ['ח', 'Heth'],
  ['ט', 'Teth'], ['י', 'Yodh'], ['כ', 'Kaph'], ['ל', 'Lamedh'], ['מ', 'Mem'], ['נ', 'Nun'], ['ס', 'Samekh'], ['ע', 'Ayin'],
  ['פ', 'Pe'], ['צ', 'Tsadhe'], ['ק', 'Qoph'], ['ר', 'Resh'], ['ש', 'Shin'], ['ת', 'Taw'],
] as const;

/** The Hebrew letter that opens this verse's section of Psalm 119 (Greek 118): eight verses to a letter. */
export function acrosticLetter(verse: ReadingVerse): readonly [string, string] | undefined {
  if (verse.testament !== 'ot' || verse.bookNum !== 19 || (verse.verse - 1) % 8 !== 0) return undefined;
  return verse.chapter === (verse.language === 'grc' ? 118 : 119) ? LETTERS[(verse.verse - 1) / 8] : undefined;
}
