import { Fragment, memo } from 'react';
import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import type { DisplayMode } from '@/state/store';
import poetryLayout from './gnt-poetry.json';
import { TokenSpan } from './TokenSpan';
import { roleClass } from './syntax';
import { isKnown } from './vocab';

const lineIndents: Readonly<Partial<Record<string, number>>> = poetryLayout;

function lineIndent(token: ReadingToken | undefined): number | undefined {
  return token?.language === 'grc' && token.sourceRef ? lineIndents[token.sourceRef] : undefined;
}

function PoetryLineStart({ indent, atChapterStart = false }: {
  indent: number;
  atChapterStart?: boolean;
}) {
  return (
    <>
      {!atChapterStart && <br className="poetry-break" />}
      {indent > 0 && <span className={`poetry-indent poetry-indent-${indent}`} aria-hidden="true" />}
    </>
  );
}

interface Props {
  verse: ReadingVerse;
  atChapterStart?: boolean;
  mode: DisplayMode;
  selectedId: string | null;
  /** Clause id of the selected token; its clause-mates are highlighted. */
  selectedClauseId: string | null;
  /** Whether clause/role highlighting is enabled (Settings). */
  syntaxOn: boolean;
  /** Vocabulary mode: hide glosses for known words (Both mode only). */
  vocabOn: boolean;
  holdToSelect: boolean;
  knownLexemes: Set<string>;
  knownParses: Set<string>;
  /** Toggle a word known (double-tap, or opt-in long-press in Gloss/Both). */
  onMark(token: ReadingToken): void;
  onSelect(token: ReadingToken): void;
}

/**
 * One verse: superscript number + token flow. Hebrew flows right-to-left
 * (dir on the verse text container, not per token) unless gloss mode makes
 * the running text English. When a word is selected and syntax highlighting
 * is on, every token sharing its clause is tinted by grammatical role.
 */
export const VerseView = memo(function VerseView({
  verse,
  atChapterStart,
  mode,
  selectedId,
  selectedClauseId,
  syntaxOn,
  vocabOn,
  holdToSelect,
  knownLexemes,
  knownParses,
  onMark,
  onSelect,
}: Props) {
  const firstIndent = lineIndent(verse.tokens[0]);
  const rtl = verse.language === 'hbo' && mode !== 'gloss';
  // Vocabulary marking / known-styling apply where glosses are in play.
  const vocabActive = vocabOn && (mode === 'gloss' || mode === 'both');
  const longPressAction = holdToSelect ? 'select' : vocabActive ? 'mark' : 'gloss';
  return (
    <span className="verse" id={`v-${verse.chapter}-${verse.verse}`}>
      {firstIndent !== undefined && (
        <PoetryLineStart indent={firstIndent} atChapterStart={atChapterStart} />
      )}
      <sup className="verse-num">{verse.verse}</sup>
      <span className="verse-text" dir={rtl ? 'rtl' : 'ltr'}>
        {verse.tokens.map((t, index) => {
          const indent = index === 0 ? undefined : lineIndent(t);
          const synClass =
            syntaxOn && selectedClauseId && t.syntax?.clauseId === selectedClauseId
              ? roleClass(t.syntax?.role)
              : undefined;
          const known = vocabOn && isKnown(t, knownLexemes, knownParses);
          return (
            <Fragment key={t.id}>
              {indent !== undefined && <PoetryLineStart indent={indent} />}
              <TokenSpan
                token={t}
                mode={mode}
                selected={t.id === selectedId}
                synClass={synClass}
                known={known}
                longPressAction={longPressAction}
                doubleTapMark={vocabOn}
                onMark={onMark}
                onSelect={onSelect}
              />
            </Fragment>
          );
        })}
      </span>{' '}
    </span>
  );
});
