import { z } from 'zod';
import { PartOfSpeechSchema } from '@/domain/schema';
import { LXX_REVISION } from './lxxBooks';

export const LXX_MORPH_REVISION = 'c91f6b1e8fb3ba37df701e6ae31f675ace71a2b2';
export const LxxAnnotationSchema = z.tuple([
  z.string(), // lemma
  z.string(), // source parsing, including alternative cases/genders
  PartOfSpeechSchema,
  z.enum(['high', 'medium', 'low', 'reviewed']),
]);
export type LxxAnnotation = z.infer<typeof LxxAnnotationSchema>;

export const LxxMorphologySchema = z.object({
  textRevision: z.literal(LXX_REVISION),
  annotationRevision: z.literal(LXX_MORPH_REVISION),
  work: z.string(),
  entries: z.array(LxxAnnotationSchema),
  // Ref -> [hash of source Swete verse, entry ids by display chunk]. 0 = no match.
  verses: z.record(z.tuple([z.string(), z.array(z.number().int().nonnegative())])),
});
export type LxxMorphology = z.infer<typeof LxxMorphologySchema>;

const LATIN_HOMOGLYPHS: Record<string, string> = {
  A: 'Α', B: 'Β', E: 'Ε', H: 'Η', I: 'Ι', K: 'Κ', M: 'Μ',
  N: 'Ν', O: 'Ο', P: 'Ρ', T: 'Τ', X: 'Χ', Y: 'Υ', Z: 'Ζ',
  o: 'ο', l: 'Ι',
};

export function normalizeLxxHomoglyphs(text: string): string {
  return text.replace(/[ABEHIKMNOPTXYZol]/gu, (ch) => LATIN_HOMOGLYPHS[ch] ?? ch);
}

export function lxxWordParts(chunk: string) {
  // Annotations are restricted to single Greek words. Keep punctuation,
  // superscript/parenthetical verse markers, Roman chapter markers, and any
  // unrecognized chunks verbatim in before/printed/after while normalizing
  // mixed-script OCR homoglyphs and restoration brackets in `word` for lookup.
  // A leading modifier-letter apostrophe (ʼ) is punctuation in the TEI.
  const match = /^((?:\([0-9⁰¹²³⁴⁵⁶⁷⁸⁹]+[a-zªᵇ]?\)|[IVXLCDM]{2,}(?=[\p{Script=Greek}])|[^\p{L}]|ʼ)*)([\p{Script=Greek}\p{M}ABEHIKMNOPTXYZol]+(?:[[\]]+[\p{Script=Greek}\p{M}ABEHIKMNOPTXYZol]+)*(?:[[\]]*['’ʼ᾿])?)([^\p{L}]*)$/u.exec(chunk);
  if (!match) return undefined;
  const [, before, printed, after] = match;
  if (!/\p{Script=Greek}/u.test(printed!)) return undefined;
  return {
    before: before!,
    word: normalizeLxxHomoglyphs(printed!.replace(/[[\]]/gu, '')),
    printed: printed!,
    after: after!,
  };
}

const encoder = new TextEncoder();

/** Stable fingerprint of the source text, before display corrections. */
export function lxxVerseFingerprint(text: string): string {
  let hash = 2166136261;
  for (const byte of encoder.encode(text)) hash = Math.imul(hash ^ byte, 16777619);
  return (hash >>> 0).toString(16);
}
