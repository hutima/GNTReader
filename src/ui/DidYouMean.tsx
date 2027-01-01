import type { ReactNode } from 'react';
import type { FamilyWord, WordFamily } from '@/search/families';
import { EntryWindow } from './EntryWindow';

const NAMES = { lxx: 'LXX', gnt: 'NT', hbo: 'OT' } as const;

/** Uses in each text, `LXX 1,215 · NT 330`. */
function uses(words: readonly FamilyWord[]): string {
  return (['lxx', 'gnt', 'hbo'] as const).flatMap((corpus) => {
    const count = words.reduce((total, { counts }) => total + (counts[corpus] ?? 0), 0);
    return count ? [`${NAMES[corpus]} ${count.toLocaleString()}`] : [];
  }).join(' · ');
}

/** Asks which word, or word family, the text of a search stands for; the closest comes first. */
export function DidYouMean({ asked, options, onPick, onAsTyped, onClose }: {
  asked: string; options: WordFamily[]; onPick(option: WordFamily): void; onAsTyped(): void; onClose(): void;
}) {
  const row = (option: WordFamily): ReactNode => {
    const [head, ...rest] = option.words;
    return (
      <li key={option.id}>
        <button type="button" className="hit family-hit" onClick={() => onPick(option)}>
          <span><strong className={head!.language} lang={head!.language === 'hbo' ? 'he' : 'grc'}>{head!.lemma}</strong>
            {head!.translit && ` (${head!.translit})`}{head!.gloss && ` - ${head!.gloss}`}</span>
          <span className="hit-meta">{rest.length > 0 && `${option.words.length} words · `}{uses(option.words)}
            {rest.length > 0 && <> · <span className={head!.language}>{rest.slice(0, 4).map(({ lemma }) => lemma).join(', ')}</span></>}</span>
        </button>
      </li>
    );
  };
  const [closest, ...others] = options;
  return (
    <EntryWindow label="Did you mean" heading="Did you mean…" onClose={onClose}>
      <ul className="hit-list near-first" aria-label="Closest match">{row(closest!)}</ul>
      {others.length > 0 && <>
        <h3 className="near-title">Other close matches</h3>
        <ul className="hit-list" aria-label="Other close matches">{others.map(row)}</ul>
      </>}
      <p><button type="button" className="mini" onClick={onAsTyped}>Search “{asked}” as typed</button></p>
    </EntryWindow>
  );
}
