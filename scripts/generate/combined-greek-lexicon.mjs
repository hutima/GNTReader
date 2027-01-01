// Build a search index from the same token streams and decisions as the crosswalk.
import { greekLexicalKey } from '../../src/io/greekLexicalKey.ts';
import { normalizeStrong } from '../../src/io/strongs.ts';
import { wordStudyForStrongFamily, wordStudyForToken } from '../../src/io/wordstudy.ts';

function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function account(entries, id, lemma) {
  if (!entries.has(id)) entries.set(id, { id, lemma, count: 0, members: new Set(), books: new Map(), glosses: new Map() });
  const entry = entries.get(id);
  entry.count++;
  return entry;
}

function addExample(refs, ref) {
  if (refs.length < 3 && !refs.some(example => example.join(':') === ref.join(':'))) refs.push(ref);
}

/** Count a use under its book and keep the first three verses as examples. */
function addToBook(books, book, ref) {
  if (!books.has(book)) books.set(book, { count: 0, refs: [] });
  const record = books.get(book);
  record.count++;
  addExample(record.refs, ref);
}

const bookRecord = books => Object.fromEntries([...books].map(([book, { count, refs }]) => [book, [count, refs]]));

export function collectLxxLexicon(entries, { token, work, strong, gloss, status }) {
  const key = greekLexicalKey(token.lemma, token.pos);
  const sourceId = 'lxx:' + key;
  const id = strong ? 'nt:G' + strong : sourceId;
  if (!entries.has(id)) entries.set(id, new Map());
  const entry = account(entries.get(id), sourceId, token.lemma);
  entry.status = status;
  if (gloss) entry.glosses.set(gloss, 1);
  addToBook(entry.books, work, [token.chapter, token.lxxAnnotation.chapterLabel, token.lxxAnnotation.verseLabel]);
}

export function buildCombinedLexicon({ tokens, targets, lxx, wordStudy, reviewedTokens, shortGloss = () => '' }) {
  const wholeBuckets = new Map();
  for (const [strong, target] of Object.entries(targets)) {
    if (target[5]) continue;
    for (const member of target[4] ?? [strong]) {
      if (wholeBuckets.has(member)) throw new Error('Overlapping verified NT groups for G' + member);
      wholeBuckets.set(member, strong);
    }
  }
  const nt = new Map();
  for (const token of tokens) {
    if (!token.lemma) continue;
    const strong = token.strong ? normalizeStrong(token.strong) : '';
    const key = greekLexicalKey(token.lemma, token.pos);
    const sourceId = 'nt:' + (strong ? 'G' + strong : '') + ':' + key;
    const shared = reviewedTokens.get(token.ref) ?? wholeBuckets.get(strong);
    const id = shared ? 'nt:G' + shared : sourceId;
    const entry = account(nt, id, targets[shared]?.[0] ?? token.lemma);
    entry.members.add(sourceId);
    addToBook(entry.books, token.bookNum, [token.chapter, token.verse]);
    if (token.gloss) entry.glosses.set(token.gloss, (entry.glosses.get(token.gloss) ?? 0) + 1);
  }

  const result = { shared: {}, nt: {}, lxx: {} };
  const ids = new Set([...nt.keys(), ...lxx.keys()]);
  for (const id of [...ids].sort(compare)) {
    const ntEntry = nt.get(id);
    const lxxEntries = [...(lxx.get(id)?.values() ?? [])];
    const kind = ntEntry ? (lxxEntries.length ? 'shared' : 'nt') : 'lxx';
    const target = targets[id.slice(4)];
    if (target && target[2] !== ntEntry?.count) throw new Error('Lexicon count mismatch for ' + id);
    const strong = /^nt:G([^:]+)/u.exec(id)?.[1];
    const study = target && !target[5]
      ? wordStudyForStrongFamily(wordStudy, target[4] ?? [strong])
      : !target && ntEntry && wordStudyForToken(wordStudy, {
        strong, lemma: ntEntry.lemma, language: 'grc',
      });
    const ntGlosses = study && study.t === ntEntry.count ? study.g :
      [...(ntEntry?.glosses ?? [])].sort(([a, ac], [b, bc]) => bc - ac || compare(a, b));
    const byCount = lxxEntries.filter(entry => entry.glosses.size).sort((a, b) => b.count - a.count);
    const lemma = ntEntry?.lemma ?? lxxEntries[0].lemma;
    const gloss = (strong && shortGloss(strong, lemma)) || byCount[0]?.glosses.keys().next().value || ntGlosses[0]?.[0] || '';
    const short = gloss.replace(/^(?:an?|of(?= [A-Z])) (?=\w)/u, '');
    result[kind][id] = [
      lemma,
      ntEntry ? [ntEntry.count, bookRecord(ntEntry.books), ntGlosses.slice(0, 3).map(([gloss]) => gloss),
        [...ntEntry.members].sort(compare), target?.[1] ?? null, Boolean(target?.[5])] : null,
      lxxEntries.map(entry => [entry.id, entry.lemma, entry.status, [...entry.glosses.keys()].sort(compare),
        bookRecord(entry.books)]),
      short,
    ];
  }
  return result;
}
