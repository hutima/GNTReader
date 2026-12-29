import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ReadingToken, ReadingVerse } from '@/domain/schema';
import { VerseView } from '@/ui/VerseView';

describe('Hebrew gloss rendering', () => {
  const tokens: ReadingToken[] = [
    {
      id: 'h1', sourceId: 'wlc', testament: 'ot', language: 'hbo',
      book: 'Genesis', bookNum: 1, chapter: 1, verse: 1, wordIndex: 1, subIndex: 0,
      surface: 'בְּ', lemma: 'ב', pos: 'preposition', gloss: 'in', provenance: 'given',
    },
    {
      id: 'h2', sourceId: 'wlc', testament: 'ot', language: 'hbo',
      book: 'Genesis', bookNum: 1, chapter: 1, verse: 1, wordIndex: 1, subIndex: 1,
      surface: 'רֵאשִׁ֖ית', lemma: 'רֵאשִׁית', pos: 'noun', gloss: 'beginning', after: ' ', provenance: 'given',
    },
    {
      id: 'h3', sourceId: 'wlc', testament: 'ot', language: 'hbo',
      book: 'Genesis', bookNum: 1, chapter: 1, verse: 1, wordIndex: 2, subIndex: 0,
      surface: 'אֶת', lemma: 'אֵת', pos: 'particle', gloss: '[obj]', after: '־', provenance: 'given',
    },
    {
      id: 'h4', sourceId: 'wlc', testament: 'ot', language: 'hbo',
      book: 'Genesis', bookNum: 1, chapter: 1, verse: 1, wordIndex: 3, subIndex: 0,
      surface: 'הַ', lemma: 'ה', pos: 'article', gloss: 'the', provenance: 'given',
    },
    {
      id: 'h5', sourceId: 'wlc', testament: 'ot', language: 'hbo',
      book: 'Genesis', bookNum: 1, chapter: 1, verse: 1, wordIndex: 3, subIndex: 1,
      surface: 'שָּׁמַ֑יִם', lemma: 'שָׁמַיִם', pos: 'noun', gloss: 'heavens', after: ' ', provenance: 'given',
    },
  ];
  const verse: ReadingVerse = {
    testament: 'ot', language: 'hbo',
    book: 'Genesis', bookNum: 1, chapter: 1, verse: 1,
    id: 'wlc:Gen.1.1', ref: 'Gen 1:1', tokens,
  };

  it('separates Hebrew morpheme glosses with spaces and omits maqqef in gloss mode', () => {
    const { container, rerender } = render(
      <VerseView
        verse={verse}
        mode="gloss"
        selectedId={null}
        selectedClauseId={null}
        syntaxOn={false}
        vocabOn={false}
        holdToSelect={true}
        knownLexemes={new Set()}
        knownParses={new Set()}
        onMark={() => {}}
        onSelect={() => {}}
      />,
    );
    const verseEl = container.querySelector('.verse');
    expect(verseEl?.textContent).toContain('in beginning [obj] the heavens');
    expect(verseEl?.textContent).not.toContain('־');

    rerender(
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
        onMark={() => {}}
        onSelect={() => {}}
      />,
    );
    expect(verseEl?.textContent).toContain('בְּרֵאשִׁ֖ית אֶת־הַשָּׁמַ֑יִם');
    fireEvent.click(screen.getByText('רֵאשִׁ֖ית'));
  });
});
