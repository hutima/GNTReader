import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { bookInfo } from '@/io/books';
import { greekXmlToChapters } from '@/io/lowfat';
import { verbFormClass } from '@/ui/syntax';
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

  it('marks the verbs of the other clauses by their form', () => {
    const verb = (n: number, mood: string) =>
      `<wg class="cl" rule="V"><w ref="HEB 1:1!${n}" xml:id="f${n}" class="verb" role="v" mood="${mood}">${mood}</w></wg>`;
    const [verse] = greekXmlToChapters(
      `<book><sentence><wg>${['indicative', 'indicative', 'participle', 'infinitive', 'subjunctive', 'imperative'].map((m, i) => verb(i + 1, m)).join('')}</wg></sentence></book>`,
      { sourceId: 'test', book: bookInfo('gnt', 19)! },
    )[0]!.verses;
    const show = (syntaxOn: boolean) => render(
      <VerseView
        verse={verse!} mode="original" selectedId="f1" selectedClauseId={null}
        selectedSentence={verse!.tokens[0]!.syntax!.sentence} syntaxOn={syntaxOn} vocabOn={false} holdToSelect
        knownLexemes={new Set()} knownParses={new Set()} onMark={vi.fn()} onSelect={vi.fn()}
      />,
    ).container;
    const root = show(true);
    expect([...root.querySelectorAll('.finite-verb')].map((el) => el.textContent)).toEqual(['indicative', 'subjunctive', 'imperative']);
    expect([...root.querySelectorAll('.participle-verb, .infinitive-verb')].map((el) => el.textContent)).toEqual(['participle', 'infinitive']);
    expect(root.querySelector('.syn-v')?.textContent).toBe('indicative'); // the tapped clause keeps its roles
    expect(show(false).querySelector('.finite-verb')).toBeNull();
  });

  it('underlines the participles and infinitives of the tapped clause over their role', () => {
    const word = (n: number, mood: string) => `<w ref="HEB 1:1!${n}" xml:id="g${n}" class="verb" role="v" mood="${mood}">${mood}</w>`;
    const [verse] = greekXmlToChapters(
      `<book><sentence><wg class="cl" rule="V">${['participle', 'infinitive', 'indicative'].map((m, i) => word(i + 1, m)).join('')}</wg></sentence></book>`,
      { sourceId: 'test', book: bookInfo('gnt', 19)! },
    )[0]!.verses;
    const { container } = render(
      <VerseView
        verse={verse!} mode="original" selectedId="g1" selectedClauseId={null}
        selectedSentence={verse!.tokens[0]!.syntax!.sentence} syntaxOn vocabOn={false} holdToSelect
        knownLexemes={new Set()} knownParses={new Set()} onMark={vi.fn()} onSelect={vi.fn()}
      />,
    );
    const marks = [...container.querySelectorAll('.token')].map((el) => el.className.match(/syn-\w+|[a-z]+-verb/g));
    expect(marks).toEqual([['syn-v', 'participle-verb'], ['syn-v', 'infinitive-verb'], ['syn-v']]);
  });

  it('knows verb forms in the Septuagint by their parsing, and marks none in Hebrew', () => {
    const token = verses[0]!.tokens[0]!;
    expect(verbFormClass({ ...token, language: 'hbo', morphology: { mood: 'indicative' } })).toBeUndefined();
    const lxx = (parsing: string) =>
      verbFormClass({ ...token, morphology: undefined, lxxAnnotation: { parsing, confidence: 'high', verseLabel: '1' } });
    expect(['aor act ind 3rd sg', 'pres act imperat 2nd sg', 'aor act inf', 'pres act ptc nom sg masc', ''].map(lxx))
      .toEqual(['finite-verb', 'finite-verb', 'infinitive-verb', 'participle-verb', undefined]);
  });

  it('outlines what the tapped pronoun refers to, in any sentence, beside its other marks', () => {
    const draw = (syntaxOn: boolean) => render(<>{verses.map((verse) => (
      <VerseView
        key={verse.id} verse={verse} mode="original" selectedId="n22" selectedClauseId={null}
        selectedRefersTo={[{ word: 'n11', text: 'α', ref: '1:1' }, { text: 'β', ref: '1:2' }]} syntaxOn={syntaxOn} vocabOn={false} holdToSelect
        knownLexemes={new Set()} knownParses={new Set()} onMark={vi.fn()} onSelect={vi.fn()}
      />
    ))}</>).container;
    expect([...draw(true).querySelectorAll('.antecedent')].map((el) => el.textContent?.trim())).toEqual(['α']);
    expect(draw(false).querySelector('.antecedent')).toBeNull();
  });

  it('follows the syntax highlight setting', () => {
    expect(shaded(render(view('n11', false)).container)).toEqual([]);
  });
});
