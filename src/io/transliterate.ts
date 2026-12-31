// Greek transliteration in the SBL general-purpose style, for the word as
// printed (ADR-0001, amendment 2026-12-30).

const LETTERS: Readonly<Partial<Record<string, string>>> = {
  α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'ē', θ: 'th',
  ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p',
  ρ: 'r', σ: 's', ς: 's', ϲ: 's', τ: 't', υ: 'y', φ: 'ph', χ: 'ch', ψ: 'ps', ω: 'ō',
};

const ROUGH = '\u0314';
const SMOOTH = '\u0313';
const DIAERESIS = '\u0308';
/** Apostrophe-like characters that mark elision when they end a word. */
const ELISION = /^['’ʼ᾽᾿]/u;
const VOWELS = 'αεηιουω';

interface Letter {
  base: string;
  marks: string;
  upper: boolean;
  /** Text between this letter and the next one. */
  tail: string;
}

function greekLetters(word: string): Letter[] {
  const letters: Letter[] = [];
  let roughNext = false;
  for (const ch of word.normalize('NFD')) {
    const last = letters.at(-1);
    if (ch === '῾' || ch === 'ʽ') {
      roughNext = true;
    } else if (/\p{M}/u.test(ch)) {
      if (last && !last.tail) last.marks += ch;
    } else if (/\p{L}/u.test(ch) && /\p{Script=Greek}/u.test(ch)) {
      const base = ch.toLowerCase();
      letters.push({ base, marks: roughNext ? ROUGH : '', upper: base !== ch, tail: '' });
      roughNext = false;
    } else if (last) {
      last.tail += ch;
    }
  }
  return letters;
}

function isDiphthong(first: Letter | undefined, second: Letter | undefined): boolean {
  if (!first || !second || first.tail || second.marks.includes(DIAERESIS)) return false;
  if (second.base === 'υ') return 'αεηοω'.includes(first.base);
  return second.base === 'ι' && 'αεου'.includes(first.base);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Returns '' when the input has no Greek letters. Punctuation is dropped. */
export function transliterateGreek(word: string): string {
  const letters = greekLetters(word);
  const [first, second] = letters;
  if (!first) return '';

  // A word-initial rough breathing sits on the second vowel of a diphthong.
  const rough =
    VOWELS.includes(first.base) &&
    (first.marks.includes(ROUGH) ||
      (isDiphthong(first, second) && second!.marks.includes(ROUGH)));

  const pieces = letters.map((letter, i) => {
    const next = letters[i + 1];
    let out = LETTERS[letter.base] ?? letter.base;
    if (letter.base === 'γ' && next && 'γκξχ'.includes(next.base)) out = 'n';
    else if (letter.base === 'ρ' && letter.marks.includes(ROUGH)) out = 'rh';
    else if (letter.base === 'υ') {
      const afterVowel = isDiphthong(letters[i - 1], letter);
      const beforeIota = next?.base === 'ι' && !next.marks.includes(DIAERESIS);
      if (afterVowel || beforeIota) out = 'u';
    }
    if (i === 0 && rough) out = `h${out}`;
    return letter.upper ? capitalize(out) : out;
  });

  let result = pieces.join('');
  if (letters.length > 1 && letters.every((letter) => letter.upper)) {
    result = result.toUpperCase();
  }

  const last = letters.at(-1)!;
  const elided =
    ELISION.test(last.tail) || (!VOWELS.includes(last.base) && last.marks.includes(SMOOTH));
  return elided ? `${result}’` : result;
}
