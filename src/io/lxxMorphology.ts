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
  // Ref -> [hash of displayed Swete verse, entry ids by display word]. 0 = no match.
  verses: z.record(z.tuple([z.string(), z.array(z.number().int().nonnegative())])),
});
export type LxxMorphology = z.infer<typeof LxxMorphologySchema>;

export function lxxWordParts(chunk: string) {
  // Annotations are restricted to single Greek words. Keep punctuation,
  // superscript verse markers and any unrecognized chunks exactly as printed.
  // A leading modifier-letter apostrophe (ʼ) is punctuation in the TEI.
  const match = /^((?:[^\p{L}]|ʼ)*)([\p{Script=Greek}\p{M}]+(?:['’ʼ᾿])?)([^\p{L}]*)$/u.exec(chunk);
  return match ? { before: match[1]!, word: match[2]!, after: match[3]! } : undefined;
}

const encoder = new TextEncoder();

/** Stable fingerprint of the actual displayed text used to generate the alignment. */
export function lxxVerseFingerprint(text: string): string {
  let hash = 2166136261;
  for (const byte of encoder.encode(text)) hash = Math.imul(hash ^ byte, 16777619);
  return (hash >>> 0).toString(16);
}
