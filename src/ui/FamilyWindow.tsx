import { useEffect, useState } from 'react';
import type { Corpus } from '@/io/download';
import { loadGreekHeadwords, type GreekHeadword } from '@/io/greekHeadwords';
import { hebrewSourceId, loadHebrewLexicon } from '@/io/hebrewLexicon';
import type { FamilyWord, WordFamily } from '@/search/families';
import type { SearchQuery } from '@/search/morphology';
import { EntryWindow } from './EntryWindow';
import { greekQuery } from './greekUses';
import { LexemeWindow, type Lexeme } from './LexemeWindow';
import { useTestamentSearch } from './useTestamentSearch';

const SHORT = { lxx: 'the LXX', gnt: 'the NT', hbo: 'the OT' } as const;
const NAMES = { lxx: 'LXX', gnt: 'NT', hbo: 'OT' } as const;
const corporaOf = (word: FamilyWord): Corpus[] => word.language === 'grc' ? ['lxx', 'gnt'] : ['hbo'];

async function greekRows(words: readonly FamilyWord[]): Promise<GreekHeadword[]> {
  const rows = new Map((await loadGreekHeadwords()).map((row) => [row.id, row]));
  return words.flatMap(({ key }) => rows.get(key) ?? []);
}

/** Finds every use of these words together; named after the first, `λόγος + 4`. */
async function queryFor(words: readonly FamilyWord[]): Promise<SearchQuery> {
  const text = `${words[0]!.lemma}${words.length > 1 ? ` + ${words.length - 1}` : ''}`;
  if (words[0]!.language === 'grc') return greekQuery(text, await greekRows(words));
  const lexicon = await loadHebrewLexicon();
  return {
    text, field: 'lemma',
    lexemes: words.map(({ key }) => hebrewSourceId(key)),
    lexemeBooks: [...new Set(words.flatMap(({ key }) => Object.keys(lexicon[key] ?? {}).map((num) => `hbo:${num}`)))],
  };
}

function SearchButton({ corpus, chosen }: { corpus: Corpus; chosen: FamilyWord[] }) {
  const [search, prompt] = useTestamentSearch(corpus);
  const here = chosen.filter(({ counts }) => counts[corpus]);
  if (!here.length) return null;
  const count = here.reduce((total, { counts }) => total + counts[corpus]!, 0);
  return <>
    <button type="button" className="mini" onClick={() => void queryFor(chosen).then(search)}>
      Search {here.length === 1 ? '1 word' : `${here.length} words`} in {SHORT[corpus]} ({count.toLocaleString()})
    </button>
    {prompt}
  </>;
}

/** The normal window of one word, over the family it was opened from. */
export function FamilyWordWindow({ word, onClose, onOpenStrong }: { word: FamilyWord; onClose(): void; onOpenStrong(query: string): void }) {
  const [lexeme, setLexeme] = useState<Lexeme | null>(null);
  useEffect(() => {
    if (word.language === 'hbo') {
      setLexeme({ language: 'hbo', entry: { strongs: word.strongs, lemma: word.lemma, gloss: word.gloss } });
      return;
    }
    let cancelled = false;
    void greekRows([word]).then(([entry]) => { if (!cancelled && entry) setLexeme({ language: 'grc', entry }); });
    return () => { cancelled = true; };
  }, [word]);
  return lexeme && <LexemeWindow title={word.lemma} lexemes={[lexeme]} onClose={onClose} onOpenStrong={onOpenStrong} />;
}

/** A family of words: each opens its own window, and the ticked ones are searched together. */
export function FamilyWindow({ family, onClose, onOpenStrong }: { family: WordFamily; onClose(): void; onOpenStrong(query: string): void }) {
  const head = family.words[0]!;
  const lang = head.language === 'hbo' ? 'he' : 'grc';
  const [ticked, setTicked] = useState(() => new Set(family.words.map(({ key }) => key)));
  const [more, setMore] = useState(false);
  const [opened, setOpened] = useState<FamilyWord | null>(null);
  const chosen = [...family.words, ...family.others].filter(({ key }) => ticked.has(key));

  if (opened) return <FamilyWordWindow word={opened} onClose={() => setOpened(null)} onOpenStrong={onOpenStrong} />;

  const toggle = (key: string) => {
    const next = new Set(ticked);
    if (!next.delete(key)) next.add(key);
    setTicked(next);
  };
  const list = (words: FamilyWord[], label: string) => (
    <ul className="family-words" aria-label={label}>
      {words.map((word) => (
        <li key={word.key}>
          <label><input type="checkbox" aria-label={`Include ${word.lemma}`} checked={ticked.has(word.key)} onChange={() => toggle(word.key)} /></label>
          <button type="button" className="hit family-hit" aria-haspopup="dialog" onClick={() => setOpened(word)}>
            <span><strong className={word.language} lang={word.aramaic ? 'arc' : lang}>{word.lemma}</strong>{word.gloss && ` - ${word.gloss}`}</span>
            <span className="hit-meta">{word.aramaic && 'Aramaic · '}{corporaOf(word).filter((corpus) => word.counts[corpus])
              .map((corpus) => `${NAMES[corpus]} ${word.counts[corpus]!.toLocaleString()}`).join(' · ')}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <EntryWindow label={`${head.lemma} word family`} onClose={onClose}
      heading={<><span className={head.language} lang={lang}>{head.lemma}</span> <span className="hit-ref">word family</span></>}>
      {list(family.words, 'Words of this family')}
      {family.others.length > 0 && <>
        <button type="button" className="family-more" aria-expanded={more} onClick={() => setMore(!more)}>
          <span aria-hidden="true">{more ? '▾' : '▸'}</span> Same root, other meanings ({family.others.length})
        </button>
        {more && list(family.others, 'Same root, other meanings')}
      </>}
      <p className="hint">Root: <span className={head.language} lang={lang}>{family.root}</span>. {head.language === 'grc'
        ? 'Words are grouped by root and English meaning, by rule, so a few may be out of place.'
        : 'Roots follow the Open Scriptures index, after BDB; words are grouped by English meaning. Aramaic words stand with the Hebrew ones they correspond to.'}</p>
      <div className="family-search">
        {corporaOf(head).map((corpus) => <SearchButton key={corpus} corpus={corpus} chosen={chosen} />)}
      </div>
    </EntryWindow>
  );
}
