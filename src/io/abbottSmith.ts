import { normalizeStrong } from './strongs';
import revision from './abbottSmithRevision.json';

/**
 * The senses of G. Abbott-Smith's Greek lexicon (1922, public domain), condensed
 * and written by scripts/generate/abbott-smith.py. One file for all words,
 * fetched when word details first ask for it and kept offline by the service
 * worker.
 */
export interface Sense {
  /** The number as the lexicon prints it. */
  n?: string;
  /** Glosses, each with the condition or Greek phrase that belongs to it. */
  g?: [text: string, label?: string][];
  /** Description. */
  d?: string;
  /** Heading. */
  h?: string;
  /** Note before the subsenses. */
  t?: string;
  s?: Sense[];
  /** New Testament verses as book * 1000000 + chapter * 1000 + verse. */
  r?: number[];
  /** Not cited in the New Testament. */
  x?: 1;
}

type Lexicon = Record<string, Sense[] | string>;

let cache: Promise<Lexicon> | undefined;

export function loadAbbottSmith(): Promise<Lexicon> {
  const base = import.meta.env.BASE_URL.replace(/\/$/u, '');
  cache ??= fetch(`${base}/wordstudy/abbott-smith.json?rev=${revision.rev}`)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Abbott-Smith HTTP ${response.status}`);
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Abbott-Smith data is malformed');
      return data as Lexicon;
    })
    .catch((error: unknown) => {
      // A failed load (offline, missing file) is tried again next time.
      cache = undefined;
      throw error;
    });
  return cache;
}

export function clearAbbottSmithCache(): void {
  cache = undefined;
}

/** The senses of one word; some spellings share the entry of another. */
export async function abbottSenses(lemma: string, strong: string): Promise<Sense[] | undefined> {
  const lexicon = await loadAbbottSmith();
  const entry = lexicon[`${lemma}|G${normalizeStrong(strong)}`];
  return typeof entry === 'string' ? (lexicon[entry] as Sense[] | undefined) : entry;
}

const TOP_SHOWN = 3;
const LINES_SHOWN = 12;
/** About as many characters as fit a line of the sheet on a phone. */
const LINE_LENGTH = 40;

function lines(sense: Sense): number {
  const text = [sense.h, sense.d, sense.t, ...(sense.g ?? []).flat()].join(' ').length;
  return Math.max(1, Math.ceil((text + (sense.r?.length ?? 0) * 11) / LINE_LENGTH));
}

/** The first senses, about a dozen lines and at most three at the top, and whether any are left out. */
export function firstSenses(senses: Sense[]): { shown: Sense[]; cut: boolean } {
  let used = 0;
  let cut = false;
  const take = (list: Sense[], top: boolean): Sense[] => {
    const out: Sense[] = [];
    for (const sense of list) {
      if (used >= LINES_SHOWN || (top && out.length === TOP_SHOWN)) {
        cut = true;
        break;
      }
      const { s, ...own } = sense;
      // A wrapper without text of its own takes no line.
      if (Object.keys(own).some((field) => field !== 'n')) used += lines(own);
      const children = s && take(s, false);
      if (children?.length) out.push({ ...own, s: children });
      else if (!s) out.push(own);
      else if (own.g || own.d || own.r) {
        // The note leads to subsenses that are cut.
        out.push({ ...own, t: undefined });
      }
    }
    return out;
  };
  return { shown: take(senses, true), cut };
}
