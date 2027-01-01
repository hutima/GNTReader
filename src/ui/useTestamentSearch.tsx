import { useState, type ReactNode } from 'react';
import { missingBooks, type Corpus, type MissingBooks } from '@/io/download';
import type { SearchQuery } from '@/search/morphology';
import { useAppStore } from '@/state/store';
import { CORPORA } from './bookUses';
import { DownloadPrompt } from './DownloadPrompt';

/** Searches a testament for dictionary words, and the prompt that comes first where the search would be slow. */
export function useTestamentSearch(corpus: Corpus): [search: (query: SearchQuery) => Promise<void>, prompt: ReactNode] {
  const openSearch = useAppStore(s => s.openSearch);
  const [waiting, setWaiting] = useState<{ query: SearchQuery; missing: MissingBooks } | null>(null);
  const { title, whole } = CORPORA[corpus];

  /** The search reads only the books with the words, so it is slow only if one of those is missing. */
  async function search(query: SearchQuery) {
    const missing = await missingBooks(corpus);
    if (missing.books.some(num => query.lexemeBooks?.includes(`${corpus}:${num}`))) setWaiting({ query, missing });
    else openSearch(query, whole);
  }

  return [search, waiting && <DownloadPrompt corpus={corpus} missing={waiting.missing} name={title}
    onSearch={() => openSearch(waiting.query, whole)} onClose={() => setWaiting(null)} />];
}
