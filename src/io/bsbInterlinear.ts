import { z } from 'zod';
import type { Testament } from '@/domain/schema';
import { bsbBookCode } from './bsb';
import { lowercaseDivinePronouns, newSentenceState } from './divinePronouns';
import { englishLxxBook, loadEnglishLxxInterlinear } from './englishLxx';

/**
 * BSB reverse interlinear: English phrases in English order, each with the
 * Greek or Hebrew word(s) it translates. Generated from the publisher's
 * translation tables by scripts/generate/bsb_interlinear.py. An empty English
 * text is a word the BSB leaves untranslated.
 */
/** [english, "original words", place of each word in the original verse, counted from 1] */
const PairSchema = z.tuple([z.string(), z.string()]).rest(z.number().int().positive());
const BsbInterlinearSchema = z.object({
  version: z.literal(2),
  book: z.string(),
  chapters: z.record(z.string(), z.record(z.string(), z.array(PairSchema))),
});
export type BsbPair = z.infer<typeof PairSchema>;
export type BsbInterlinear = z.infer<typeof BsbInterlinearSchema>;

/** The same change of case as in the running text (divinePronouns.ts), phrase by phrase. */
export function restyleBsbInterlinear(data: BsbInterlinear): BsbInterlinear {
  const chapters: BsbInterlinear['chapters'] = {};
  for (const [chapter, verses] of Object.entries(data.chapters)) {
    const state = newSentenceState();
    chapters[chapter] = {};
    // Keys that are whole numbers come in numeric order.
    for (const [verse, pairs] of Object.entries(verses)) {
      const spoken = pairs.filter(([english]) => english);
      const texts = lowercaseDivinePronouns(spoken.map(([english]) => english), state);
      let next = 0;
      chapters[chapter]![verse] = pairs.map((pair): BsbPair => {
        const [english, original, ...places] = pair;
        return english ? [texts[next++]!, original, ...places] : pair;
      });
    }
  }
  return { ...data, chapters };
}

const books = new Map<string, Promise<BsbInterlinear>>();

/** Load one book's file; each is fetched once per session (the service worker keeps it offline). */
export function loadBsbInterlinear(testament: Testament, bookNum: number): Promise<BsbInterlinear> {
  const other = englishLxxBook(testament, bookNum);
  if (other) return loadEnglishLxxInterlinear(other);
  const code = bsbBookCode(testament, bookNum);
  if (!code) return Promise.reject(new Error(`No BSB interlinear for ${testament} book ${bookNum}.`));
  const hit = books.get(code);
  if (hit) return hit;
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const load = (async () => {
    const res = await fetch(`${base.endsWith('/') ? base : `${base}/`}bsb-interlinear/${code}.json?v=2`);
    if (!res.ok) throw new Error(`Could not load the ${code} interlinear (HTTP ${res.status}).`);
    const data = BsbInterlinearSchema.parse(await res.json());
    if (data.book !== code) throw new Error(`Expected the ${code} interlinear, got ${data.book}.`);
    return restyleBsbInterlinear(data);
  })();
  books.set(code, load);
  // A failed load (offline) must be retried on the next visit.
  load.catch(() => books.delete(code));
  return load;
}
