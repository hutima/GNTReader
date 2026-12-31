/** Small English inflector for the mechanical LXX glosses (see lxxMorphGloss.ts). */

const IRREGULAR_VERBS = `arise arose arisen|bear bore borne|beat beat beaten|become became become|beget begot begotten|begin began begun|bend bent bent|bind bound bound|bite bit bitten|blow blew blown|break broke broken|breed bred bred|bring brought brought|build built built|burst burst burst|buy bought bought|cast cast cast|catch caught caught|choose chose chosen|cling clung clung|come came come|cut cut cut|deal dealt dealt|dig dug dug|do did done|draw drew drawn|drink drank drunk|drive drove driven|dwell dwelt dwelt|eat ate eaten|fall fell fallen|feed fed fed|feel felt felt|fight fought fought|find found found|flee fled fled|fling flung flung|fly flew flown|forbid forbade forbidden|foresee foresaw foreseen|foretell foretold foretold|forget forgot forgotten|forgive forgave forgiven|forsake forsook forsaken|freeze froze frozen|get got gotten|give gave given|go went gone|grind ground ground|grow grew grown|hang hung hung|have had had|hear heard heard|hide hid hidden|hit hit hit|hold held held|hurt hurt hurt|keep kept kept|kneel knelt knelt|know knew known|lay laid laid|lead led led|leave left left|lend lent lent|let let let|lie lay lain|lose lost lost|make made made|mean meant meant|meet met met|mislead misled misled|mow mowed mown|overcome overcame overcome|overtake overtook overtaken|overthrow overthrew overthrown|pay paid paid|put put put|read read read|rend rent rent|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said said|see saw seen|seek sought sought|sell sold sold|send sent sent|set set set|sew sewed sewn|shake shook shaken|shed shed shed|shine shone shone|shoot shot shot|show showed shown|shut shut shut|sing sang sung|sink sank sunk|sit sat sat|slay slew slain|sleep slept slept|sling slung slung|smite smote smitten|sow sowed sown|speak spoke spoken|spend spent spent|spin spun spun|spit spat spat|split split split|spread spread spread|spring sprang sprung|stand stood stood|steal stole stolen|stick stuck stuck|strike struck struck|strive strove striven|swear swore sworn|sweep swept swept|swell swelled swollen|swim swam swum|take took taken|teach taught taught|tear tore torn|tell told told|think thought thought|throw threw thrown|tread trod trodden|undergo underwent undergone|understand understood understood|uphold upheld upheld|wear wore worn|weave wove woven|weep wept wept|win won won|withdraw withdrew withdrawn|withhold withheld withheld|withstand withstood withstood|wring wrung wrung|write wrote written`;

const irregularVerbs = new Map(IRREGULAR_VERBS.split('|').map((row) => {
  const [base, past, participle] = row.split(' ') as [string, string, string];
  return [base, { past, participle }];
}));

/** Two-syllable verbs that double their last consonant; one-syllable verbs are found by shape. */
const DOUBLING = new Set(['abhor', 'begin', 'beget', 'commit', 'compel', 'defer', 'deter', 'expel', 'forget', 'occur', 'omit', 'permit', 'prefer', 'rebel', 'refer', 'regret', 'submit', 'transfer', 'worship']);

function doublesFinal(word: string): boolean {
  return DOUBLING.has(word) || /^(?:[^aeiou]*|qu)[aeiou][bdgklmnprtvz]$/u.test(word);
}

function splitHead(phrase: string): [head: string, rest: string] {
  const space = phrase.indexOf(' ');
  return space < 0 ? [phrase, ''] : [phrase.slice(0, space), phrase.slice(space)];
}

function withHead(phrase: string, change: (head: string) => string): string {
  const [head, rest] = splitHead(phrase);
  return change(head) + rest;
}

function regularPast(word: string): string {
  if (word.endsWith('e')) return `${word}d`;
  if (/[^aeiou]y$/u.test(word)) return `${word.slice(0, -1)}ied`;
  return `${word}${doublesFinal(word) ? word.at(-1) : ''}ed`;
}

export function sForm(word: string): string {
  if (word === 'have') return 'has';
  if (/[^aeiou]y$/u.test(word)) return `${word.slice(0, -1)}ies`;
  return /(?:s|x|z|ch|sh|[^aeiou]o)$/u.test(word) ? `${word}es` : `${word}s`;
}

/** "go out" -> "went out" */
export const pastTense = (phrase: string) =>
  withHead(phrase, (word) => irregularVerbs.get(word)?.past ?? regularPast(word));

/** "go out" -> "gone out"; "be able" -> "been able" */
export const pastParticiple = (phrase: string) =>
  withHead(phrase, (word) => (word === 'be' ? 'been' : irregularVerbs.get(word)?.participle ?? regularPast(word)));

/** "go out" -> "going out" */
export const presentParticiple = (phrase: string) => withHead(phrase, (word) => {
  if (word.endsWith('ie')) return `${word.slice(0, -2)}ying`;
  if (/[^eoy]e$/u.test(word) && word !== 'be') return `${word.slice(0, -1)}ing`;
  return `${word}${doublesFinal(word) ? word.at(-1) : ''}ing`;
});

/** "go out" -> "goes out" */
export const thirdPerson = (phrase: string) => withHead(phrase, sForm);

const IRREGULAR_PLURALS = new Map(Object.entries({
  man: 'men', woman: 'women', child: 'children', foot: 'feet', tooth: 'teeth', ox: 'oxen', mouse: 'mice', louse: 'lice', goose: 'geese',
  human: 'humans', wife: 'wives', life: 'lives', knife: 'knives', loaf: 'loaves', leaf: 'leaves', calf: 'calves', half: 'halves', wolf: 'wolves',
  thief: 'thieves', sheaf: 'sheaves', hoof: 'hooves', shelf: 'shelves', self: 'selves', elf: 'elves', bread: 'loaves', person: 'people', passerby: 'passersby',
}));
const NO_PLURAL = new Set(['sheep', 'cattle', 'fish', 'deer', 'swine', 'offspring', 'people', 'wood', 'gold', 'silver', 'money', 'blood', 'flesh', 'wrath',
  'midst', 'food', 'wheat', 'barley', 'fire', 'dust', 'earth', 'oil', 'wine', 'grass', 'incense', 'property', 'wealth', 'fruit', 'good', 'peace', 'east', 'west', 'north', 'south', 'poor', 'slain', 'anguish', 'sackcloth', 'plunder', 'produce', 'travail',
  'strength', 'thunder', 'clothing', 'fat', 'meat', 'grain', 'honey', 'milk', 'salt', 'iron', 'bronze', 'copper', 'linen', 'half', 'right', 'left']);

/** Plural of the noun in a short gloss: "burnt offering" -> "burnt offerings", "leader of army" -> "leaders of army". */
export function pluralNoun(phrase: string): string {
  const match = /^(.*?)(\s+(?:of|in|on|to|for|with|from|at|by)\s.*)?$/u.exec(phrase)!;
  const head = match[1]!;
  const cut = head.lastIndexOf(' ') + 1;
  const word = head.slice(cut);
  const end = match[2] ?? '';
  if (NO_PLURAL.has(word) || word.endsWith('ness') || !/[a-z]$/iu.test(word)) return phrase;
  const irregular = IRREGULAR_PLURALS.get(word) ??
    (word.endsWith('man') && word.length > 4 ? `${word.slice(0, -3)}men` : undefined);
  if (irregular) return head.slice(0, cut) + irregular + end;
  // Already plural in the dictionary ("Gentiles", "ashes"), but not "glass" or "ness".
  if (/[^su]s$/u.test(word) && !/(?:is|us)$/u.test(word)) return phrase;
  return head.slice(0, cut) + (word.endsWith('is') && word.length > 4 ? `${word.slice(0, -2)}es` : sForm(word)) + end;
}
