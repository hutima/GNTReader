/**
 * Root families of Hebrew words, from the `etym` links of the Open Scriptures lexical index (after
 * BDB). Words it leaves alone follow the plain "from …" of Strong's. The Aramaic of Daniel, Ezra
 * and Jeremiah 10:11 joins the Hebrew root that its words correspond to, in a list of its own.
 */
export type HebrewFamily = [root: string, hebrew: string[], aramaic: string[]];

export const unpointed = (word: string) => word.normalize('NFD').replace(/\u05BE/gu, ' ').replace(/[^\u05D0-\u05EA ]/gu, '').trim();

export function hebrewFamilies(indexXml: string, strongXml: string, used: ReadonlySet<string>): HebrewFamily[] {
  const parent = new Map<string, string>();
  const find = (node: string): string => {
    const up = parent.get(node);
    return up === undefined || up === node ? node : find(up);
  };
  /** Puts `node` and its family under the family of `head`. */
  const join = (node: string, head: string) => {
    const [a, b] = [find(node), find(head)];
    if (a !== b) parent.set(a, b);
  };

  const label = new Map<string, string>();
  const entries = [...indexXml.matchAll(/<entry id="(\w+)">(.*?)<\/entry>/gsu)].map(([, id, body]) => ({
    id: `i${id}`,
    word: /<w[^>]*>([^<]*)/u.exec(body!)?.[1] ?? '',
    strong: /strong="(\d+)"/u.exec(body!)?.[1],
    root: /<etym[^>]*root="([^"]+)"/u.exec(body!)?.[1],
    head: /<etym[^>]*type="sub"[^>]*>\s*(\w+)/u.exec(body!)?.[1],
  }));
  const known = new Set(entries.map(({ id }) => id));
  for (const { id, word, root } of entries) label.set(id, unpointed(root ?? word));
  for (const { id, head } of entries) if (head && known.has(`i${head}`)) join(id, `i${head}`);

  // One number may stand for two words (homographs); it then belongs to both families.
  const placesOf = new Map<string, Set<string>>();
  for (const { id, strong } of entries) if (strong) placesOf.set(strong, (placesOf.get(strong) ?? new Set()).add(id));
  const size = new Map<string, number>();
  for (const places of placesOf.values()) for (const root of new Set([...places].map(find))) size.set(root, (size.get(root) ?? 0) + 1);

  const aramaic = new Set<string>();
  const sources = [...strongXml.matchAll(/<entry id="H(\d+)">(.*?)<\/entry>/gsu)].map(([, strong, body]) => {
    if (/<w [^>]*xml:lang="arc"/u.test(body!)) aramaic.add(strong!);
    const text = (/<source>(.*?)<\/source>/su.exec(body!)?.[1] ?? '').replace(/<[^>]+>/gu, '').replace(/\s+/gu, ' ');
    return { strong: strong!, name: /<w pos="n-pr/u.test(body!), text, word: />([^<]*)<\/w>/u.exec(body!)?.[1] ?? '' };
  });
  for (const { strong, word } of sources) {
    if (placesOf.has(strong)) continue;
    placesOf.set(strong, new Set([`s${strong}`]));
    label.set(`s${strong}`, unpointed(word));
  }
  const only = (strong: string) => {
    const roots = new Set([...(placesOf.get(strong) ?? [])].map(find));
    return roots.size === 1 ? [...roots][0] : undefined;
  };
  for (const { strong, name, text } of sources) {
    const mine = only(strong);
    if (!mine) continue;
    const isAramaic = aramaic.has(strong);
    if (!isAramaic && (size.get(mine) ?? 1) > 1) continue;
    if (/\b(?:prob|probably|perhaps|apparently|foreign|doubtful|uncertain)\b/u.test(text)) continue;
    const from = (isAramaic
      ? /\b(?:corresponding to|from|the same as|of)(?: that of)? (\d+)/u
      : name ? /\b(?:patrial|patronymic(?:ally)?|patronymical)\b[^;]*? from (\d+)/u : /^(?:[^;]*;\s*)?(?:\w+ ){0,3}?(?:from|the same as) (\d+)(?! and\b)/u).exec(text)?.[1];
    const head = from && from !== strong ? only(from) : undefined;
    if (head) join(mine, head);
  }

  const families = new Map<string, Set<string>>();
  for (const [strong, places] of placesOf) {
    if (!used.has(strong)) continue;
    for (const place of places) families.set(find(place), (families.get(find(place)) ?? new Set()).add(strong));
  }
  return [...families].filter(([, words]) => words.size > 1).map(([root, words]): HebrewFamily => {
    const sorted = [...words].sort((a, b) => Number(a) - Number(b));
    return [label.get(root)!, sorted.filter((n) => !aramaic.has(n)), sorted.filter((n) => aramaic.has(n))];
  }).sort(([a], [b]) => a.localeCompare(b, 'he'));
}
