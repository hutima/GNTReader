import type { ShownVariant, VerseVariants } from './variants';
import { Fragment, memo, type ReactNode } from 'react';
import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import { acrosticLetter } from '@/ui/acrostic';
import { isEnglishSource } from '@/io/bsb';
import type { BsbPair } from '@/io/bsbInterlinear';
import { LXX_SOURCE } from '@/io/lxxBooks';
import { lxxContextTokens } from '@/io/lxxContextGlosses';
import { lxxMorphGlosses } from '@/io/lxxMorphGloss';
import { lxxWordParts } from '@/io/lxxMorphology';
import type { DisplayMode } from '@/state/store';
import poetryLayout from './gnt-poetry.json';
import hebrewPoetryLayout from './ot-poetry.json';
import { ENGLISH_PSALMS, lxxLines, lxxTitleWords, missingVersesNote } from './greekLayout';
import { englishLinePairs } from './englishLines';
import { BsbInterlinearText } from './BsbInterlinearText';
import { DivineName } from './DivineName';
import { spaceAfter } from './afterWord';
import { TokenSpan } from './TokenSpan';
import { stripLxxEditorialMarks, stripLxxEditorialText } from './lxxEditorial';
import { roleClass, verbFormClass } from './syntax';
import { isKnown } from './vocab';

const lineIndents: Readonly<Partial<Record<string, number>>> = { ...poetryLayout, ...hebrewPoetryLayout };

function renderBracketedSegment(
  segment: string,
  state: { inBracket: boolean },
  showBrackets: boolean,
): ReactNode {
  if (showBrackets) return segment;
  if (!segment.includes('[') && !segment.includes(']')) {
    return state.inBracket ? <em className="lxx-restored">{segment}</em> : segment;
  }
  const nodes: ReactNode[] = [];
  let buf = '';
  let key = 0;
  const flush = (italic: boolean) => {
    if (!buf) return;
    nodes.push(italic ? <em key={key++} className="lxx-restored">{buf}</em> : buf);
    buf = '';
  };
  for (const ch of segment) {
    if (ch === '[') {
      flush(state.inBracket);
      state.inBracket = true;
    } else if (ch === ']') {
      flush(true);
      state.inBracket = false;
    } else {
      buf += ch;
    }
  }
  flush(state.inBracket);
  return nodes.length === 1 ? nodes[0] : nodes;
}

function isSentenceBreak(chunk: string): boolean {
  return /[.·;:?!]$/u.test(chunk.replace(/[[\]»”’'")]*$/u, ''));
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

function verseBreak(kind: 'line' | 'paragraph' | undefined): ReactNode {
  if (kind === 'line') return <br className="poetry-break" />;
  return kind && <span className="paragraph-break" />;
}

/** Each English phrase over the Greek or Hebrew it translates, in English order. */
interface Props {
  verse: ReadingVerse;
  atChapterStart?: boolean;
  /** Greek only: this verse starts on a new line of poetry or opens a paragraph. */
  breakBefore?: 'line' | 'paragraph';
  lxxBrackets?: boolean;
  startsInBracket?: boolean;
  /** BSB in Gloss mode: English phrases with their original words (reverse interlinear). */
  bsbPairs?: BsbPair[];
  mode: DisplayMode;
  selectedId: string | null;
  /** Clause id of the selected token; its clause-mates are highlighted. */
  selectedClauseId: string | null;
  /** Place of the selected token in its sentence; the sentence's clauses are bracketed. */
  selectedSentence?: Sentence;
  /** What the selected pronoun refers to; those words get an outline. */
  selectedRefersTo?: ReadingToken['refersTo'];
  /** Whether clause/role highlighting is enabled (Settings). */
  syntaxOn: boolean;
  /** Vocabulary mode: hide glosses for known words (Both mode only). */
  vocabOn: boolean;
  holdToSelect: boolean;
  knownLexemes: Set<string>;
  knownParses: Set<string>;
  /** This verse's variant letters, by word. */
  variants?: VerseVariants;
  onVariant?(shown: ShownVariant): void;
  /** Toggle a word known (double-tap, or opt-in long-press in Gloss/Both). */
  onMark(token: ReadingToken): void;
  onSelect(token: ReadingToken): void;
}

type Sentence = NonNullable<NonNullable<ReadingToken['syntax']>['sentence']>;

/** Words of the LXX in one clause, or one word outside any sentence. */
interface LxxRun { sentence?: Sentence; words: ReactNode[] }

/** Role tint: the words of the tapped clause, and its subject wherever that stands. Greek verbs without one are marked by their form; participles and infinitives with one too. */
function roleTint(token: ReadingToken, sentence: Sentence, selected: Sentence): string | undefined {
  const role = sentence.clause === selected.clause
    ? sentence.joins ? undefined : roleClass(token.syntax?.role)
    : selected.subject?.word === token.id ? roleClass('s') : undefined;
  const form = verbFormClass(token);
  if (!role) return form;
  // Their marks are underlines, which go with the role's fill; a finite verb's is a fill of its own.
  return form && form !== 'finite-verb' ? `${role} ${form}` : role;
}

/** Shade of a clause in the tapped word's sentence: stronger where the subject is the tapped clause's. */
function clauseShade(sentence: Sentence, selected: Sentence | undefined): string {
  if (sentence.clause === selected?.clause) return 'clause current';
  const [a, b] = [sentence.subject, selected?.subject];
  const same = a && b && (a.id === b.id || (a.noun !== undefined && a.noun === b.noun));
  return same ? 'clause same-subject' : 'clause';
}

/**
 * A line's words, split where the clause changes. Each run keeps its own element
 * whether shaded or not, so that selecting a word never remounts it.
 */
function clauseRuns(tokens: ReadingToken[]): { sentence?: Sentence; tokens: ReadingToken[] }[] {
  const runs: { sentence?: Sentence; tokens: ReadingToken[] }[] = [];
  for (const token of tokens) {
    const sentence = token.syntax?.sentence;
    const last = runs[runs.length - 1];
    if (last && last.sentence?.id === sentence?.id && last.sentence?.clause === sentence?.clause) last.tokens.push(token);
    else runs.push({ sentence, tokens: [token] });
  }
  return runs;
}

const verseGlosses = new WeakMap<ReadingVerse['tokens'], Map<number, string>>();

/** Form glosses depend only on the verse's tokens, so each verse is worked out once. */
function lxxVerseGlosses(verse: ReadingVerse): Map<number, string> {
  let glosses = verseGlosses.get(verse.tokens);
  if (!glosses) {
    glosses = lxxMorphGlosses(verse.tokens);
    verseGlosses.set(verse.tokens, glosses);
  }
  return glosses;
}

/**
 * One verse: superscript number + token flow. Hebrew flows right-to-left
 * (dir on the verse text container, not per token) unless gloss mode makes
 * the running text English. When a word is selected and syntax highlighting
 * is on, every token sharing its clause is tinted by grammatical role. The
 * rest of its sentence is shown too: brackets around each clause, and the other
 * clauses in yellow, stronger where they share the word's clause's subject, with their
 * Greek verbs in orange: finite ones filled, participles and infinitives underlined.
 */
export const VerseView = memo(function VerseView({
  verse,
  atChapterStart,
  breakBefore,
  lxxBrackets = false,
  startsInBracket = false,
  bsbPairs,
  mode,
  selectedId,
  selectedClauseId,
  selectedSentence,
  selectedRefersTo,
  syntaxOn,
  vocabOn,
  holdToSelect,
  knownLexemes,
  knownParses,
  variants,
  onVariant,
  onMark,
  onSelect,
}: Props) {
  const shaded = (sentence?: Sentence) =>
    Boolean(syntaxOn && sentence && sentence.id === selectedSentence?.id);
  /** A word's role tint, and the outline of a pronoun's antecedent. */
  const tintOf = (token: ReadingToken) => {
    const tint = roleTintOf(token);
    return syntaxOn && selectedRefersTo?.some(({ word }) => word === token.id) ? `${tint ? `${tint} ` : ''}antecedent` : tint;
  };
  const roleTintOf = (token: ReadingToken) => {
    const { syntax } = token;
    if (syntax?.sentence) {
      return shaded(syntax.sentence) && selectedSentence ? roleTint(token, syntax.sentence, selectedSentence) : undefined;
    }
    return syntaxOn && selectedClauseId && syntax?.clauseId === selectedClauseId ? roleClass(syntax?.role) : undefined;
  };
  const letter = acrosticLetter(verse);
  const acrostic = letter && (
    <span className="acrostic-heading" dir="ltr" lang="en"><span className="hbo" lang="he">{letter[0]}</span> - {letter[1]}</span>
  );
  if (verse.editionText) {
    const { label, heading, text } = verse.editionText;
    if (isEnglishSource(verse.id)) {
      const lines = verse.editionText.lines ?? [{ text }];
      const groups = bsbPairs && englishLinePairs(lines, bsbPairs);
      return (
        <span className="verse" id={`v-${verse.chapter}-${label}`} dir="ltr" lang="en">
          {!heading && !acrostic && verseBreak(breakBefore)}
          {heading && <span className="bsb-heading"><DivineName text={heading} /></span>}
          {acrostic}
          {lines.map((line, i) => i > 0 && groups && !groups[i]?.length ? null : (
            <Fragment key={i}>
              {i > 0 && verseBreak(line.gap ? 'paragraph' : 'line')}
              <span className={line.title ? 'psalm-title' : line.indent ? `poetry-line poetry-line-${line.indent}` : undefined}>
                {i === 0 && <sup className="verse-num">{label}</sup>}
                {bsbPairs && groups
                  ? <BsbInterlinearText pairs={bsbPairs} visible={groups[i]} verse={verse} selectedId={selectedId} onSelect={onSelect} />
                  : <span className="bsb-text"><DivineName text={line.text} /></span>}
              </span>{' '}
            </Fragment>
          ))}
        </span>
      );
    }
    const display = verse.editionText.display ?? text;
    // Some TEI verses repeat their structural label as printed digits in the text.
    const marker = /^[0-9⁰¹²³⁴⁵⁶⁷⁸⁹]+(?=\s|\p{Script=Greek})/u.exec(display)?.[0];
    const markerLength = marker?.normalize('NFKC') === label ? marker.length : 0;
    const tokens = new Map([...lxxContextTokens(verse, display), ...verse.tokens]
      .map((token) => [token.wordIndex, token]));
    const formGlosses = lxxVerseGlosses(verse);
    const extraSyntax = verse.lxxExtraSyntax;
    const hasInteractiveTokens = tokens.size > 0 || Boolean(extraSyntax && Object.keys(extraSyntax).length);
    const vocabActive = vocabOn && (mode === 'gloss' || mode === 'both');
    const longPressAction = holdToSelect ? 'select' : vocabActive ? 'mark' : 'gloss';
    const bracketState = { inBracket: startsInBracket };
    const lineStarts = hasInteractiveTokens ? new Set(lxxLines(verse)) : new Set<number>();
    const titleWords = hasInteractiveTokens ? lxxTitleWords(verse) : 0;
    const verseNumber = <sup className="verse-num">{label}</sup>;
    const missing = missingVersesNote(verse);
    return (
      <span className="verse" id={`v-${verse.chapter}-${label}`}>
        {missing && <span className="missing-verses" dir="ltr" lang="en">{missing}</span>}
        {!heading && !acrostic && !missing && verseBreak(breakBefore)}
        {heading && <span className={`lxx-heading grc${ENGLISH_PSALMS.has(verse.bookNum) ? ' psalm-title' : ''}`}>{stripLxxEditorialText(heading)}</span>}
        {acrostic}
        {!lineStarts.has(1) && verseNumber}
        <span className="grc">
          {hasInteractiveTokens ? (() => {
            let rendered: LxxRun[] = [];
            const lines = [{ poetic: false, runs: rendered }];
            const add = (word: ReactNode, sentence?: Sentence) => {
              const last = rendered[rendered.length - 1];
              if (last && sentence && last.sentence?.id === sentence.id && last.sentence.clause === sentence.clause) {
                last.words.push(' ', word);
              } else rendered.push({ sentence, words: [word] });
            };
            let prevChunk = '';
            display.split(' ').forEach((sourceChunk, index) => {
              if (lineStarts.has(index + 1)) {
                rendered = [];
                lines.push({ poetic: true, runs: rendered });
              }
              const rawChunk = index === 0 ? sourceChunk.slice(markerLength) : sourceChunk;
              const chunk = stripLxxEditorialMarks(rawChunk);
              if (!chunk) return;
              const extraTokSyntax = extraSyntax?.[String(index + 1)];
              let token = tokens.get(index + 1);
              const parts = lxxWordParts(chunk);
              // Untagged mid-sentence capitalized Greek words in Swete are proper nouns;
              // synthesize a provisional proper-noun token so they get a transliterated gloss.
              if (
                !token &&
                parts &&
                index > 0 &&
                !isSentenceBreak(prevChunk) &&
                parts.word.length >= 2 &&
                /^\p{Lu}/u.test(parts.word)
              ) {
                const roughPrefix = /^[῾ʽ‘]/u.test(parts.before) ? '῾' : '';
                token = {
                  id: `${LXX_SOURCE}:${verse.ref}!${index + 1}:pn`,
                  sourceId: LXX_SOURCE,
                  testament: 'ot',
                  language: 'grc',
                  book: verse.book,
                  bookNum: verse.bookNum,
                  chapter: verse.chapter,
                  verse: verse.verse,
                  wordIndex: index + 1,
                  subIndex: 0,
                  surface: parts.word,
                  lemma: `${roughPrefix}${parts.word}`,
                  pos: 'propernoun',
                  provenance: 'converted',
                  lxxAnnotation: { parsing: '', confidence: 'low', verseLabel: label },
                  ...(extraTokSyntax ? { syntax: extraTokSyntax } : {}),
                };
              } else if (!token && parts && extraTokSyntax) {
                // Un-lemmatized Greek word that still has syntax metadata so clause highlights have no gaps.
                token = {
                  id: `${LXX_SOURCE}:${verse.ref}!${index + 1}:syn`,
                  sourceId: LXX_SOURCE,
                  testament: 'ot',
                  language: 'grc',
                  book: verse.book,
                  bookNum: verse.bookNum,
                  chapter: verse.chapter,
                  verse: verse.verse,
                  wordIndex: index + 1,
                  subIndex: 0,
                  surface: parts.word,
                  provenance: 'converted',
                  syntax: extraTokSyntax,
                };
              } else if (token && !token.syntax && extraTokSyntax) {
                token = { ...token, syntax: extraTokSyntax };
              }
              prevChunk = chunk;
              const markable = Boolean(token?.lxxAnnotation && token.lxxAnnotation.confidence !== 'low');
              if (token && parts) {
                const sentence = token.syntax?.sentence;
                const beforeNode = renderBracketedSegment(parts.before, bracketState, lxxBrackets);
                const printedNode = renderBracketedSegment(parts.printed, bracketState, lxxBrackets);
                const afterNode = renderBracketedSegment(parts.after, bracketState, lxxBrackets);
                // Keeps punctuation on the same line as its word.
                add(
                  <span key={index} className={`word-unit${shaded(sentence) && sentence?.closes ? ' closes-clause' : ''}`}>
                    {beforeNode}
                    <TokenSpan
                      token={token}
                      printedSurface={printedNode}
                      mode={mode}
                      selected={token.id === selectedId}
                      synClass={tintOf(token)}
                      opensClause={shaded(sentence) && sentence?.opens}
                      formGloss={token.lxxContextGloss ? undefined : formGlosses.get(index + 1)}
                      known={vocabOn && markable && isKnown(token, knownLexemes, knownParses)}
                      longPressAction={markable ? longPressAction : 'select'}
                      doubleTapMark={vocabOn && markable}
                      onMark={markable ? onMark : undefined}
                      onSelect={onSelect}
                    />
                    {afterNode}
                  </span>,
                  sentence,
                );
              } else {
                add(
                  <Fragment key={index}>
                    {renderBracketedSegment(chunk, bracketState, lxxBrackets)}
                  </Fragment>,
                );
              }
            });
            const filled = lines.filter(({ runs }) => runs.length > 0).map(({ poetic, runs }) => ({
              poetic,
              words: runs.map(({ sentence, words }, i) => (
                <Fragment key={i}>
                  {i > 0 && ' '}
                  {sentence
                    ? <span className={shaded(sentence) ? clauseShade(sentence, selectedSentence) : undefined}>{words}</span>
                    : words}
                </Fragment>
              )),
            }));
            return filled.map(({ poetic, words }, index) => (poetic ? (
              <Fragment key={index}>
                {index > 0 && <br className="poetry-break" />}
                <span className="poetry-line poetry-line-1">
                  {index === 0 && lineStarts.has(1) && verseNumber}
                  {words}
                </span>
              </Fragment>
            ) : index === 0 && titleWords ? <span key={index} className="psalm-title">{words}</span>
              : <Fragment key={index}>{words}</Fragment>));
          })() : renderBracketedSegment(
            stripLxxEditorialText(display.slice(markerLength)),
            bracketState,
            lxxBrackets,
          )}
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

  function renderToken(token: ReadingToken, index: number, run: ReadingToken[]) {
    const sentence = token.syntax?.sentence;
    const inSentence = shaded(sentence);
    return (
      <TokenSpan
        key={token.id}
        token={token}
        mode={mode}
        selected={token.id === selectedId}
        synClass={tintOf(token)}
        opensClause={inSentence && sentence?.opens}
        closesClause={inSentence && sentence?.closes}
        omitSpace={sentence && index === run.length - 1}
        notes={variants?.get(token.wordIndex)?.map((shown) => (
          <button
            key={shown.letter}
            type="button"
            className="variant-mark"
            // Drawn by CSS, so the letter is no part of the text: not selected, copied or searched.
            data-letter={shown.letter}
            aria-label={`Variant ${shown.letter}, verse ${shown.ref}`}
            onClick={() => onVariant?.(shown)}
          />
        ))}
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
      {!acrostic && lineIndent(verse.tokens[0]) === undefined && verseBreak(breakBefore)}
      {acrostic}
      {splitVerseLines(verse.tokens).map(({ indent, tokens }, index) => {
        const first = index === 0;
        const poetic = indent !== undefined && indent > 0;
        return (
          <Fragment key={index}>
            {indent !== undefined && !(first && (atChapterStart || acrostic)) && <br className="poetry-break" />}
            {first && !poetic && verseNumber}
            <span className={poetic ? `verse-text poetry-line poetry-line-${indent}` : 'verse-text'} dir={dir}>
              {first && poetic && verseNumber}
              {clauseRuns(tokens).map(({ sentence, tokens: run }) => sentence ? (
                <Fragment key={run[0]!.id}>
                  <span
                    className={shaded(sentence) ? clauseShade(sentence, selectedSentence) : undefined}
                  >
                    {run.map(renderToken)}
                  </span>
                  {spaceAfter(run[run.length - 1]!, mode) && ' '}
                </Fragment>
              ) : run.map(renderToken))}
            </span>
          </Fragment>
        );
      })}{' '}
    </span>
  );
});
