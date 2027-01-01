import { buildFamilies, type FamilyWord, type WordFamily } from '@/search/families';
import { loadGreekHeadwords } from './greekHeadwords';
import { loadHebrewLexicon } from './hebrewLexicon';
import { pickStrongsDictionaryGloss } from '@/search/lexemes';
import { LXX_WORKS } from './lxxBooks';
import revision from './rootsRevision.json';
import { loadStrongs } from './strongs';

/** For each word, the places of the later words close to it in meaning. */
type Close = number[][];

interface RootsFile {
  /** Greek words are dictionary rows (`GreekHeadword.id`). */
  grc: [root: string, words: string[], close: Close][];
  /** Bare Strong's numbers; the Aramaic words correspond to the Hebrew root. */
  hbo: [root: string, hebrew: string[], aramaic: string[], close: Close][];
}

let cache: Promise<RootsFile> | undefined;
const families = new Map<'grc' | 'hbo', Promise<WordFamily[]>>();

function loadRoots(): Promise<RootsFile> {
  const base = import.meta.env.BASE_URL.replace(/\/$/u, '');
  cache ??= fetch(`${base}/wordstudy/roots-v1.json?rev=${revision}`).then(async (response) => {
    if (!response.ok) throw new Error(`Roots HTTP ${response.status}`);
    return (await response.json()) as RootsFile;
  }).catch((error: unknown) => {
    cache = undefined;
    throw error;
  });
  return cache;
}

export function clearRootsCache(): void {
  cache = undefined;
  families.clear();
}

const sum = (numbers: number[]) => numbers.reduce((total, n) => total + n, 0);

async function greekFamilies(): Promise<WordFamily[]> {
  const [roots, rows] = await Promise.all([loadRoots(), loadGreekHeadwords()]);
  const works = new Set<string>(LXX_WORKS.map(({ work }) => work));
  const words = rows.map((row): FamilyWord => ({
    key: row.id, language: 'grc', lemma: row.lemma, name: row.name, strongs: row.strongs, kind: row.kind,
    gloss: row.senses ? `(LXX) ${row.senses.lxx} (NT) ${row.senses.nt}` : row.gloss,
    counts: {
      lxx: sum(row.lxx.flatMap(([, , , , books]) => Object.entries(books).flatMap(([work, [count]]) => works.has(work) ? [count] : []))),
      gnt: sum(row.nt.flatMap(([, books]) => Object.values(books).map(([count]) => count))),
    },
  }));
  return buildFamilies(words, roots.grc.map(([root, keys, close]) => ({ root, keys, close })));
}

async function hebrewFamilies(): Promise<WordFamily[]> {
  const [roots, strongs, lexicon] = await Promise.all([loadRoots(), loadStrongs('hbo'), loadHebrewLexicon()]);
  const aramaic = new Set(roots.hbo.flatMap(([, , numbers]) => numbers));
  const words = strongs.filter(({ strong }) => lexicon[strong]).map(({ strong, lemma, gloss, kjv, translit }): FamilyWord => ({
    key: strong, language: 'hbo', lemma, strongs: [`H${strong}`], translit, aramaic: aramaic.has(strong),
    gloss: pickStrongsDictionaryGloss({ gloss, kjv }) || gloss || kjv || '', also: kjv,
    // Strong's has no mark for a name other than its capital.
    name: /^\p{Lu}/u.test(gloss ?? ''),
    counts: { hbo: sum(Object.values(lexicon[strong]!).map(([count]) => count)) },
  }));
  return buildFamilies(words, roots.hbo.map(([root, hebrew, others, close]) => ({ root, keys: [...hebrew, ...others], close })));
}

/** Every word of the dictionary, those close in root and meaning together. */
export function loadFamilies(language: 'grc' | 'hbo'): Promise<WordFamily[]> {
  const known = families.get(language);
  if (known) return known;
  const loading = (language === 'grc' ? greekFamilies() : hebrewFamilies()).catch((error: unknown) => {
    families.delete(language);
    throw error;
  });
  families.set(language, loading);
  return loading;
}

export function preloadRoots(): void {
  void loadRoots().catch(() => {});
}
