import loans from './lxxHebrewLoans.json';

/**
 * Hebrew words that the LXX writes in Greek letters (`ἁβαρκηνείν`, Judges 8:7, is בַּרְקָן "brier"),
 * keyed like the glosses, each with its Hebrew Strong's number. Read in the verse, not by a person.
 */
const numbers: Readonly<Partial<Record<string, string>>> = loans;

/** The Hebrew Strong's number (`H1303`) behind an LXX word, by its lexical key (`noun|ἁβαρκηνείν`). */
export function hebrewLoan(lexicalKey: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(numbers, lexicalKey) ? numbers[lexicalKey] : undefined;
}

const byNumber = new Map<string, string[]>();
for (const [key, number] of Object.entries(loans)) {
  const lemma = key.slice(key.indexOf('|') + 1).replace(/σ$/u, 'ς');
  const known = byNumber.get(number) ?? [];
  if (!known.includes(lemma)) known.push(lemma);
  byNumber.set(number, known);
}

/** LXX words that write this Hebrew word in Greek letters; `strong` has no prefix, as in the lexicon. */
export function lxxLoansOf(strong: string): readonly string[] {
  return byNumber.get(`H${strong}`) ?? [];
}
