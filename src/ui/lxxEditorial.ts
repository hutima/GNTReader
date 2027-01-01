import { lxxWordParts } from '@/io/lxxMorphology';

const DIGIT = '0-9⁰¹²³⁴⁵⁶⁷⁸⁹';
// `(3)`, `(⁵)`, `(1⁶)`, `(17b-19)`, `(??)`, `()`, `⁽)`: alternate verse numbers, or what the scan left of them.
const PARENTHESIZED = new RegExp(`[(⁽]+(?:[${DIGIT}]+[a-zªᵇ]?(?:[-–][${DIGIT}]+[a-z]?)?|\\?+)?[)⁾]+`, 'gu');
// The same numbers without parentheses, alone or glued to the word they precede.
const BARE_NUMBER = new RegExp(`^[${DIGIT}]+(?=$|\\p{Script=Greek})`, 'u');
// Printed chapter numerals. A single I or X may be a misread Greek capital, so only V stands alone.
const ROMAN_NUMERAL = /^(?:[IVXLCDM]{2,}|V)(?=$|\p{Script=Greek})/u;

/**
 * Hides Swete's section marks, alternate verse numbers and leftover chapter
 * numerals from one printed word (a space-separated chunk). Display only: the
 * chunk may come back empty, and the caller keeps its position so word indexes
 * still match the morphology and syntax. Parenthesized words are kept.
 */
export function stripLxxEditorialMarks(chunk: string): string {
  return chunk
    .replace(/[¶§]/gu, '')
    // A spare bracket in front of such a number: `)(⁵)κατὰ`.
    .replace(/^[)⁾]+(?=[(⁽]|$)/u, '')
    .replace(PARENTHESIZED, ' ')
    .trim()
    .replace(BARE_NUMBER, '')
    .replace(ROMAN_NUMERAL, '');
}

/** The same for running text, such as a heading or a verse without word data. */
export function stripLxxEditorialText(text: string): string {
  return text.split(/\s+/u).map(stripLxxEditorialMarks).filter(Boolean).join(' ');
}

/**
 * The chunks of a verse that the reader shows, with their place in the text. Those with
 * `parts` are the words of the published trees (`lxx-trees/`), in the same order.
 */
export function lxxVisibleChunks(display: string, label: string) {
  const marker = /^[0-9⁰¹²³⁴⁵⁶⁷⁸⁹]+(?=\s|\p{Script=Greek})/u.exec(display)?.[0];
  const markerLength = marker?.normalize('NFKC') === label ? marker.length : 0;
  return display.split(' ').flatMap((source, index) => {
    const chunk = stripLxxEditorialMarks(index === 0 ? source.slice(markerLength) : source);
    return chunk ? [{ index, chunk, parts: lxxWordParts(chunk) }] : [];
  });
}
