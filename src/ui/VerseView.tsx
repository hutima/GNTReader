import { Fragment, memo, type ReactNode } from 'react';
import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import { lxxOpeningText } from '@/io/lxx';
import { lxxContextTokens } from '@/io/lxxContextGlosses';
import { lxxWordParts } from '@/io/lxxMorphology';
import type { DisplayMode } from '@/state/store';
import poetryLayout from './gnt-poetry.json';
import hebrewPoetryLayout from './ot-poetry.json';
import { TokenSpan } from './TokenSpan';
import { roleClass } from './syntax';
import { isKnown } from './vocab';

const lineIndents: Readonly<Partial<Record<string, number>>> = { ...poetryLayout, ...hebrewPoetryLayout };

function stripLxxEditorialMarks(s: string): string {
  return s.replace(/[¶§]/gu, '');
}

function lineIndent(token: ReadingToken | undefined): number | undefined {
  return token?.sourceRef && token.subIndex === 0 ? lineIndents[token.sourceRef] : undefined;
}

function splitVerseLines(tokens: ReadingToken[]) {
  const lines: { indent: number | undefined; tokens: ReadingToken[] }[] = [];
  let line = { indent: lineIndent(tokens[0]), tokens: [] as ReadingToken[] };
  lines.push(line);
  for (const [index, token] of tokens.entries()) {
    const indent = lineIndent(token);
    if (index > 0 && indent !== undefined) {
      line = { indent, tokens: [] };
      lines.push(line);
    }
    line.tokens.push(token);
  }
  return lines;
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
  if (verse.editionText) {
    const { label, heading, text } = verse.editionText;
    const display = verse.editionText.display ??
      (atChapterStart && verse.chapter === 1 ? lxxOpeningText(text, verse.bookNum) : text);
    // Some TEI verses repeat their structural label as printed digits in the text.
    const marker = /^[0-9⁰¹²³⁴⁵⁶⁷⁸⁹]+(?=\s|\p{Script=Greek})/u.exec(display)?.[0];
    const markerLength = marker?.normalize('NFKC') === label ? marker.length : 0;
    const tokens = new Map([...lxxContextTokens(verse, display), ...verse.tokens]
      .map((token) => [token.wordIndex, token]));
    const vocabActive = vocabOn && (mode === 'gloss' || mode === 'both');
    const longPressAction = holdToSelect ? 'select' : vocabActive ? 'mark' : 'gloss';
    return (
      <span className="verse" id={`v-${verse.chapter}-${label}`}>
        {heading && <span className="lxx-heading grc">{stripLxxEditorialMarks(heading).replace(/\s+/gu, ' ').trim()}</span>}
        <sup className="verse-num">{label}</sup>
        <span className="grc">
          {tokens.size ? (() => {
            const rendered: ReactNode[] = [];
            display.split(' ').forEach((sourceChunk, index) => {
              const rawChunk = index === 0 ? sourceChunk.slice(markerLength) : sourceChunk;
              const chunk = stripLxxEditorialMarks(rawChunk);
              if (!chunk) return;
              const token = tokens.get(index + 1);
              const parts = token && lxxWordParts(chunk);
              const markable = Boolean(token?.lxxAnnotation && token.lxxAnnotation.confidence !== 'low');
              if (rendered.length > 0) rendered.push(' ');
              rendered.push(
                <Fragment key={index}>
                  {token && parts ? (
                    <>
                      {parts.before}
                      <TokenSpan
                        token={token}
                        printedSurface={parts.printed}
                        mode={mode}
                        selected={token.id === selectedId}
                        known={vocabOn && markable && isKnown(token, knownLexemes, knownParses)}
                        longPressAction={markable ? longPressAction : 'select'}
                        doubleTapMark={vocabOn && markable}
                        onMark={markable ? onMark : undefined}
                        onSelect={onSelect}
                      />
                      {parts.after}
                    </>
                  ) : chunk}
                </Fragment>,
              );
            });
            return rendered;
          })() : stripLxxEditorialMarks(display.slice(markerLength)).replace(/\s+/gu, ' ').trimStart()}
        </span>{' '}
      </span>
    );
  }

  const rtl = verse.language === 'hbo' && mode !== 'gloss';
  const dir = rtl ? 'rtl' : 'ltr';
  // Vocabulary marking / known-styling apply where glosses are in play.
  const vocabActive = vocabOn && (mode === 'gloss' || mode === 'both');
  const longPressAction = holdToSelect ? 'select' : vocabActive ? 'mark' : 'gloss';
  const verseNumber = <sup className="verse-num">{verse.verse}</sup>;

  function renderToken(token: ReadingToken) {
    const synClass =
      syntaxOn && selectedClauseId && token.syntax?.clauseId === selectedClauseId
        ? roleClass(token.syntax?.role)
        : undefined;
    return (
      <TokenSpan
        key={token.id}
        token={token}
        mode={mode}
        selected={token.id === selectedId}
        synClass={synClass}
        known={vocabOn && isKnown(token, knownLexemes, knownParses)}
        longPressAction={longPressAction}
        doubleTapMark={vocabOn}
        onMark={onMark}
        onSelect={onSelect}
      />
    );
  }

  return (
    <span className="verse" id={`v-${verse.chapter}-${verse.verse}`}>
      {splitVerseLines(verse.tokens).map(({ indent, tokens }, index) => {
        const first = index === 0;
        const poetic = indent !== undefined && indent > 0;
        return (
          <Fragment key={index}>
            {indent !== undefined && !(first && atChapterStart) && <br className="poetry-break" />}
            {first && !poetic && verseNumber}
            <span className={poetic ? `verse-text poetry-line poetry-line-${indent}` : 'verse-text'} dir={dir}>
              {first && poetic && verseNumber}
              {tokens.map(renderToken)}
            </span>
          </Fragment>
        );
      })}{' '}
    </span>
  );
});
