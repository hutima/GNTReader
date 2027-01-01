import { loadGreekHeadwords, type GreekHeadword } from '@/io/greekHeadwords';
import { hebrewSourceId, loadHebrewLexicon } from '@/io/hebrewLexicon';
import type { FamilyWord } from '@/search/families';
import type { SearchQuery } from '@/search/morphology';
import { greekQuery } from './greekUses';

export async function greekRows(words: readonly FamilyWord[]): Promise<GreekHeadword[]> {
  const rows = new Map((await loadGreekHeadwords()).map((row) => [row.id, row]));
  return words.flatMap(({ key }) => rows.get(key) ?? []);
}

/** Finds every use of these words together; named after the first, `λόγος + 4`. */
export async function queryFor(words: readonly FamilyWord[]): Promise<SearchQuery> {
  const text = `${words[0]!.lemma}${words.length > 1 ? ` + ${words.length - 1}` : ''}`;
  if (words[0]!.language === 'grc') return greekQuery(text, await greekRows(words));
  const lexicon = await loadHebrewLexicon();
  return {
    text, field: 'lemma',
    lexemes: words.map(({ key }) => hebrewSourceId(key)),
    lexemeBooks: [...new Set(words.flatMap(({ key }) => Object.keys(lexicon[key] ?? {}).map((num) => `hbo:${num}`)))],
  };
}
