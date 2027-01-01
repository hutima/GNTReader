import { useState } from 'react';
import type { GreekHeadword } from '@/io/greekHeadwords';
import type { HebrewWord } from '@/io/hebrewLexicon';
import { strongLabel } from '@/io/strongs';
import { EntryWindow } from './EntryWindow';
import { GreekEntryModal } from './GreekEntryModal';
import { HebrewEntryModal } from './HebrewEntryModal';

export type Lexeme = { language: 'grc'; entry: GreekHeadword } | { language: 'hbo'; entry: HebrewWord };

/** The word behind a row of a word list, or a choice of words where the row stands for several. */
export function LexemeWindow({ title, lexemes, onClose, onOpenStrong }: {
  title: string; lexemes: Lexeme[]; onClose(): void; onOpenStrong(query: string): void;
}) {
  const [chosen, setChosen] = useState<Lexeme | undefined>(lexemes.length === 1 ? lexemes[0] : undefined);
  if (!chosen) {
    return (
      <EntryWindow label={title} heading={title} onClose={onClose}>
        <ul className="hit-list">
          {lexemes.map(lexeme => (
            <li key={lexeme.entry.strongs.join() + lexeme.entry.lemma}>
              <button type="button" className="hit greek-lexicon-entry" aria-haspopup="dialog" onClick={() => setChosen(lexeme)}>
                {lexeme.entry.strongs[0] && <span className="hit-ref">{lexeme.entry.strongs.map(strongLabel).join(', ')}</span>}
                <span><strong className={lexeme.language}>{lexeme.entry.lemma}</strong>{lexeme.entry.gloss && ` - ${lexeme.entry.gloss}`}</span>
              </button>
            </li>
          ))}
        </ul>
      </EntryWindow>
    );
  }
  const back = lexemes.length === 1 ? onClose : () => setChosen(undefined);
  return chosen.language === 'grc'
    ? <GreekEntryModal entry={chosen.entry} onClose={back} onOpenStrong={onOpenStrong} />
    : <HebrewEntryModal word={chosen.entry} onClose={back} />;
}
