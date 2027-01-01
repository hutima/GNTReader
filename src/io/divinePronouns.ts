import type { ReadingChapter, ReadingToken } from '@/domain/schema';

/**
 * The BSB capitalizes pronouns for God ("He", "You", "My"). The reader shows them in lowercase unless they start a
 * sentence. Only the case of these words changes: every other character, and so every word link, stays as published.
 * It runs when a chapter or interlinear file is loaded, so new data from the publisher needs no extra step.
 *
 * A capitalized pronoun inside a sentence is always a divine one in the BSB, so the work is to find sentence starts.
 * These follow the BSB's own use for other pronouns: a capital after . ? ! and a colon, and at the start of a
 * quotation; lowercase after a comma, semicolon, dash, opening parenthesis and at a new line of poetry or verse.
 */
const PRONOUNS = new Set(('He Him His Himself You Your Yours Yourself Me My Mine Myself We Us Our Ours Ourselves ' +
  'Who Whom Whose One').split(' '));

/** "One" stays a title after these ("the Holy One"); "the One who sent me" is a pronoun. */
const TITLE_BEFORE_ONE = /(?:Holy|Mighty|Righteous|Chosen|Anointed|Blessed|Beloved|Majestic|Living|Sovereign|True|Invisible|Eternal) $/u;
/** "The LORD is One", "God is One": a statement about God, not a pronoun. */
const IS_ONE = /(?:LORD|Lord|God) is $/u;
/** Names made of several words, which keep all their capitals. */
const NAMES = /Not My People|LORD Our Righteousness|LORD Is My Banner|Rahab Who Sits Still/gu;

const SPEECH = 'said|asked|replied|answered|inquired|told|commanded|cautioned';
/** “Where is he?” He asked. — the narrator's words finish the sentence. In ?” He said, “No.” they open a new one. */
const ATTRIBUTION = new RegExp(`^(?:He|His mother) (?:${SPEECH})\\b[^,.“]*\\.`, 'u');
/** “Look,” He was told, “Your mother ...” — the second part continues the quoted sentence. */
const RESUMED_QUOTE = new RegExp(`,[’”] [^“‘”’.?!,]*\\b(?:${SPEECH})\\b[^“‘”’.?!,]*, [“‘]$`, 'u');
/** After a colon the BSB capitalizes a clause but not a list of nouns: Deuteronomy 11:2. */
const NOUN_LIST = /^His greatness, His mighty hand/u;

/** Carried from verse to verse, since a sentence may run on. Make a new one for each chapter. */
export interface SentenceState {
  start: boolean;
  /** For each open parenthesis: whether it opened where a sentence could start. */
  parentheses: boolean[];
}

export function newSentenceState(): SentenceState {
  return { start: true, parentheses: [] };
}

/** One verse, in any number of pieces (poetry lines, interlinear phrases). Returns the same pieces; updates `state`. */
export function lowercaseDivinePronouns(pieces: string[], state: SentenceState): string[] {
  const verse = pieces.join(' ');
  const names = [...verse.matchAll(NAMES)].map((m) => [m.index, m.index + m[0].length] as const);
  let out = '';
  // Set by ? or ! until the next word: inside a closed quotation they may not end the narrator's sentence.
  let exclaimed = false;
  let quoteClosed = false;

  for (const match of verse.matchAll(/\p{L}+(?:[’-]\p{L}+)*|\.\.\.|[^\p{L}]/gu)) {
    const text = match[0];
    const at = match.index;
    if (!/\p{L}/u.test(text)) {
      out += text;
      if (text === '...' || text === '…' || /[,;—]/u.test(text)) state.start = exclaimed = false;
      else if (/[.?!:]/u.test(text)) {
        state.start = true;
        exclaimed = text === '?' || text === '!';
        quoteClosed = false;
      } else if (text === '“' || text === '‘') {
        state.start = !RESUMED_QUOTE.test(verse.slice(0, at + 1));
        exclaimed = false;
      } else if (text === '”' || text === '’') quoteClosed = true;
      else if (text === '(') state.parentheses.push(state.start);
      else if (text === ')') state.start = (state.parentheses.pop() ?? true) && state.start;
      continue;
    }
    // "Selah" and "Higgaion" stand outside the sentence around them.
    if (text === 'Selah' || text === 'Higgaion') {
      out += text;
      continue;
    }
    const before = verse.slice(0, at);
    const after = verse.slice(at);
    const starts = state.start
      && !(exclaimed && quoteClosed && ATTRIBUTION.test(after))
      && !(before.endsWith(': ') && NOUN_LIST.test(after));
    const keep = starts || !PRONOUNS.has(text)
      || (text === 'One' && (TITLE_BEFORE_ONE.test(before) || IS_ONE.test(before)))
      || names.some(([from, to]) => at >= from && at < to);
    out += keep ? text : text.toLowerCase();
    state.start = exclaimed = quoteClosed = false;
  }

  let from = 0;
  return pieces.map((piece) => {
    const same = out.slice(from, from + piece.length);
    from += piece.length + 1;
    return same;
  });
}

const GLOSS_TITLE_ONE = /(?:Holy|holy|Mighty|Righteous|Chosen|Blessed|Beloved|Living|True|Invisible|Eternal) \[?$/u;
/** Words that introduce speech; an untranslated ὅτι after one of them stands for an opening quotation mark. */
const SPEECH_LEMMAS = new Set(['λέγω', 'φημί', 'κράζω', 'μαρτυρέω', 'λόγος']);
const SPEECH_DISTANCE = 5;

function lowercasePronounsIn(gloss: string, start: boolean): string {
  return gloss.replace(/\p{L}+(?:[’'-]\p{L}+)*/gu, (word, at: number) => {
    const first = start;
    start = false;
    if (first || !PRONOUNS.has(word) || (word === 'One' && GLOSS_TITLE_ONE.test(gloss.slice(0, at)))) return word;
    return word.toLowerCase();
  });
}

/** A gloss in a list (word study, lexicon), outside any sentence. */
export function lowercaseListedGloss(gloss: string): string {
  return lowercasePronounsIn(gloss, false);
}

/**
 * The word glosses of the Greek New Testament (Berean Interlinear) capitalize the same pronouns. Here the Greek
 * punctuation gives the sentence starts: full stop, question mark and raised dot, after which the source itself
 * capitalizes. Tokens are in reading order and may run over several chapters. Hebrew glosses have no such capitals.
 */
export function lowercaseDivineGlosses(tokens: ReadingToken[]): ReadingToken[] {
  let start = true;
  return tokens.map((token, i) => {
    let gloss = token.gloss;
    if (gloss && /\p{L}/u.test(gloss)) {
      gloss = lowercasePronounsIn(gloss, start);
      start = false;
    } else if (token.lemma?.normalize('NFC') === 'ὅτι') {
      start ||= tokens.slice(Math.max(0, i - SPEECH_DISTANCE), i).some((t) => SPEECH_LEMMAS.has(t.lemma?.normalize('NFC') ?? ''));
    }
    if (/[.;·\u0387\u037e]/u.test(token.after ?? '')) start = true;
    else if (token.after?.includes(',')) start = false;
    return gloss === token.gloss ? token : { ...token, gloss };
  });
}

/** The same for parsed chapters in reading order. */
export function restyleGreekGlosses(chapters: ReadingChapter[]): ReadingChapter[] {
  const tokens = lowercaseDivineGlosses(chapters.flatMap((chapter) => chapter.verses.flatMap((verse) => verse.tokens)));
  let next = 0;
  return chapters.map((chapter) => ({
    ...chapter,
    verses: chapter.verses.map((verse) => ({ ...verse, tokens: verse.tokens.map(() => tokens[next++]!) })),
  }));
}
