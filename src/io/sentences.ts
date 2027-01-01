import type { ReadingToken } from '@/domain/schema';

export type SentencePlace = NonNullable<NonNullable<ReadingToken['syntax']>['sentence']>;

/**
 * The place of each word in one sentence (words in reading order). `clauses` holds the
 * clause of each word, undefined for a word that only joins or introduces one (καί, ἵνα):
 * it goes with the word after it where `joinsNext` allows, else with the one before.
 */
export function placeWords<C>(
  sentence: { id: string; range: string },
  clauses: readonly (C | undefined)[],
  subjectOf: (words: number[], clause: C | undefined) => SentencePlace['subject'],
  joinsNext: (index: number) => boolean = () => true,
): SentencePlace[] {
  const held = [...clauses];
  for (let i = held.length - 2; i >= 0; i--) {
    if (held[i] === undefined && joinsNext(i)) held[i] = held[i + 1];
  }
  for (let i = 0; i < held.length; i++) held[i] ??= held[i - 1];
  // Only a joining word that opens the sentence and was kept from the next is left.
  for (let i = held.length - 2; i >= 0; i--) held[i] ??= held[i + 1];

  const members = new Map<C | undefined, number[]>();
  held.forEach((clause, i) => {
    const words = members.get(clause);
    if (words) words.push(i);
    else members.set(clause, [i]);
  });
  const places: SentencePlace[] = [];
  let number = 0;
  for (const [clause, words] of members) {
    number++;
    const subject = subjectOf(words, clause);
    for (const i of words) {
      places[i] = {
        ...sentence,
        clause: number,
        ...(subject ? { subject } : {}),
        ...(i === words[0] ? { opens: true } : {}),
        ...(i === words[words.length - 1] ? { closes: true } : {}),
        ...(clauses[i] === undefined ? { joins: true } : {}),
      };
    }
  }
  return places;
}
