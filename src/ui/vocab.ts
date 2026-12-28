import type { ReadingToken } from '@/domain/schema';
import { ntLexemeForLxxToken } from '@/io/lxxCrosswalk';

/**
 * "Known vocabulary" keys. A reader can mark a whole LEXEME known (they know
 * the word in any inflection) or just this PARSE known (this specific form).
 * Keys are stable strings so they persist across sessions (localStorage).
 *
 * For annotated Swete LXX tokens:
 * - Lexemes with a unique verified NT crosswalk mapping share the GNT key
 *   (`grc|<ntLemma>`), so known words transfer cleanly in both directions.
 * - LXX-only or ambiguous lexemes stay edition-specific (`lxx|<pos>|<lemma>`).
 * - Known inflected forms (`parseKey`) are always edition-specific for LXX.
 */

/** The dictionary headword key. Null when the token has no lemma. */
export function lexemeKey(token: ReadingToken): string | null {
  if (!token.lemma) return null;
  if (token.lxxAnnotation) {
    const ntMatch = ntLexemeForLxxToken(token);
    if (ntMatch) return `grc|${ntMatch.lemma}`;
    return `lxx|${token.pos ?? 'unknown'}|${token.lemma.normalize('NFC')}`;
  }
  return `${token.language}|${token.lemma}`;
}

function parseSignature(token: ReadingToken): string {
  const morph = token.morphology?.extra?.morph;
  if (morph) return morph;
  const m = token.morphology;
  if (m) {
    const parts = [
      token.pos,
      m.case,
      m.gender,
      m.number,
      m.person,
      m.tense,
      m.voice,
      m.mood,
      m.state,
      m.degree,
      m.extra?.stem,
      m.extra?.type,
    ].filter(Boolean);
    if (parts.length) return parts.join(',');
  }
  return token.surface;
}

/** This specific inflected form: edition/language + lemma + parse signature. */
export function parseKey(token: ReadingToken): string {
  if (token.lxxAnnotation) {
    return `lxx|${token.lemma ?? ''}|${token.lxxAnnotation.parsing || token.surface}`;
  }
  return `${token.language}|${token.lemma ?? ''}|${parseSignature(token)}`;
}

/** True when the token's lexeme OR its exact parse has been marked known. */
export function isKnown(
  token: ReadingToken,
  lexemes: Set<string>,
  parses: Set<string>,
): boolean {
  const lk = lexemeKey(token);
  if (lk && lexemes.has(lk)) return true;
  return parses.has(parseKey(token));
}
