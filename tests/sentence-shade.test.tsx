import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { bookInfo } from '@/io/books';
import { greekXmlToChapters } from '@/io/lowfat';
import { VerseView } from '@/ui/VerseView';

const w = (verse: number, n: number, text: string) =>
  `<w ref="HEB 1:${verse}!${n}" xml:id="n${verse}${n}" after=" ">${text}</w>`;
const { verses } = greekXmlToChapters(
  `<book><sentence>${w(1, 1, 'α')}${w(2, 1, 'β')}</sentence><sentence>${w(2, 2, 'γ')}</sentence></book>`,
  { sourceId: 'test', book: bookInfo('gnt', 19)! },
)[0]!;

const view = (selected: string | null, syntaxOn = true) => (
  <>
    {verses.map((verse) => (
      <VerseView
        key={verse.id} verse={verse} mode="original" selectedId={selected} selectedClauseId={null}
        selectedSentence={verses.flatMap((v) => v.tokens).find((t) => t.id === selected)?.syntax?.sentence} syntaxOn={syntaxOn} vocabOn={false} holdToSelect
        knownLexemes={new Set()} knownParses={new Set()} onMark={vi.fn()} onSelect={vi.fn()}
      />
    ))}
  </>
);
const shaded = (root: HTMLElement) =>
  [...root.querySelectorAll('.clause')].map((el) => el.textContent?.trim());

describe('sentence shading', () => {
  it('shades the sentence across verses and stops inside a verse', () => {
    const { container, rerender } = render(view(null));
    expect(shaded(container)).toEqual([]);
    const word = container.querySelector('.token');
    rerender(view('n11'));
    expect(shaded(container)).toEqual(['α', 'β']);
    expect(container.querySelector('.token')).toBe(word); // not remounted
    expect(container.querySelector('.opens-clause')?.textContent).toBe('α');
    expect(container.querySelector('.closes-clause')?.textContent).toBe('β');
  });

  it('tints roles in the tapped clause only, and its subject in another clause', () => {
    const [verse] = greekXmlToChapters(
      `<book><sentence><wg><wg class="cl" rule="V-O"><w ref="HEB 1:1!1" xml:id="a1" class="verb" role="v" subjref="a4">α</w>`
      + `<w ref="HEB 1:1!2" xml:id="a2" role="o">β</w></wg><wg class="cl" rule="V-O"><w ref="HEB 1:1!3" xml:id="a3" role="v">γ</w>`
      + `<w ref="HEB 1:1!4" xml:id="a4" role="o">δ</w></wg></wg></sentence></book>`,
      { sourceId: 'test', book: bookInfo('gnt', 19)! },
    )[0]!.verses;
    const { container } = render(
      <VerseView
        verse={verse!} mode="original" selectedId="a1" selectedClauseId={null}
        selectedSentence={verse!.tokens[0]!.syntax!.sentence} syntaxOn vocabOn={false} holdToSelect
        knownLexemes={new Set()} knownParses={new Set()} onMark={vi.fn()} onSelect={vi.fn()}
      />,
    );
    expect([...container.querySelectorAll('.token[class*=syn-]')].map((el) => [el.textContent, /syn-\w+/.exec(el.className)?.[0]]))
      .toEqual([['α', 'syn-v'], ['β', 'syn-o'], ['δ', 'syn-s']]);
  });

  it('follows the syntax highlight setting', () => {
    expect(shaded(render(view('n11', false)).container)).toEqual([]);
  });
});
