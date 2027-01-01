import { GNT_BOOKS } from '@/io/books';
import { kindLabels, printed, type GreekHeadword } from '@/io/greekHeadwords';
import { LXX_BOOKS, LXX_WORKS } from '@/io/lxxBooks';
import { lxxGlossSource } from '@/io/lxxGlosses';
import { hebrewLoan } from '@/io/lxxHebrewLoans';
import type { SearchQuery } from '@/search/morphology';
import { bookUses, passagesOf, type Passage } from './bookUses';
import { EntryWindow, Testament } from './EntryWindow';
import { HebrewLoan } from './HebrewLoan';

const glossSources = { editorial: 'GNT Reader', openlxx: 'Open LXX', tbesg: 'STEPBible TBESG' } as const;

const lxxUses = (entry: GreekHeadword) => bookUses(LXX_BOOKS, entry.lxx.flatMap(([, , , , works]) =>
  Object.entries(works).map(([work, [count, refs]]): [number | undefined, number, Passage[]] => [
    LXX_WORKS.find(item => item.work === work)?.bookNum, count,
    refs.map(([chapter, chapterLabel, verse]) => ({ chapter, verse, label: chapterLabel ? `${chapterLabel}:${verse}` : verse })),
  ])));

const ntUses = (entry: GreekHeadword) => bookUses(GNT_BOOKS, entry.nt.flatMap(([, books]) =>
  Object.entries(books).map(([num, [count, refs]]): [number, number, Passage[]] => [Number(num), count, passagesOf(refs)])));

/** One Greek word: its definition, then its uses in the LXX and the NT. */
export function GreekEntryModal({ entry, onClose, onOpenStrong }: {
  entry: GreekHeadword; onClose(): void; onOpenStrong(query: string): void;
}) {
  const ot = lxxUses(entry);
  const nt = ntUses(entry);
  const used = ot.length + nt.length > 0;
  const query: SearchQuery = {
    text: entry.lemma, field: 'lemma',
    lexemes: [...entry.lxx.map(([id]) => id), ...entry.nt.flatMap(([, , , ids]) => ids)],
    lexemeBooks: [...ot.map(({ num }) => `lxx:${num}`), ...nt.map(({ num }) => `gnt:${num}`)],
  };
  const loans = [...new Set(entry.lxx.flatMap(([id]) => hebrewLoan(id.slice(4)) ?? []))];
  const spellings = [...new Set(entry.lxx.map(([, lemma]) => printed(lemma)))].filter(lemma => lemma !== entry.lemma);
  const sources = new Set(entry.lxx.flatMap(([id]) => lxxGlossSource(id.slice(4)) ?? []));
  if (entry.nt.length) sources.add('tbesg');
  if (entry.senses) {
    sources.clear();
    sources.add('editorial');
  }
  return (
    <EntryWindow label={entry.lemma} onClose={onClose} heading={<>
      {entry.strongs.length > 0 && <span className="hit-ref">{entry.strongs.join(', ')}</span>}
      <span className="grc">{entry.lemma}</span>
    </>}>
      {entry.senses
        ? <><p>(LXX) - {entry.senses.lxx}</p><p>(NT) - {entry.senses.nt}</p></>
        : <p>{used && `(${kindLabels[entry.kind]}) - `}{entry.gloss}</p>}
      {spellings.length > 0 && <p>Also spelled <span className="grc">{spellings.join(', ')}</span></p>}
      {loans.map(loan => <p key={loan}>From Hebrew: <HebrewLoan number={loan} onOpen={onOpenStrong} /></p>)}
      {!entry.nt.length && entry.lxx.some(([, , status]) => status === 'ambiguous') &&
        <p className="hint">NT identity unresolved</p>}
      <Testament corpus="lxx" books={ot} query={query} />
      <Testament corpus="gnt" books={nt} query={query} />
      <p className="hint">{used ? 'Each book lists up to three examples.' : 'This number is not used in the texts of this app.'}{sources.size > 0 &&
        ` Definition${entry.senses ? 's' : ''}: ${[...sources].map(source => glossSources[source]).join(', ')}.`}</p>
    </EntryWindow>
  );
}
