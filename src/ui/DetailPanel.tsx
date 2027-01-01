import { BRENTON_SOURCE_URL, OPEN_LXX_SOURCE_URL } from '@/io/lxxContextGlosses';
import { hebrewLoan } from '@/io/lxxHebrewLoans';
import { LXX_SOURCE } from '@/io/lxxBooks';
import { Fragment, useEffect, useState } from 'react';
import {
  loadSupplementalDefinition,
  type SupplementalDefinition,
} from '@/io/lexiconDefinitions';
import { ntLexemeForLxxToken } from '@/io/lxxCrosswalk';
import { greekLexicalKey } from '@/io/greekLexicalKey';
import {
  lxxGlossForToken, lxxGlossSource, lxxProvisionalGlossForToken,
  LXX_GLOSS_SOURCE_URL, OPEN_LXX_GLOSS_SOURCE_URL,
} from '@/io/lxxGlosses';
import { transliterateGreek } from '@/io/transliterate';
import { hebrewEntryOf, loadStrongs, normalizeStrong, strongLabel, strongsEntry, type StrongsEntry } from '@/io/strongs';
import { useAppStore } from '@/state/store';
import { useIsMobile } from './useViewport';
import { chipHelp, describeMorph, displayGloss, expandLxxParsing, morphChips, posHelp, posLabel } from './morph';
import { HelpTerm } from './HelpTerm';
import { AbbottSenses } from './AbbottSenses';
import { useSheetDrag } from './useSheetDrag';
import { diagramLink } from './diagramLink';
import { peekChapter } from '@/io/sources';
import { humanizeClauseRule, ownClausePart, participleUse, roleClass, roleLabel } from './syntax';
import { lexemeKey, parseKey } from './vocab';
import { GntLxxSection } from './GntLxxSection';
import { LxxNtSection } from './LxxNtSection';
import { HebrewLoan } from './HebrewLoan';
import { LxxWordStudySection } from './LxxWordStudySection';
import { WordStudySection } from './WordStudySection';

/**
 * Token detail: desktop = right side panel, mobile = bottom sheet with a
 * grabber (iOS HIG). Shows surface, lemma, transliteration, contextual gloss,
 * a supplemental lexicon definition (Dodson Greek / BDB Hebrew), Strong's,
 * part of speech, syntactic role + clause structure, parsing chips, and the
 * reference (light syntax only — no full graph).
 *
 * Transliteration rule (ADR-0001, amended 2026-12-30): the heading pairs the
 * printed word with its transliteration — generated from the surface form for
 * Greek, source-provided only for Hebrew (never generated). The Strong's
 * transliteration of the LEMMA stays in its own row.
 */
export function DetailPanel() {
  const token = useAppStore((s) => s.selectedToken);
  const selectToken = useAppStore((s) => s.selectToken);
  const hidden = useAppStore((s) => s.detailHidden);
  const hideDetail = useAppStore((s) => s.hideDetail);
  const openStrongs = useAppStore((s) => s.openStrongs);
  const navigate = useAppStore((s) => s.navigate);
  const vocabMode = useAppStore((s) => s.vocabMode);
  const knownLexemes = useAppStore((s) => s.knownLexemes);
  const knownParses = useAppStore((s) => s.knownParses);
  const markKnown = useAppStore((s) => s.markKnown);
  const unmarkKnown = useAppStore((s) => s.unmarkKnown);
  const mobile = useIsMobile();
  // Swiped up to its full height, for this word only: the next one starts low, in view of the text.
  const [expandedFor, setExpandedFor] = useState<string | null>(null);
  const expanded = Boolean(token) && expandedFor === token?.id;
  const open = Boolean(token) && !hidden;
  useEffect(() => {
    if (!open) setExpandedFor(null);
  }, [open]);
  const { sheetProps } = useSheetDrag(hideDetail, { expanded, setExpanded: (full) => setExpandedFor(full && token ? token.id : null) });
  const [entry, setEntry] = useState<StrongsEntry | null>(null);
  const [definition, setDefinition] = useState<SupplementalDefinition | null>(null);
  const [activeChip, setActiveChip] = useState<string | null>(null);

  useEffect(() => {
    setActiveChip(null);
  }, [token?.id]);

  // The article, prefixes and endings of Hebrew words have numbers of the source only, no dictionary entry.
  const hasEntry = Boolean(token?.strong && (token.language !== 'hbo' || hebrewEntryOf(token)));

  useEffect(() => {
    setEntry(null);
    if (!token?.strong || !hasEntry) return;
    let cancelled = false;
    loadStrongs(token.language)
      .then(() => {
        if (cancelled || !token.strong) return;
        setEntry(strongsEntry(token.language, token.strong) ?? null);
      })
      .catch(() => {
        /* lexicon unavailable (offline, never cached) — panel shows "—" */
      });
    return () => {
      cancelled = true;
    };
  }, [token, hasEntry]);

  useEffect(() => {
    setDefinition(null);
    if (!token?.strong || !hasEntry) return;
    let cancelled = false;
    loadSupplementalDefinition(token.language, token.strong)
      .then((next) => {
        if (!cancelled) setDefinition(next);
      })
      .catch(() => {
        // Supplemental definitions are optional; the contextual gloss and
        // bundled Strong's entry remain available if an upstream fetch fails.
      });
    return () => {
      cancelled = true;
    };
  }, [token, hasEntry]);

  if (!token || (mobile && hidden)) return null;

  const surfaceTranslit =
    token.language === 'grc' ? transliterateGreek(token.surface) : token.transliteration;
  // Greek: the lemma's transliteration. Hebrew: only when the source gives none
  // for the word itself, so the row never repeats the heading.
  const lemmaTranslit =
    token.language === 'grc' || !token.transliteration ? entry?.translit : undefined;
  const strongId = token.strong && hasEntry
    ? `${token.language === 'hbo' ? 'H' : 'G'}${normalizeStrong(token.strong)}`
    : null;
  const chips = morphChips(token);
  const lxx = token.lxxAnnotation;
  const contextual = token.lxxContextGloss;
  const openLxx = contextual?.source === 'openlxx';
  const isLxx = Boolean(lxx || contextual || token.sourceId === LXX_SOURCE);
  const sentence = token.syntax?.sentence;
  const diagram = diagramLink(token, lxx && peekChapter('ot', token.bookNum, token.chapter, 'lxx')
    ?.verses.find((v) => v.editionText?.label === lxx.verseLabel));
  const ptcpUse = participleUse(token.syntax?.participle);
  const clauseOrder = humanizeClauseRule(token.syntax?.clauseRule, isLxx);
  const ownPart = sentence?.joins ? -1 : ownClausePart(token.syntax?.clauseRule, token.syntax?.role);
  const ntMatch = ntLexemeForLxxToken(token);
  const lxxGloss = lxxGlossForToken(token);
  const provisionalGloss = lxxProvisionalGlossForToken(token);
  const lxxKey = token.lemma && token.pos ? greekLexicalKey(token.lemma, token.pos) : undefined;
  const glossSource = lxxKey ? lxxGlossSource(lxxKey) : undefined;

  const loan = isLxx && lxxKey ? hebrewLoan(lxxKey) : undefined;

  // Abbott-Smith is a New Testament lexicon: a Septuagint word has it only through its sure NT match.
  const sensesWord = isLxx ? ntMatch
    : token.testament === 'gnt' && token.language === 'grc' && token.lemma && token.strong
      ? { lemma: token.lemma, strong: token.strong }
      : undefined;

  const lexKey = lexemeKey(token);
  const pKey = parseKey(token);
  const lexKnown = lexKey != null && knownLexemes.has(lexKey);
  const parseKnown = knownParses.has(pKey);

  const head = (
    <header className="detail-head">
      <span className="detail-surface">
        <span className={token.language} lang={token.language}>{token.surface}</span>
        {surfaceTranslit && (
          <span className="detail-translit">
            {' — '}
            <span lang={`${token.language}-Latn`}>{surfaceTranslit}</span>
          </span>
        )}
      </span>
      <button
        type="button"
        className="close"
        aria-label="Close details"
        onClick={() => selectToken(null)}
      >
        ✕
      </button>
    </header>
  );

  const body = (
    <>
      <dl className="detail-rows">
        <div className="row">
          <dt>Lexical form</dt>
          <dd className={token.language}>{token.lemma ?? '—'}</dd>
        </div>
        {!isLxx && (
          <>
            {lemmaTranslit && (
              <div className="row">
                <dt>Lemma transliteration</dt>
                <dd lang={`${token.language}-Latn`}>{lemmaTranslit}</dd>
              </div>
            )}
            <div className="row">
              <dt>Gloss</dt>
              <dd>{displayGloss(token)}</dd>
            </div>
          </>
        )}
        {token.refersTo && (
          <div className="row">
            <dt>Refers to</dt>
            <dd>
              {token.refersTo.map(({ text, gloss, ref }, i) => (
                <span key={text} className="refers-to">
                  {i > 0 && '; '}
                  <span className="grc" lang="grc">{text}</span>
                  {gloss && ` “${gloss}”`}
                  <span className="definition-source"> {ref}</span>
                </span>
              ))}
            </dd>
          </div>
        )}
        {contextual && (
          <div className="row">
            <dt>Contextual gloss</dt>
            <dd>{contextual.gloss}{' '}
              <a className="definition-source" href={openLxx ? OPEN_LXX_SOURCE_URL : BRENTON_SOURCE_URL} target="_blank" rel="noopener noreferrer">
                {openLxx ? 'Open LXX' : 'Brenton LXX'}, {contextual.sourceReference}
              </a>
            </dd>
          </div>
        )}
        {lxx && lxxGloss && (
          <div className="row">
            <dt>Dictionary gloss</dt>
            <dd>{lxxGloss} {glossSource === 'editorial'
              ? <span className="definition-source">— GNT Reader</span>
              : glossSource === 'openlxx'
                ? <a className="definition-source" href={OPEN_LXX_GLOSS_SOURCE_URL} target="_blank" rel="noopener noreferrer">— Open LXX (CC0)</a>
                : glossSource === 'tbesg'
                  ? <a className="definition-source" href={LXX_GLOSS_SOURCE_URL} target="_blank" rel="noopener noreferrer">— STEPBible.org / Tyndale House</a>
                  : <span className="definition-source">— transliterated</span>}
            </dd>
          </div>
        )}
        {lxx && !lxxGloss && provisionalGloss && (
          <div className="row">
            <dt>Best-guess gloss</dt>
            <dd>{provisionalGloss} <span className="definition-source">— provisional (unverified)</span></dd>
          </div>
        )}
        {loan && (
          <div className="row">
            <dt>From Hebrew</dt>
            <dd><HebrewLoan number={loan} onOpen={openStrongs} /></dd>
          </div>
        )}
        {definition && (
          <div className="row">
            <dt>Definition</dt>
            <dd>
              {definition.text}
              <span className="definition-source"> — {definition.source}</span>
            </dd>
          </div>
        )}
        {sensesWord && (
          <AbbottSenses
            lemma={sensesWord.lemma}
            strong={sensesWord.strong}
            definition={definition?.text}
            onVerse={(bookNum, chapter, verse) => {
              setExpandedFor(null); // a full-height sheet would hide the passage
              navigate('gnt', bookNum, chapter, verse);
            }}
          />
        )}
        {vocabMode && (!isLxx || (lxx !== undefined && lxx.confidence !== 'low')) && (
          <div className="row">
            <dt>Vocabulary</dt>
            <dd>
              <div className="vocab-actions">
                <button
                  type="button"
                  className={`mini${lexKnown ? ' marked' : ''}`}
                  disabled={!lexKey}
                  onClick={() =>
                    lexKey && (lexKnown ? unmarkKnown('lexeme', lexKey) : markKnown('lexeme', lexKey))
                  }
                >
                  {lexKnown ? '✓ Word known' : 'Mark word known'}
                </button>
                <button
                  type="button"
                  className={`mini${parseKnown ? ' marked' : ''}`}
                  disabled={lexKnown}
                  title={lexKnown ? 'Already known via the whole word' : undefined}
                  onClick={() =>
                    parseKnown ? unmarkKnown('parse', pKey) : markKnown('parse', pKey)
                  }
                >
                  {parseKnown ? '✓ This form known' : 'Mark this form known'}
                </button>
              </div>
            </dd>
          </div>
        )}
        {!isLxx && (
          <div className="row">
            <dt>Strong’s</dt>
            <dd>
              {strongId ? (
                <button type="button" className="link" onClick={() => openStrongs(strongId)}>
                  {strongLabel(strongId)}
                </button>
              ) : token.strong ? 'No entry of its own' : '—'}
            </dd>
          </div>
        )}
        <div className="row">
          <dt>Part of speech</dt>
          <dd>
            {token.pos ? (
              <HelpTerm label={posLabel(token.pos)} help={posHelp(token.pos)} />
            ) : (
              posLabel(token.pos)
            )}
          </dd>
        </div>
        {(token.syntax?.role || ptcpUse) && (
          <div className="row">
            <dt>Syntax</dt>
            <dd>
              {ptcpUse ? (
                <HelpTerm label={ptcpUse.label} help={ptcpUse.help} className={`syn-chip ${ptcpUse.cls}`} />
              ) : (
                <span className={`syn-chip ${roleClass(token.syntax?.role)}`}>
                  {roleLabel(token.syntax?.role, isLxx)}
                </span>
              )}
              {isLxx && (
                <span className="definition-source"> — Automated · provisional</span>
              )}
            </dd>
          </div>
        )}
        {token.syntax?.role && clauseOrder && (
          <div className="row">
            <dt>Clause order</dt>
            <dd className="clause-order">
              {clauseOrder.split(' · ').map((part, i) => (
                <Fragment key={i}>
                  {i > 0 && ' · '}
                  {i === ownPart ? <strong>{part}</strong> : part}
                </Fragment>
              ))}
            </dd>
          </div>
        )}
        {sentence?.subject?.text && (
          <div className="row">
            <dt>Clause subject</dt>
            <dd>
              <span className="syn-chip syn-s">
                <span className={token.language} lang={token.language}>{sentence.subject.text}</span>
              </span>
              <span className="clause-structure">{sentence.subject.ref}</span>
            </dd>
          </div>
        )}
        {sentence?.range.includes('–') && (
          <div className="row">
            <dt>Sentence</dt>
            <dd>{sentence.range}</dd>
          </div>
        )}
        {diagram && (
          <div className="row">
            <dt>Diagram</dt>
            <dd>
              <a href={diagram} target="_blank" rel="noopener noreferrer">Open the sentence in Scripture Diagrammer</a>
            </dd>
          </div>
        )}
        <div className="row">
          <dt>Parsing</dt>
          <dd>
            {contextual ? 'Unverified' : chips.length ? (
              <>
                <span className="chips">
                  {chips.map((c, i) => {
                    const help = chipHelp(c);
                    const isOpen = activeChip === c;
                    return help ? (
                      <button
                        key={`${c}-${i}`}
                        type="button"
                        className={`chip chip-btn${isOpen ? ' active' : ''}`}
                        title={help}
                        aria-expanded={isOpen}
                        onClick={() => setActiveChip(isOpen ? null : c)}
                      >
                        {c}
                      </button>
                    ) : (
                      <span key={`${c}-${i}`} className="chip">
                        {c}
                      </span>
                    );
                  })}
                </span>
                {activeChip && chipHelp(activeChip) && (
                  <span className="help-note" role="note">
                    {chipHelp(activeChip)}
                  </span>
                )}
                {lxx && expandLxxParsing(lxx.parsing) && (
                  <span className="lxx-parse-expanded">{expandLxxParsing(lxx.parsing)}</span>
                )}
              </>
            ) : lxx ? (
              expandLxxParsing(lxx.parsing) || '—'
            ) : (
              '—'
            )}
          </dd>
        </div>
        {token.morphology?.extra?.morph && (
          <div className="row">
            <dt>Morph code</dt>
            <dd>
              <HelpTerm label={token.morphology.extra.morph} help={describeMorph(token)} mono />
            </dd>
          </div>
        )}
        {lxx && (
          <div className="row">
            <dt>Analysis</dt>
            <dd>
              {lxx.confidence === 'reviewed'
                ? 'Reviewed for Swete'
                : lxx.confidence === 'low'
                  ? 'Provisional best guess (unverified)'
                  : `OpenScriptorium (Rahlfs) · ${lxx.confidence} source confidence`}
            </dd>
          </div>
        )}
        <div className="row">
          <dt>Reference</dt>
          <dd>
            {contextual?.reference ?? (lxx?.chapterLabel === ''
              ? `${token.book} ${lxx.verseLabel}`
              : `${token.book} ${lxx?.chapterLabel ?? token.chapter}:${lxx?.verseLabel ?? token.verse}`)}
          </dd>
        </div>
      </dl>
      {ntMatch && <LxxNtSection key={ntMatch.strong} match={ntMatch} />}
      {lxx && lxxKey && <LxxWordStudySection key={lxxKey} lexicalKey={lxxKey} />}
      {!isLxx && <WordStudySection token={token} openStrongs={openStrongs} />}
      {!isLxx && token.language === 'grc' && token.strong && (
        <GntLxxSection key={token.strong} strong={token.strong} />
      )}
    </>
  );

  return mobile ? (
    // No dimming backdrop and pointer-events pass through above the sheet, so
    // the reader (and its clause highlight) stays visible and scrollable while
    // the detail is open. Closing is via the ✕, the grabber, or tapping a new
    // word — a scroll never closes it.
    <div className="sheet-backdrop detail-backdrop">
      <section className={expanded ? 'detail sheet expanded' : 'detail sheet'} role="dialog" aria-label="Word details" {...sheetProps}>
        <div className="detail-top">
          <div className="grabber" />
          {head}
        </div>
        {body}
      </section>
    </div>
  ) : (
    <aside className="detail side" aria-label="Word details">
      {head}
      {body}
    </aside>
  );
}
