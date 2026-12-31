import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import { LXX_SOURCE } from '@/io/lxxBooks';
import { lxxContextTokens } from '@/io/lxxContextGlosses';
import {
  inlineLxxGlossForToken, inlineLxxProvisionalGlossForToken,
  lxxGlossForToken, lxxGlossSource, lxxProvisionalGlossForToken,
  transliterateGreekProperNoun,
} from '@/io/lxxGlosses';
import { VerseView } from '@/ui/VerseView';

function token(overrides: Partial<ReadingToken> = {}): ReadingToken {
  return {
    id: 'one', sourceId: LXX_SOURCE, testament: 'ot', language: 'grc',
    book: 'Genesis', bookNum: 1, chapter: 1, verse: 1, wordIndex: 1,
    subIndex: 0, surface: 'ἀρχῇ', lemma: 'ἀρχή', pos: 'noun',
    provenance: 'converted', lxxAnnotation: { parsing: 'fem dat sg', confidence: 'high', verseLabel: '1a' },
    ...overrides,
  };
}

describe('Swete dictionary glosses', () => {
  it('resolves the exact accented lemma and POS for all three pilot books', () => {
    expect(lxxGlossForToken(token())).toBe('beginning');
    expect(lxxGlossForToken(token({ lemma: 'ἀρχή' }))).toBe('beginning');
    expect(lxxGlossForToken(token({ bookNum: 19, lemma: 'μακάριος', pos: 'adjective' }))).toBe('blessed');
    expect(lxxGlossForToken(token({ bookNum: 24, lemma: 'λόγος' }))).toBe('word');
    expect(lxxGlossForToken(token({ lemma: 'ποιέω', pos: 'participle' }))).toBe('to do/make');
    expect(lxxGlossForToken(token({ pos: 'verb' }))).toBeUndefined();
    expect(lxxGlossForToken(token({ lemma: 'αρχη' }))).toBeUndefined();
    expect(lxxGlossForToken(token({ bookNum: 2 }))).toBe('beginning');
    expect(lxxGlossForToken(token({ bookNum: 999 }))).toBeUndefined();
    expect(lxxGlossForToken(token({ sourceId: 'other' }))).toBeUndefined();
    expect(lxxGlossForToken(token({ lxxAnnotation: { parsing: '', confidence: 'low', verseLabel: '1a' } }))).toBeUndefined();
    expect(lxxProvisionalGlossForToken(token({ lxxAnnotation: { parsing: '', confidence: 'low', verseLabel: '1a' } }))).toBe('beginning');
    expect(inlineLxxProvisionalGlossForToken(token({ lxxAnnotation: { parsing: '', confidence: 'low', verseLabel: '1a' } }))).toBe('beginning');
    expect(lxxProvisionalGlossForToken(token())).toBeUndefined();
    expect(lxxGlossSource('noun|ἀρχή')).toBe('tbesg');
    expect(lxxGlossSource('verb|πορεύομαι')).toBe('editorial');
    expect(lxxGlossSource('noun|ἄγνωστον-missing-key')).toBeUndefined();
    expect(transliterateGreekProperNoun('Ἱεροσόλυμα')).toBe('Hierosolyma');
    expect(transliterateGreekProperNoun('Χερουβίμ')).toBe('Cheroubim');
    expect(lxxGlossForToken(token({ lemma: 'Ζαβουλών-unlisted', pos: 'propernoun' }))).toBe('Zaboulon-unlisted');
  });

  it('shows one inline gloss while keeping the dictionary senses', () => {
    const article = token({ lemma: 'ὁ', surface: 'τὸν', pos: 'article' });
    expect(lxxGlossForToken(article)).toBe('the/this/who');
    expect(inlineLxxGlossForToken(article)).toBe('the');
    expect(inlineLxxGlossForToken(token({ lemma: 'ἐν', pos: 'preposition' }))).toBe('in');
    expect(inlineLxxGlossForToken(token({ lemma: 'εὐλογέω', pos: 'verb' }))).toBe('to bless');
    expect(lxxGlossForToken(token({ lemma: 'πορεύομαι', pos: 'verb' }))).toBe('to go');
    expect(lxxGlossForToken(token({ lemma: 'τίς', pos: 'pronoun' }))).toBe('who?');
    expect(lxxGlossForToken(token({ lemma: 'τις', pos: 'pronoun' }))).toBe('someone');
  });

  it.each(['⁸', '8', '8 '])('renders one native label for an embedded %s', (marker) => {
    const known = token({ wordIndex: marker.endsWith(' ') ? 2 : 1, verse: 8 });
    const verse: ReadingVerse = {
      id: 'eight', ref: 'Genesis 1:8', testament: 'ot', language: 'grc',
      book: 'Genesis', bookNum: 1, chapter: 1, verse: 8, tokens: [known],
      editionText: { label: '8', heading: '', text: marker + 'ἀρχῇ, 11 λόγοι.' },
    };
    const props = {
      selectedId: null, selectedClauseId: null, syntaxOn: false, vocabOn: false,
      holdToSelect: true, knownLexemes: new Set<string>(), knownParses: new Set<string>(),
      onMark: vi.fn(), onSelect: vi.fn(), mode: 'gloss' as const,
    };
    const { container, rerender } = render(<VerseView {...props} verse={verse} />);
    expect(container.querySelector('.verse-num')).toHaveTextContent(/^8$/u);
    expect(container.querySelector('.grc')?.textContent?.trim()).toBe('in beginning, λόγοι.');
    fireEvent.click(screen.getByText('in beginning'));
    expect(props.onSelect).toHaveBeenCalledWith(known);
    rerender(<VerseView {...props} verse={{ ...verse, tokens: [] }} />);
    expect(container.querySelector('.grc')).toHaveTextContent('ἀρχῇ, λόγοι.');
  });

  it.each([
    ['freshly parsed', false],
    ['saved by an older version, with `display`', true],
  ])('shows a contextual gloss on an unparsed word (%s) and withholds it when the shown verse changes', (_case, older) => {
    const text = 'ὁ δὲ κατοιόμενος καταφρονητής· οὐδὲν μὴ περάνῃ· ὃς ἐπλάτυνεν καθὼς ᾅδης τὴν ψυχὴν αὐτοῦ, καὶ οὗτος ὡς θάνατος οὐκ ἐμπιπλάμενος, καὶ ἐπισυνάξει ἐπʼ αὐτὸν πάντα τὰ ἔθνη, καὶ εἰσδέξεται πρὸς αὐτὸν πάντας τοὺς λαούς.';
    const scan = text.slice(2).replace('πρὸς αὐτὸν', 'ἐπὶ αὐτὸν');
    const verse: ReadingVerse = {
      id: 'hab', ref: 'Habakkuk 2:5', testament: 'ot', language: 'grc',
      book: 'Habakkuk', bookNum: 35, chapter: 2, verse: 5, tokens: [],
      editionText: older
        ? { label: '5', text: scan, heading: '', display: text }
        : { label: '5', text, heading: '' },
    };
    const onSelect = vi.fn();
    const props = {
      selectedId: null, selectedClauseId: null, syntaxOn: false, vocabOn: false,
      holdToSelect: false, knownLexemes: new Set<string>(), knownParses: new Set<string>(),
      onMark: vi.fn(), onSelect, mode: 'both' as const,
    };
    const { container, rerender } = render(<VerseView {...props} verse={verse} />);
    const shown = container.querySelector('.verse > .grc')!.cloneNode(true) as Element;
    shown.querySelectorAll('.under').forEach((gloss) => gloss.remove());
    expect(shown.textContent?.trim()).toBe(text);
    expect(lxxContextTokens(verse, text).map(word => word.surface)).toEqual(['κατοιόμενος']);
    fireEvent.click(screen.getByText('arrogant'));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({
      surface: 'κατοιόμενος', lxxContextGloss: { gloss: 'arrogant', source: 'brenton', sourceReference: 'Habakkuk 2:5', reference: 'Habakkuk 2:5' },
    }));
    expect(onSelect.mock.calls[0]![0].lemma).toBeUndefined();
    expect(onSelect.mock.calls[0]![0].lxxAnnotation).toBeUndefined();
    rerender(<VerseView {...props} verse={{ ...verse, editionText: { ...verse.editionText!, [older ? 'display' : 'text']: text + '!' } }} />);
    expect(screen.queryByText('arrogant')).not.toBeInTheDocument();
  });

  it('exposes an Open LXX contextual gloss at the reviewed word and text fingerprint', () => {
    const text = 'καὶ ἰδοὺ πᾶσα ἡ γῆ ἐναντίον σου· διαχωρίσθητι ἀπ’ ἐμοῦ. εἰ σὺ εἰς ἀριστερά, ἐγὼ εἰς δεξιά· εἰ δὲ σὺ εἰς δεξιά, ἐγὼ εἰς ἀριστερά.';
    const verse: ReadingVerse = {
      id: 'gen', ref: 'Genesis 13:9', testament: 'ot', language: 'grc',
      book: 'Genesis', bookNum: 1, chapter: 13, verse: 9, tokens: [],
      editionText: { label: '9', text, heading: '' },
    };
    expect(lxxContextTokens(verse, text)).toEqual([expect.objectContaining({
      surface: 'διαχωρίσθητι', wordIndex: 8,
      lxxContextGloss: { gloss: 'separate', source: 'openlxx', sourceReference: 'Genesis 13:9', reference: 'Genesis 13:9' },
    })]);
    expect(lxxContextTokens(verse, text)[0]?.lxxAnnotation).toBeUndefined();
    expect(lxxContextTokens(verse, text.replace('ἐμοῦ', 'ἐμοὺ'))).toEqual([]);
  });

  it('keeps brackets within one tap target and glosses the restored word once', () => {
    const restored = token({ surface: 'θεὸς', lemma: 'θεός' });
    const verse: ReadingVerse = {
      id: 'verse', ref: 'Genesis 1:22', testament: 'ot', language: 'grc',
      book: 'Genesis', bookNum: 1, chapter: 1, verse: 22, tokens: [restored],
      editionText: { label: '22', text: 'θ[εὸς],', heading: '' },
    };
    const props = {
      verse, selectedId: null, selectedClauseId: null, syntaxOn: false, vocabOn: false,
      holdToSelect: false, knownLexemes: new Set<string>(), knownParses: new Set<string>(),
      onMark: vi.fn(), onSelect: vi.fn(),
    };
    const { container, rerender } = render(<VerseView {...props} lxxBrackets mode="original" />);
    expect(container.querySelector('.verse > .grc')?.textContent).toBe('θ[εὸς],');
    expect(screen.getByRole('button')).toHaveTextContent('θ[εὸς');
    rerender(<VerseView {...props} lxxBrackets mode="both" />);
    expect(screen.getByRole('button').querySelectorAll('.under')).toHaveLength(1);
    expect(screen.getByRole('button')).toHaveTextContent('θ[εὸς');
    rerender(<VerseView {...props} lxxBrackets mode="gloss" />);
    const target = screen.getByRole('button');
    expect(target.querySelectorAll('.token-gloss')).toHaveLength(1);
    fireEvent.click(target);
    expect(props.onSelect).toHaveBeenCalledWith(restored);
  });

  it('keeps native labels, punctuation and unglossed Greek in all display modes', () => {
    const known = token();
    const missing = token({ id: 'two', wordIndex: 2, lemma: 'ἄγνωστον-test', surface: 'ἄγνωστον' });
    const verse: ReadingVerse = {
      id: 'verse', ref: 'Genesis 1:1a', testament: 'ot', language: 'grc',
      book: 'Genesis', bookNum: 1, chapter: 1, verse: 1, tokens: [known, missing],
      editionText: { label: '1a', text: 'ἀρχῇ, ἄγνωστον. καί', heading: 'Ἐν' },
    };
    const onSelect = vi.fn();
    const props = {
      verse, selectedId: 'one', selectedClauseId: null, syntaxOn: false, vocabOn: false,
      holdToSelect: true, knownLexemes: new Set<string>(), knownParses: new Set<string>(),
      onMark: vi.fn(), onSelect,
    };
    const { container, rerender } = render(<VerseView {...props} mode="original" />);
    expect(container.querySelector('.verse')?.id).toBe('v-1-1a');
    expect(screen.getByText('1a')).toBeInTheDocument();
    expect(container.textContent).toContain('ἀρχῇ, ἄγνωστον. καί');
    expect(screen.queryByText('in beginning')).not.toBeInTheDocument();
    rerender(<VerseView {...props} mode="both" />);
    expect(screen.getByText('in beginning')).toHaveClass('under');
    expect(screen.getByText('ἀρχῇ')).toBeInTheDocument();
    expect(screen.getByText('ἄγνωστον')).toBeInTheDocument();
    expect(container.querySelectorAll('.under')).toHaveLength(1);
    rerender(<VerseView {...props} mode="gloss" />);
    expect(screen.queryByText('ἀρχῇ')).not.toBeInTheDocument();
    expect(container.textContent).toContain('in beginning, ἄγνωστον. καί');
    fireEvent.click(screen.getByText('in beginning'));
    expect(onSelect).toHaveBeenCalledWith(known);
    expect(container.querySelector('.token.selected')).toBeInTheDocument();
  });

  it('strips stray pilcrow and section symbols from LXX display without shifting token indices', () => {
    const first = token({ id: 'w1', wordIndex: 1, surface: 'ἀρχῇ', lemma: 'ἀρχή' });
    const third = token({ id: 'w3', wordIndex: 3, surface: 'λόγος', lemma: 'λόγος' });
    const verse: ReadingVerse = {
      id: 'marks', ref: 'Genesis 1:5', testament: 'ot', language: 'grc',
      book: 'Genesis', bookNum: 1, chapter: 1, verse: 5, tokens: [first, third],
      editionText: { label: '5', text: '§ἀρχῇ ¶ λόγος.¶', heading: '§Heading ¶' },
    };
    const { container } = render(
      <VerseView
        verse={verse}
        mode="original"
        selectedId={null}
        selectedClauseId={null}
        syntaxOn={false}
        vocabOn={false}
        holdToSelect={true}
        knownLexemes={new Set()}
        knownParses={new Set()}
        onMark={vi.fn()}
        onSelect={vi.fn()}
      />,
    );
    expect(container.querySelector('.lxx-heading')?.textContent).toBe('Heading');
    expect(container.querySelector('.verse > .grc:not(.lxx-heading)')?.textContent).toBe('ἀρχῇ λόγος.');
  });

  it('renders Swete brackets as italics by default (including unclosed/cross-verse spans) and transliterates untagged mid-sentence proper nouns', () => {
    const first = token({ id: 'w1', wordIndex: 1, surface: 'καὶ', lemma: 'καί', pos: 'conjunction' });
    const verse: ReadingVerse = {
      id: 'italics', ref: '1 Kingdoms 1:3', testament: 'ot', language: 'grc',
      book: '1 Kingdoms', bookNum: 9, chapter: 1, verse: 3, tokens: [first],
      editionText: { label: '3', text: 'καὶ Ἤλει ῾Οφνεὶ θ[εὸς', heading: '' },
    };
    const { container } = render(
      <VerseView
        verse={verse}
        mode="both"
        selectedId={null}
        selectedClauseId={null}
        syntaxOn={false}
        vocabOn={false}
        holdToSelect={true}
        knownLexemes={new Set()}
        knownParses={new Set()}
        onMark={vi.fn()}
        onSelect={vi.fn()}
      />,
    );
    expect(container.querySelector('em.lxx-restored')?.textContent).toBe('εὸς');
    expect(container.textContent).not.toContain('[');
    expect(screen.getByText('Elei')).toBeInTheDocument();
    expect(screen.getByText('Hophnei')).toBeInTheDocument();
  });
});
