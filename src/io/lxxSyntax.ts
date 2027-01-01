import { z } from 'zod';
import type { ReadingToken } from '@/domain/schema';
import { LXX_REVISION, LXX_SOURCE } from './lxxBooks';
import { lxxVerseFingerprint } from './lxxMorphology';

export const LXX_SYNTAX_SCHEMA_VERSION = 1;

/**
 * Exact 9 grammatical role codes used across MACULA Greek SBLGNT Lowfat.
 * Stored as 1-based indices in compact per-book JSON (0 = no role).
 */
export const LXX_SYNTAX_ROLES = [
  's',
  'v',
  'o',
  'o2',
  'io',
  'p',
  'vc',
  'adv',
  'aux',
] as const;

export type LxxSyntaxRole = (typeof LXX_SYNTAX_ROLES)[number];

export const LxxSyntaxSchema = z.object({
  version: z.literal(LXX_SYNTAX_SCHEMA_VERSION),
  textRevision: z.literal(LXX_REVISION),
  work: z.string(),
  /** Deduplicated constituent-order rules (e.g. "S-VC-P", "V-S-O-O2"). */
  rules: z.array(z.string()),
  /** clauses[clauseNum - 1] = 1-based index into `rules` (0 = no rule). */
  clauses: z.array(z.number().int().nonnegative()),
  /**
   * verseKey -> [hash of the verse text, flatPairs].
   * flatPairs.length === 2 * chunks.length:
   *   flatPairs[2 * i]     = 1-based book-local clauseNum (0 = outside clause)
   *   flatPairs[2 * i + 1] = 1-based index into LXX_SYNTAX_ROLES (0 = no role)
   */
  verses: z.record(z.tuple([z.string(), z.array(z.number().int().nonnegative())])),
  /** verseKey -> 0-based chunk indexes at which a sentence begins. */
  sentences: z.record(z.array(z.number().int().nonnegative())).optional(),
});

export type LxxSyntax = z.infer<typeof LxxSyntaxSchema>;

export function lxxTokenSyntax(
  syntax: LxxSyntax | undefined,
  bookNum: number,
  verseKey: string,
  rawText: string,
  chunkCount: number,
  wordIdx0: number,
): ReadingToken['syntax'] | undefined {
  if (!syntax) return undefined;
  const entry = syntax.verses[verseKey];
  if (!entry) return undefined;
  const [fingerprint, flatPairs] = entry;
  if (fingerprint !== lxxVerseFingerprint(rawText)) return undefined;
  if (flatPairs.length !== 2 * chunkCount) return undefined;
  const clauseNum = flatPairs[2 * wordIdx0] ?? 0;
  const roleIdx = flatPairs[2 * wordIdx0 + 1] ?? 0;
  if (!clauseNum && !roleIdx) return undefined;
  const role = roleIdx > 0 ? LXX_SYNTAX_ROLES[roleIdx - 1] : undefined;
  const ruleIdx = clauseNum > 0 ? (syntax.clauses[clauseNum - 1] ?? 0) : 0;
  const clauseRule = ruleIdx > 0 ? syntax.rules[ruleIdx - 1] : undefined;
  return {
    ...(role ? { role } : {}),
    ...(clauseNum > 0 ? { clauseId: `${LXX_SOURCE}:${bookNum}:c${clauseNum}` } : {}),
    ...(clauseRule ? { clauseRule } : {}),
  };
}
