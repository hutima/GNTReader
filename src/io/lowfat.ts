import type {
  Morphology,
  PartOfSpeech,
  ReadingChapter,
  ReadingToken,
  Testament,
} from '@/domain/schema';
import type { BookInfo } from './books';
import { restyleGreekGlosses } from './divinePronouns';
import { placeGlosses } from './hebrewGlosses';
import { placeWords, type SentencePlace } from './sentences';

/**
 * MACULA Lowfat XML → reading model. Reads the `<w>` leaves plus a LIGHT slice
 * of the `<wg>` tree: each word's grammatical role and its innermost clause
 * (ADR-0001 amendment, 2026-07-06 — enough for role labels + clause
 * highlighting, still no syntax graph/diagram).
 *
 * Shared mechanics: every `<w>` carries a canonical per-word reference
 * (`ref="JHN 1:1!4"` / `ref="GEN 1:1!2"`) and a fixed-width sortable
 * `xml:id`; surface order is restored by sorting on that id (Lowfat trees
 * can be discontinuous, so document order is not trustworthy). Per-language
 * differences (attribute spellings) live in the two dialect objects below.
 */

export function parseXml(xml: string): Document {
  if (typeof DOMParser === 'undefined') {
    throw new Error('Lowfat conversion requires a DOMParser (browser or happy-dom).');
  }
  return new DOMParser().parseFromString(xml, 'application/xml');
}

/** `xml:id` — read via both paths (happy-dom vs browser namespace handling, FL-003). */
function xmlIdOf(el: Element): string | null {
  return (
    el.getAttribute('xml:id') ||
    el.getAttributeNS('http://www.w3.org/XML/1998/namespace', 'id') ||
    null
  );
}

export function lowfatWordEntries(dom: Document): [string, Element][] {
  // All <w> leaves, deduped by xml:id (discontinuous groups can repeat a
  // word), then sorted by the fixed-width id to restore surface order.
  const seen = new Map<string, Element>();
  for (const w of Array.from(dom.getElementsByTagName('*')).filter(
    (el) => el.tagName.toLowerCase() === 'w',
  )) {
    const id = xmlIdOf(w);
    if (id && !seen.has(id)) seen.set(id, w);
  }
  return Array.from(seen.entries()).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

const REF_RE = /^(\S+)\s+(\d+):(\d+)!(\d+)$/;

interface ParsedRef {
  chapter: number;
  verse: number;
  wordIndex: number;
}

export function parseLowfatRef(ref: string | null): ParsedRef | null {
  const m = ref?.match(REF_RE);
  if (!m) return null;
  return { chapter: Number(m[2]), verse: Number(m[3]), wordIndex: Number(m[4]) };
}

// --- Greek (SBLGNT Lowfat) ----------------------------------------------------

const GRC_POS: Record<string, PartOfSpeech> = {
  noun: 'noun',
  verb: 'verb',
  adj: 'adjective',
  adv: 'adverb',
  conj: 'conjunction',
  det: 'article',
  num: 'numeral',
  prep: 'preposition',
  pron: 'pronoun',
  ptcl: 'particle',
  intj: 'interjection',
};

export function grcPosOf(w: Element): PartOfSpeech {
  const cls = w.getAttribute('class') ?? '';
  const mood = w.getAttribute('mood');
  if (cls === 'verb' && mood === 'participle') return 'participle';
  if (cls === 'verb' && mood === 'infinitive') return 'infinitive';
  if (cls === 'noun' && w.getAttribute('type') === 'proper') return 'propernoun';
  return GRC_POS[cls] ?? 'unknown';
}

const GRC_MORPH_KEYS = ['case', 'gender', 'number', 'person', 'tense', 'voice', 'mood', 'degree'] as const;

function grcMorphOf(w: Element): Morphology | undefined {
  const m: Record<string, unknown> = {};
  let any = false;
  for (const k of GRC_MORPH_KEYS) {
    const v = w.getAttribute(k);
    if (v) {
      m[k] = v;
      any = true;
    }
  }
  const extra: Record<string, string> = {};
  const morph = w.getAttribute('morph');
  if (morph) extra.morph = morph;
  if (Object.keys(extra).length) {
    m.extra = extra;
    any = true;
  }
  return any ? (m as Morphology) : undefined;
}

// --- Hebrew (macula-hebrew WLC Lowfat) -----------------------------------------

const HBO_POS: Record<string, PartOfSpeech> = {
  noun: 'noun',
  verb: 'verb',
  adj: 'adjective',
  adv: 'adverb',
  cj: 'conjunction',
  conj: 'conjunction',
  art: 'article',
  num: 'numeral',
  prep: 'preposition',
  pron: 'pronoun',
  ptcl: 'particle',
  om: 'particle', // direct-object marker אֵת
  rel: 'particle', // relative אֲשֶׁר
  ij: 'interjection',
  intj: 'interjection',
  suffix: 'pronoun', // pronominal suffix
};

export function hboPosOf(w: Pick<Element, 'getAttribute'>): PartOfSpeech {
  const cls = w.getAttribute('class') ?? '';
  const type = w.getAttribute('type') ?? '';
  if (cls === 'verb' && /participle/i.test(type)) return 'participle';
  if (cls === 'verb' && /infinitive/i.test(type)) return 'infinitive';
  if (cls === 'noun' && type === 'proper') return 'propernoun';
  return HBO_POS[cls] ?? 'unknown';
}

/** Hebrew has no grammatical case; state is first-class in our schema. */
const HBO_MORPH_KEYS = ['gender', 'number', 'person', 'state'] as const;

function hboMorphOf(w: Element): Morphology | undefined {
  const m: Record<string, unknown> = {};
  let any = false;
  for (const k of HBO_MORPH_KEYS) {
    const v = w.getAttribute(k);
    if (v) {
      m[k] = v;
      any = true;
    }
  }
  const extra: Record<string, string> = {};
  for (const [attr, key] of [
    ['stem', 'stem'], // binyan (qal, piel, hiphil…)
    ['type', 'type'], // conjugation (qatal, wayyiqtol…) or noun type
    ['morph', 'morph'],
    ['lang', 'lang'], // "H" Hebrew · "A" Aramaic
  ] as const) {
    const v = w.getAttribute(attr);
    if (v) extra[key] = v;
  }
  if (Object.keys(extra).length) {
    m.extra = extra;
    any = true;
  }
  return any ? (m as Morphology) : undefined;
}

// --- Syntax (light <wg> read) --------------------------------------------------

interface TokenSyntax {
  role?: string;
  clauseId?: string;
  clauseRule?: string;
  participle?: { use: string; role?: string };
}

/** Ids given to clauses so far, and how many clauses wanted each one. */
interface ClauseIds {
  byClause: Map<Element, string>;
  uses: Map<string, number>;
}

function isWg(el: Element): boolean {
  return el.tagName.toLowerCase() === 'wg';
}

function hasClass(el: Element, name: string): boolean {
  return (el.getAttribute('class') ?? '').split(/\s+/).includes(name);
}

/** A usable role code, or undefined for absent / MACULA "err__…" diagnostics. */
function cleanRole(raw: string | null): string | undefined {
  const t = raw?.trim();
  if (!t || t.startsWith('err')) return undefined;
  return t;
}

function firstWordXmlId(el: Element): string | undefined {
  for (const c of Array.from(el.getElementsByTagName('*'))) {
    if (c.tagName.toLowerCase() === 'w') {
      const id = xmlIdOf(c);
      if (id) return id;
    }
  }
  return undefined;
}

/**
 * Walk a word's ancestors for its role (its own `role`, else the nearest
 * role-bearing `<wg>`) and its innermost clause (`<wg class="cl">`). `clauseIds`
 * caches a stable id per clause element so clause-mates share it.
 */
function syntaxOf(
  w: Element,
  clauseIds: ClauseIds,
  participle?: TokenSyntax['participle'],
): TokenSyntax | undefined {
  let role = cleanRole(w.getAttribute('role'));
  let clauseEl: Element | null = null;
  for (let el = w.parentElement; el; el = el.parentElement) {
    if (!isWg(el)) continue;
    if (!role) role = cleanRole(el.getAttribute('role'));
    if (hasClass(el, 'cl')) {
      clauseEl = el;
      break; // innermost clause; the role lives on a phrase within it
    }
  }

  let clauseId: string | undefined;
  let clauseRule: string | undefined;
  if (clauseEl) {
    clauseId = clauseIds.byClause.get(clauseEl);
    if (!clauseId) {
      // Most clauses have no id and borrow their first word's. A clause that opens
      // with another clause borrows the same one, so it gets a number as well.
      const base = xmlIdOf(clauseEl) ?? firstWordXmlId(clauseEl);
      if (base) {
        const n = (clauseIds.uses.get(base) ?? 0) + 1;
        clauseIds.uses.set(base, n);
        clauseId = n > 1 ? `${base}~${n}` : base;
        clauseIds.byClause.set(clauseEl, clauseId);
      }
    }
    clauseRule = clauseEl.getAttribute('rule') ?? undefined;
  }

  if (!role && !clauseId && !clauseRule) return undefined;
  // A one-word participle clause carries "v" for itself but stands in the larger
  // clause, where its place is usually adverbial (Matthew 2:3).
  const parent = w.parentElement;
  if (participle && parent && w.getAttribute('rule') === 'v2cl') {
    role = roleByPlace(w, parent) ?? (participle.use === 'adverbial' ? 'adv' : role);
  }
  return {
    ...(role ? { role } : {}),
    ...(clauseId ? { clauseId } : {}),
    ...(clauseRule ? { clauseRule } : {}),
    ...(participle ? { participle } : {}),
  };
}

const childrenOf = (el: Element) =>
  Array.from(el.children).filter((c) => isWg(c) || c.tagName.toLowerCase() === 'w');

/** A child's role from its place in an order rule: 2nd of "ADV-S-V" is "s". */
function roleByPlace(child: Element, parent: Element): string | undefined {
  const parts = (parent.getAttribute('rule') ?? '').split('-');
  const children = childrenOf(parent);
  if (parts.length < 2 || parts.length !== children.length) return undefined;
  const part = parts[children.indexOf(child)];
  return part && /^(S|V|VC|O|O2|IO|P|ADV)$/.test(part) ? part.toLowerCase() : undefined;
}

const wordsIn = (el: Element): Element[] =>
  el.tagName.toLowerCase() === 'w' ? [el] : childrenOf(el).flatMap(wordsIn);
const isFinite = (w: Element) =>
  /^(indicative|subjunctive|optative|imperative)$/.test(w.getAttribute('mood') ?? '');

/**
 * What a Greek participle does, read from the groups above its own clause:
 * `noun` ("the one who…", with the role it has), `attributive`, `adverbial`,
 * `genitive-absolute`, `periphrastic` (with εἰμί), `object` (completing a verb) or
 * `predicate`. Undefined where the tree does not say; finer shades (time, cause,
 * attendant circumstance) are judgements it does not make.
 */
function participleUse(w: Element): TokenSyntax['participle'] {
  let clause: Element | undefined;
  let articular = false;
  const absolute = () =>
    !articular && w.getAttribute('case') === 'genitive' && !!clause
    && childrenOf(clause).some((c) => c !== w && (cleanRole(c.getAttribute('role')) ?? roleByPlace(c, clause!)) === 's'
      && wordsIn(c).some((x) => x.getAttribute('case') === 'genitive'));
  const inRole = (role: string): TokenSyntax['participle'] => {
    if (articular) return /^(s|o|o2|io|p|adv)$/.test(role) ? { use: 'noun', role } : { use: 'noun' };
    if (role === 'adv') return { use: absolute() ? 'genitive-absolute' : 'adverbial' };
    if (role === 'o' || role === 'o2') return { use: 'object' };
    if (role === 'p') return { use: 'predicate' };
    return role === 's' || role === 'io' ? { use: 'noun', role } : undefined;
  };

  for (let child = w, el = w.parentElement; el && isWg(el); child = el, el = el.parentElement) {
    const rule = el.getAttribute('rule') ?? '';
    const place = roleByPlace(child, el);
    if (!clause) {
      if (/BeVerb|VerbBe/.test(rule)) return { use: 'periphrastic' };
      // A participle that is a clause by itself stands straight in the larger one.
      if (child === w && w.getAttribute('rule') === 'v2cl' && place && place !== 'v') return inRole(place);
      if (hasClass(el, 'cl')) clause = el;
    } else if (!cleanRole(child.getAttribute('role'))) {
      if (place) return place === 'v' ? undefined : inRole(place);
    }
    if (rule === 'DetCL') articular = true;
    const head = child.getAttribute('head') === 'true';
    if (!head && /^(NpAdjp|AdjpNp|Np-Appos)$/.test(rule)) return { use: 'attributive' };
    if (!head && rule === 'NPofNP') return { use: 'noun' };
    if (hasClass(el, 'pp')) return { use: 'noun', role: 'pp' };
    const role = cleanRole(el.getAttribute('role'));
    if (role && role !== 'v' && role !== 'vc') return inRole(role);
    // Joined to a clause with a finite verb, it does not share that clause's role.
    const ownClause = child === w && w.getAttribute('rule') === 'v2cl' && !rule.includes('-');
    if (clause && (el !== clause || ownClause) && childrenOf(el).some((c) => c !== child && wordsIn(c).some(isFinite))) {
      if (articular) return { use: 'noun' }; // named first, then taken up: John 14:21
      if (absolute()) return { use: 'genitive-absolute' };
      return w.getAttribute('case') === 'nominative' ? { use: 'adverbial' } : undefined;
    }
  }
  return articular ? { use: 'noun' } : undefined;
}

/** "1:1–4", "1:5" or "1:51–2:2". */
function verseRange(a: ParsedRef, b: ParsedRef): string {
  const start = `${a.chapter}:${a.verse}`;
  if (a.chapter !== b.chapter) return `${start}–${b.chapter}:${b.verse}`;
  return a.verse === b.verse ? start : `${start}–${b.verse}`;
}

const isClause = (el: Element) => isWg(el) && hasClass(el, 'cl');
/** One-word clauses are words in the Greek source. */
const isAnyClause = (el: Element) => isClause(el) || el.getAttribute('rule') === 'v2cl';

const classOf = (el: Element) => el.getAttribute('class') ?? '';
const FUNCTION_WORD = /^(det|art|conj|cj|ptcl|adv|prep|rel|om)$/;

/**
 * The clause a word is bracketed with: itself when it is a one-word clause, else its
 * innermost clause. Undefined for a word that only joins or introduces clauses: καί, ἵνα,
 * the article of ὁ πιστεύων, אֲשֶׁר, the preposition of לַעֲשׂוֹת.
 */
function bracketClause(w: Element): Element | undefined {
  if (w.getAttribute('rule') === 'v2cl') return w;
  let role = cleanRole(w.getAttribute('role'));
  const functional = !role && FUNCTION_WORD.test(classOf(w));
  if (functional && w.parentElement && childrenOf(w.parentElement).some(isAnyClause)) return undefined;
  for (let el = w.parentElement; el; el = el.parentElement) {
    if (isClause(el)) {
      const joins = functional && !role && Array.from(el.getElementsByTagName('*')).some(isAnyClause);
      return joins ? undefined : el;
    }
    role ??= cleanRole(el.getAttribute('role'));
  }
  return undefined;
}

/** The main word of a phrase. */
function headWord(el: Element): Element | undefined {
  if (!isWg(el)) return el;
  const children = childrenOf(el);
  const head = children.find((c) => c.getAttribute('head') === 'true')
    ?? children.find((c) => /^(np|noun|pron)$/.test(classOf(c)))
    ?? children.find((c) => !/^(det|art|adv|advp|conj|cj|ptcl|prep|pp|om)$/.test(classOf(c))) ?? children[0];
  return head && headWord(head);
}

/**
 * The word id that a link of the source points to. Hebrew links leave out the "o" of the
 * id, and some point to another chapter, which is another file.
 */
function linkOf(w: Element | undefined, names: string[], byId: Map<string, Element>): string | undefined {
  for (const name of names) {
    const id = w?.getAttribute(name)?.trim().split(/[\s;]+/)[0];
    if (id) return !byId.has(id) && /^\d/.test(id) ? `o${id}` : id;
  }
  return undefined;
}

/** The word a pronoun refers to, where the source says; else the word itself. */
function referentOf(id: string, byId: Map<string, Element>): string {
  let at = id;
  for (const seen = new Set<string>(); !seen.has(at);) {
    seen.add(at);
    at = linkOf(byId.get(at), ['referent', 'participantref'], byId) ?? at;
  }
  return at;
}

/** The subject that stands in a clause. */
function statedSubject(clause: Element | undefined): Element | undefined {
  const child = clause && isWg(clause) ? childrenOf(clause)
    .find((c) => (cleanRole(c.getAttribute('role')) ?? roleByPlace(c, clause)) === 's') : undefined;
  return child && headWord(child);
}

/** A Greek noun in its dictionary form, as the word may stand in another case: ἅγιος for τοῖς ἁγίοις. */
function subjectText(w: Element): string {
  const lemma = w.getAttribute('lang') ? null : /^(noun|adj)$/.test(classOf(w)) ? w.getAttribute('lemma') : null;
  return lemma || (w.textContent ?? '').trim();
}

/** "of Jesus", "[was the] jar", "the disciples" → the noun alone, as its case is not the pronoun's. */
const bareGloss = (gloss: string) =>
  gloss.replace(/^(?:\[[^\]]*\]\s*|(?:of|to|for|in|with|by|from|on|at|the|an?)\s+)+/i, '') || gloss;

/**
 * The words a Greek pronoun (or ἐμός and the like) stands for. A link to another pronoun is
 * followed to the word behind it. Nothing where a link leads to an article, a particle or a
 * finite verb (a whole clause): half an answer would mislead.
 */
function antecedents(w: Element, byId: Map<string, Element>): ReadingToken['refersTo'] {
  if (classOf(w) !== 'pron' && w.getAttribute('type') !== 'possessive') return undefined;
  const linked = (el: Element) => (el.getAttribute('referent') ?? '').trim().split(/\s+/).filter(Boolean);
  const found = new Map<string, NonNullable<ReadingToken['refersTo']>[number]>();
  const seen = new Set([xmlIdOf(w)]);
  for (let ids = linked(w); ids.length;) {
    const next: string[] = [];
    for (const id of ids) {
      const el = byId.get(id);
      if (seen.has(id)) continue;
      if (!el) return undefined;
      seen.add(id);
      const further = classOf(el) === 'pron' ? linked(el) : [];
      if (further.length) next.push(...further);
      const ref = parseLowfatRef(el.getAttribute('ref'));
      if (further.length) continue;
      if (!ref || !/^(noun|adj|verb|pron|num)$/.test(classOf(el)) || isFinite(el)) return undefined;
      const text = subjectText(el);
      if (!found.has(text)) {
        const gloss = classOf(el) === 'verb' ? el.getAttribute('gloss') : bareGloss(el.getAttribute('gloss') ?? '');
        found.set(text, { word: id, text, ...(gloss ? { gloss } : {}), ref: `${ref.chapter}:${ref.verse}` });
      }
    }
    ids = next;
  }
  return found.size ? [...found.values()] : undefined;
}

/** Word xml:id → its place in its `<sentence>`: range, clause and the clause's subject. */
function sentencesByWord(words: [string, Element][]): Map<string, SentencePlace> {
  const byId = new Map(words);
  const groups = new Map<Element, { id: string; w: Element; ref: ParsedRef }[]>();
  for (const [id, w] of words) {
    const ref = parseLowfatRef(w.getAttribute('ref'));
    let el = w.parentElement;
    while (el && el.tagName.toLowerCase() !== 'sentence') el = el.parentElement;
    if (!ref || !el) continue;
    const group = groups.get(el);
    if (group) group.push({ id, w, ref });
    else groups.set(el, [{ id, w, ref }]);
  }

  const places = new Map<string, SentencePlace>();
  for (const group of groups.values()) {
    const clauses = group.map(({ w }) => bracketClause(w));
    const inSentence = new Set(group.map(({ id }) => id));
    const stated = [...new Set(clauses)].map(statedSubject)
      .flatMap((w) => (w ? [xmlIdOf(w)!] : [])).filter((id) => inSentence.has(id));
    // The subject is the word the verb points to (`subjref`), else the one in the clause.
    // One named in an earlier sentence is shown by the word that stands for it here:
    // ὑμεῖς for the saints of Ephesians 1:1 in 1:13.
    const subjectOf = (own: number[], clause: Element | undefined): SentencePlace['subject'] => {
      let link: string | undefined;
      for (const i of own) {
        const { w } = group[i]!;
        if (classOf(w) === 'verb') link ??= linkOf(w, ['subjref'], byId);
      }
      const inClause = statedSubject(clause);
      link ??= inClause && (xmlIdOf(inClause) ?? undefined);
      if (!link) return undefined;
      const id = referentOf(link, byId);
      const word = inSentence.has(id) ? id : stated.find((s) => referentOf(s, byId) === id) ?? id;
      const el = byId.get(word);
      const ref = el && parseLowfatRef(el.getAttribute('ref'));
      if (!el || !ref) return { id };
      const noun = classOf(el) === 'noun' ? el.getAttribute('lemma') : null;
      return { id, word, text: subjectText(el), ref: `${ref.chapter}:${ref.verse}`, ...(noun ? { noun } : {}) };
    };
    const last = group[group.length - 1]!;
    placeWords(
      { id: group[0]!.id, range: verseRange(group[0]!.ref, last.ref) },
      clauses,
      subjectOf,
      (i) => Boolean(group[i]!.w.parentElement?.contains(group[i + 1]!.w)),
    ).forEach((place, i) => places.set(group[i]!.id, place));
  }
  return places;
}

// --- Conversion ----------------------------------------------------------------

interface LowfatReadOptions {
  sourceId: string;
  book: BookInfo;
}

interface WordReader {
  testament: Testament;
  language: 'grc' | 'hbo';
  posOf(w: Element): PartOfSpeech;
  morphOf(w: Element): Morphology | undefined;
  strongOf(w: Element): string | undefined;
  translitOf(w: Element): string | undefined;
  /** Glosses that the source puts at the wrong part of a word, by word id. */
  glossesOf?(words: readonly (readonly [string, Element])[]): ReadonlyMap<string, string>;
}

const greekReader: WordReader = {
  testament: 'gnt',
  language: 'grc',
  posOf: grcPosOf,
  morphOf: grcMorphOf,
  strongOf: (w) => w.getAttribute('strong') ?? undefined,
  // SBLGNT Lowfat carries no transliteration; the UI falls back to the
  // token's Strong's entry (ADR-0001) — never generated here.
  translitOf: () => undefined,
};

const hebrewReader: WordReader = {
  testament: 'ot',
  language: 'hbo',
  posOf: hboPosOf,
  morphOf: hboMorphOf,
  strongOf: (w) => w.getAttribute('strongnumberx') ?? undefined,
  translitOf: (w) => w.getAttribute('transliteration') ?? undefined,
  glossesOf(words) {
    const placed = new Map<string, string>();
    for (let from = 0, to = 0; from < words.length; from = to) {
      // The parts of one written word have one ref.
      const ref = words[from]![1].getAttribute('ref');
      while (to < words.length && words[to]![1].getAttribute('ref') === ref) to++;
      const parts = words.slice(from, to);
      placeGlosses(parts.map(([, w]) => ({
        kind: classOf(w),
        type: w.getAttribute('type') ?? undefined,
        strong: w.getAttribute('strongnumberx') ?? undefined,
        gloss: w.getAttribute('gloss') ?? '',
        english: w.getAttribute('english') ?? undefined,
      }))).forEach((gloss, i) => placed.set(parts[i]![0], gloss));
    }
    return placed;
  },
};

function readChapters(xml: string, reader: WordReader, opts: LowfatReadOptions): ReadingChapter[] {
  const dom = parseXml(xml);
  const parseError = dom.querySelector('parsererror');
  if (parseError) {
    throw new Error(`Malformed ${opts.book.name} XML: ${parseError.textContent?.slice(0, 200)}`);
  }

  const words = lowfatWordEntries(dom);

  const chapters = new Map<number, Map<number, ReadingToken[]>>();
  const subCounter = new Map<string, number>();
  const clauseIds: ClauseIds = { byClause: new Map(), uses: new Map() };
  const sentences = sentencesByWord(words);
  const byId = new Map(words);
  const glosses = reader.glossesOf?.(words);

  for (const [id, w] of words) {
    const ref = w.getAttribute('ref');
    const parsed = parseLowfatRef(ref);
    if (!parsed) continue; // an unplaceable word cannot be read in verse flow
    const surface = (w.textContent ?? '').trim();
    if (!surface) continue;

    const subKey = `${parsed.chapter}:${parsed.verse}!${parsed.wordIndex}`;
    const subIndex = subCounter.get(subKey) ?? 0;
    subCounter.set(subKey, subIndex + 1);

    const syntax = syntaxOf(
      w, clauseIds,
      reader.language === 'grc' && w.getAttribute('mood') === 'participle' ? participleUse(w) : undefined,
    );
    const sentence = sentences.get(id);
    const refersTo = reader.language === 'grc' ? antecedents(w, byId) : undefined;

    const token: ReadingToken = {
      id,
      sourceId: opts.sourceId,
      testament: reader.testament,
      language: reader.language,
      book: opts.book.name,
      bookNum: opts.book.num,
      chapter: parsed.chapter,
      verse: parsed.verse,
      wordIndex: parsed.wordIndex,
      subIndex,
      surface,
      after: w.getAttribute('after') ?? undefined,
      lemma: w.getAttribute('lemma') ?? undefined,
      transliteration: reader.translitOf(w),
      gloss: glosses?.get(id) ?? w.getAttribute('gloss') ?? w.getAttribute('english') ?? undefined,
      strong: reader.strongOf(w),
      pos: reader.posOf(w),
      morphology: reader.morphOf(w),
      syntax: sentence ? { ...syntax, sentence } : syntax,
      ...(refersTo ? { refersTo } : {}),
      sourceRef: ref ?? undefined,
      provenance: 'given',
    };

    let verses = chapters.get(parsed.chapter);
    if (!verses) {
      verses = new Map();
      chapters.set(parsed.chapter, verses);
    }
    const tokens = verses.get(parsed.verse);
    if (tokens) tokens.push(token);
    else verses.set(parsed.verse, [token]);
  }

  return Array.from(chapters.entries())
    .sort(([a], [b]) => a - b)
    .map(([chapterNum, verses]) => ({
      sourceId: opts.sourceId,
      testament: reader.testament,
      language: reader.language,
      book: opts.book.name,
      bookNum: opts.book.num,
      chapter: chapterNum,
      verses: Array.from(verses.entries())
        .sort(([a], [b]) => a - b)
        .map(([verseNum, tokens]) => ({
          id: `${opts.sourceId}:${opts.book.name} ${chapterNum}:${verseNum}`,
          ref: `${opts.book.name} ${chapterNum}:${verseNum}`,
          testament: reader.testament,
          language: reader.language,
          book: opts.book.name,
          bookNum: opts.book.num,
          chapter: chapterNum,
          verse: verseNum,
          tokens,
        })),
    }));
}

/** SBLGNT Lowfat book XML → chapters (whole book; slice as needed). */
export function greekXmlToChapters(xml: string, opts: LowfatReadOptions): ReadingChapter[] {
  return restyleGreekGlosses(readChapters(xml, greekReader, opts));
}

/** macula-hebrew WLC Lowfat chapter XML → chapters (normally length 1). */
export function hebrewXmlToChapters(xml: string, opts: LowfatReadOptions): ReadingChapter[] {
  return readChapters(xml, hebrewReader, opts);
}
