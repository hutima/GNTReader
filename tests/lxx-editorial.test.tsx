import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import { stripLxxEditorialMarks, stripLxxEditorialText } from '@/ui/lxxEditorial';
import { VerseView } from '@/ui/VerseView';
import { contextLine } from '@/search/morphology';

describe('Swete editorial numbers', () => {
  it.each([
    ['(17)κυρίῳ', 'κυρίῳ'], ['(⁵)κατὰ', 'κατὰ'], ['(1⁶)καὶ', 'καὶ'], ['¹¹καὶ', 'καὶ'], ['8ἢ', 'ἢ'],
    ['⁽)καὶ', 'καὶ'], ['(⁽)καὶ', 'καὶ'], ['()τείχη', 'τείχη'], ['§(8)κρείσσων', 'κρείσσων'], ['§²⁵ὡς', 'ὡς'],
    ['(10)', ''], ['(17b-19)', ''], ['(??)', ''], ['()', ''], [')', ''], [')(⁵)κατὰ', 'κατὰ'], ['²', ''], ['17', ''], ['¶', ''],
    ['XIV', ''], ['XXIIIἐπέστρεψαν', 'ἐπέστρεψαν'], ['Vχρίσαι', 'χρίσαι'],
    ['οἶκον(64)πρὸς', 'οἶκον πρὸς'], ['Ἰακώβ,(26)καὶ', 'Ἰακώβ, καὶ'],
  ])('hides the number in %s', (chunk, shown) => {
    expect(stripLxxEditorialMarks(chunk)).toBe(shown);
  });

  it.each(['λόγος,', '(καὶ', 'εἴη)', 'ποιῆσαι(ἡμέρας,)', '[καὶ]', 'Χριστὸς', 'Ἰησοῦς·', 'Iδοὺ', 'Xριστὸς'])(
    'leaves %s alone', (chunk) => expect(stripLxxEditorialMarks(chunk)).toBe(chunk));

  it('cleans running text without doubling spaces', () => {
    expect(stripLxxEditorialText('XIX Καὶ (3) ἐγένετο ¶ (4)ὅτε')).toBe('Καὶ ἐγένετο ὅτε');
  });

  it('separates LXX words in search previews and keeps punctuation beside its word', () => {
    const tokens = ['καὶ', 'ἀπέθανεν'].map((surface, i): ReadingToken => ({
      id: `p${i}`, sourceId: 'first1kgreek-swete-tei', testament: 'ot', language: 'grc',
      book: 'Ruth', bookNum: 8, chapter: 1, verse: 3, wordIndex: i + 1, subIndex: 0, surface, lemma: surface,
      pos: 'noun', provenance: 'converted', lxxAnnotation: { parsing: '', confidence: 'high', verseLabel: '3' },
    }));
    const verse: ReadingVerse = {
      id: 'v', ref: 'Ruth 1:3', testament: 'ot', language: 'grc', book: 'Ruth', bookNum: 8, chapter: 1, verse: 3, tokens,
      editionText: { label: '3', text: 'καὶ ἀπέθανεν,', heading: '' },
    };
    expect(contextLine(verse, tokens[0]!)).toBe('καὶ ἀπέθανεν');
    const { container } = render(
      <VerseView verse={verse} mode="both" selectedId={null} selectedClauseId={null} syntaxOn={false} vocabOn={false}
        holdToSelect knownLexemes={new Set()} knownParses={new Set()} onMark={vi.fn()}
        onSelect={vi.fn()} />,
    );
    expect(container.querySelectorAll('.word-unit')[1]!.textContent).toMatch(/,$/u);
  });

  it('keeps the verse label and every word position', () => {
    const word = (wordIndex: number, surface: string): ReadingToken => ({
      id: `w${wordIndex}`, sourceId: 'first1kgreek-swete-tei', testament: 'ot', language: 'grc',
      book: 'Judith', bookNum: 18, chapter: 5, verse: 3, wordIndex, subIndex: 0, surface, lemma: surface,
      pos: 'noun', provenance: 'converted', lxxAnnotation: { parsing: '', confidence: 'high', verseLabel: '3' },
    });
    const last = word(4, 'πρὸς');
    const verse: ReadingVerse = {
      id: 'v', ref: 'Judith 5:3', testament: 'ot', language: 'grc', book: 'Judith', bookNum: 18, chapter: 5, verse: 3,
      tokens: [word(1, 'καὶ'), word(3, 'εἶπεν'), last],
      editionText: { label: '3', heading: '', text: '(3)καὶ (4) εἶπεν ⁵πρὸς' },
    };
    const onSelect = vi.fn();
    const { container } = render(
      <VerseView verse={verse} mode="original" selectedId={null} selectedClauseId={null} syntaxOn={false} vocabOn={false}
        holdToSelect knownLexemes={new Set()} knownParses={new Set()} onMark={vi.fn()} onSelect={onSelect} />,
    );
    expect(container.querySelector('.verse-num')).toHaveTextContent(/^3$/u);
    expect(container.querySelector('.verse')?.textContent).toBe('3καὶ εἶπεν πρὸς ');
    fireEvent.click(screen.getByText('πρὸς'));
    expect(onSelect).toHaveBeenCalledWith(last);
  });
});
