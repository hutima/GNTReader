import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import { LXX_SOURCE } from '@/io/lxxBooks';
import { inlineLxxGlossForToken, lxxGlossForToken } from '@/io/lxxGlosses';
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
    expect(lxxGlossForToken(token({ bookNum: 2 }))).toBeUndefined();
    expect(lxxGlossForToken(token({ sourceId: 'other' }))).toBeUndefined();
    expect(lxxGlossForToken(token({ lxxAnnotation: { parsing: '', confidence: 'low', verseLabel: '1a' } }))).toBeUndefined();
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
    expect(container.querySelector('.grc')?.textContent?.trim()).toBe('beginning, 11 λόγοι.');
    fireEvent.click(screen.getByText('beginning'));
    expect(props.onSelect).toHaveBeenCalledWith(known);
    rerender(<VerseView {...props} verse={{ ...verse, tokens: [] }} />);
    expect(container.querySelector('.grc')).toHaveTextContent('ἀρχῇ, 11 λόγοι.');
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
    const { container, rerender } = render(<VerseView {...props} mode="original" />);
    expect(container.querySelector('.verse > .grc')?.textContent).toBe('θ[εὸς],');
    expect(screen.getByRole('button')).toHaveTextContent('θ[εὸς');
    rerender(<VerseView {...props} mode="both" />);
    expect(screen.getByRole('button').querySelectorAll('.under')).toHaveLength(1);
    expect(screen.getByRole('button')).toHaveTextContent('θ[εὸς');
    rerender(<VerseView {...props} mode="gloss" />);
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
      editionText: { label: '1a', text: 'ἀρχῇ, ἄγνωστον. καί', heading: 'Ἐν', display: 'ἀρχῇ, ἄγνωστον. καί' },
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
    expect(screen.queryByText('beginning')).not.toBeInTheDocument();
    rerender(<VerseView {...props} mode="both" />);
    expect(screen.getByText('beginning')).toHaveClass('under');
    expect(screen.getByText('ἀρχῇ')).toBeInTheDocument();
    expect(screen.getByText('ἄγνωστον')).toBeInTheDocument();
    expect(container.querySelectorAll('.under')).toHaveLength(1);
    rerender(<VerseView {...props} mode="gloss" />);
    expect(screen.queryByText('ἀρχῇ')).not.toBeInTheDocument();
    expect(container.textContent).toContain('beginning, ἄγνωστον. καί');
    fireEvent.click(screen.getByText('beginning'));
    expect(onSelect).toHaveBeenCalledWith(known);
    expect(container.querySelector('.token.selected')).toBeInTheDocument();
  });
});
