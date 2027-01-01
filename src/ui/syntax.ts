/**
 * Presentation helpers for the light syntax data on a token (see the adapter
 * in src/io/lowfat.ts). MACULA role codes are raw and open; map them to a CSS
 * class and a human label, degrading gracefully on anything unknown.
 */

import type { ReadingToken } from '@/domain/schema';

const ROLE_CLASS: Record<string, string> = {
  s: 'syn-s', // subject
  v: 'syn-v', // verb
  o: 'syn-o', // object
  o2: 'syn-o', // second object
  io: 'syn-io', // indirect object
  p: 'syn-p', // predicate / complement
  vc: 'syn-p', // verbal-copula complement
  adv: 'syn-adv', // adverbial
  pp: 'syn-adv', // prepositional phrase (adverbial)
  aux: 'syn-aux', // auxiliary
};

const ROLE_LABEL: Record<string, string> = {
  s: 'Subject',
  v: 'Verb',
  o: 'Object',
  o2: 'Object',
  io: 'Indirect object',
  p: 'Predicate',
  vc: 'Copula complement',
  adv: 'Adverbial',
  pp: 'Prepositional',
  aux: 'Auxiliary',
};

const OUTSIDE = 'Outside the clause';

const RULE_PART: Record<string, string> = {
  S: 'Subject',
  V: 'Verb',
  O: 'Object',
  O2: 'Second obj',
  IO: 'Indirect obj',
  P: 'Predicate',
  VC: 'Copula',
  ADV: 'Adverbial',
  AUX: 'Auxiliary',
};

/** CSS class for the form of a Greek verb: finite (with a person of its own), participle or infinitive. */
export function verbFormClass({ morphology, lxxAnnotation, language, pos }: ReadingToken): string | undefined {
  if (language !== 'grc') return undefined;
  // Of several possible parsings the first is the one shown in the glosses.
  const form = morphology ? morphology.mood ?? '' : lxxAnnotation?.parsing.split(' or ')[0] ?? '';
  if (/\b(?:ind|indicative|subj|subjunctive|opt|optative|imperat|imperative)\b/u.test(form)) return 'finite-verb';
  if (pos === 'participle' || /\b(?:ptc|participle)\b/u.test(form)) return 'participle-verb';
  return /\b(?:inf|infinitive)\b/u.test(form) ? 'infinitive-verb' : undefined;
}

/** CSS class for a role's highlight colour, or undefined when absent. */
export function roleClass(role: string | undefined): string | undefined {
  if (!role) return undefined;
  return ROLE_CLASS[role] ?? 'syn-other';
}

/**
 * Human label for a role code (falls back to the raw code). `aux` is a helping
 * verb in the LXX tags, but in MACULA a word or phrase standing outside the
 * clause: ἰδού, a vocative, a topic named first.
 */
export function roleLabel(role: string | undefined, isLxx = false): string {
  if (!role) return '';
  if (role === 'aux' && !isLxx) return OUTSIDE;
  return ROLE_LABEL[role] ?? role;
}

/**
 * Expand a clause's constituent-order rule for display. Order rules look like
 * "S-VC-P" / "S-VC-ADV-P"; the other rules (e.g. "CLaCL", "DetCL") are names internal to the
 * source tree and are not shown.
 */
export function humanizeClauseRule(rule: string | undefined, isLxx = false): string {
  if (!rule) return '';
  if (/^[A-Z0-9]+(-[A-Z0-9]+)+$/.test(rule)) {
    return rule
      .split('-')
      .map((p) => (p === 'AUX' && !isLxx ? OUTSIDE : (RULE_PART[p] ?? p)))
      .join(' · ');
  }
  return RULE_PART[rule] ?? '';
}

/** Index of a word's own part in its clause order; -1 when its role is not there just once. */
export function ownClausePart(rule: string | undefined, role: string | undefined): number {
  const parts = rule?.split('-') ?? [];
  const own = role?.toUpperCase();
  const at = own ? parts.indexOf(own) : -1;
  return at === parts.lastIndexOf(own ?? '') ? at : -1;
}

const PARTICIPLE_USE: Record<string, { label: string; cls: string; help: string }> = {
  noun: { label: 'Used as a noun', cls: 'syn-other', help: 'Stands for a person or thing: “the one who…”, “what is…”.' },
  attributive: { label: 'Describes a noun', cls: 'syn-other', help: 'Works like an adjective or a “who/which” clause on a nearby noun.' },
  adverbial: { label: 'Adverbial', cls: 'syn-adv', help: 'Sets the scene for a main verb: when, while, because, by, or simply “and”. Context decides which.' },
  'genitive-absolute': { label: 'Genitive absolute', cls: 'syn-adv', help: 'A genitive participle with its own genitive subject, setting the scene for the main clause: “while he was speaking…”.' },
  periphrastic: { label: 'Verb, with εἰμί', cls: 'syn-v', help: 'Joins a form of εἰμί to make one verb: “was teaching”.' },
  object: { label: 'Completes a verb', cls: 'syn-o', help: 'Says what someone is seen, heard or found doing, or what someone stops or goes on doing.' },
  predicate: { label: 'Predicate', cls: 'syn-p', help: 'Says what the subject is or is like.' },
};

const NOUN_ROLE: Record<string, string> = { pp: 'after a preposition', p: 'predicate', adv: 'adverbial' };

/** Chip for what a participle's whole clause does; undefined when not known. */
export function participleUse(
  p: { use: string; role?: string } | undefined,
): { label: string; cls: string; help: string } | undefined {
  const use = p && PARTICIPLE_USE[p.use];
  if (!use || !p.role) return use || undefined;
  return {
    ...use,
    label: `${use.label}: ${NOUN_ROLE[p.role] ?? roleLabel(p.role).toLowerCase()}`,
    cls: roleClass(p.role) ?? use.cls,
  };
}
