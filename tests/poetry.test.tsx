import { fireEvent, render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ReadingVerseSchema } from '@/domain/schema';
import { VerseView } from '@/ui/VerseView';
import { copyReaderSelection } from '@/ui/textSelection';

it('breaks before the second clause of Romans 3:11 and preserves verse navigation, taps, and copying', () => {
  const words = ['οὐκ', 'ἔστιν', 'ὁ', 'συνίων', 'οὐκ', 'ἔστιν', 'ὁ', 'ἐκζητῶν', 'τὸν', 'θεόν'];
  const ref = { testament: 'gnt', language: 'grc', book: 'Romans', bookNum: 6, chapter: 3, verse: 11 };
  const verse = ReadingVerseSchema.parse({
    ...ref,
    id: 'macula-greek-sblgnt-lowfat:Romans 3:11',
    ref: 'Romans 3:11',
    tokens: words.map((surface, index) => ({
      ...ref, id: String(index), sourceId: 'macula-greek-sblgnt-lowfat',
      sourceRef: `ROM 3:11!${index + 1}`, wordIndex: index + 1, surface,
      after: index === 3 ? ',' : index === 9 ? '·' : ' ',
    })),
  });
  const onSelect = vi.fn();
  const { container } = render(
    <div onCopy={copyReaderSelection}>
      <VerseView verse={verse} mode="original" selectedId={null} selectedClauseId={null}
        syntaxOn={false} vocabOn={false} holdToSelect={true} knownLexemes={new Set()}
        knownParses={new Set()} onMark={vi.fn()} onSelect={onSelect} />
    </div>,
  );
  const rendered = container.querySelector('#v-3-11')!;
  expect(rendered.firstElementChild).toHaveClass('poetry-break');
  expect(rendered.querySelectorAll('.verse-num')).toHaveLength(1);
  const lines = rendered.querySelectorAll('.poetry-line');
  expect(lines).toHaveLength(2);
  expect(lines[0]).toHaveClass('poetry-line-1');
  expect(lines[1]).toHaveClass('poetry-line-2');
  expect(lines[0].querySelectorAll('.token')).toHaveLength(4);
  expect(lines[1].querySelectorAll('.token')).toHaveLength(6);
  const continuation = lines[1].querySelector('.token')!;
  expect(continuation).toHaveTextContent('οὐκ');
  fireEvent.click(continuation);
  expect(onSelect).toHaveBeenCalledWith(verse.tokens[4]);

  const range = document.createRange();
  range.selectNodeContents(rendered);
  const selection = window.getSelection()!;
  selection.addRange(range);
  const setData = vi.fn();
  fireEvent.copy(rendered, { clipboardData: { setData } });
  selection.removeAllRanges();
  expect(setData).toHaveBeenCalledWith(
    'text/plain', 'οὐκ ἔστιν ὁ συνίων,\nοὐκ ἔστιν ὁ ἐκζητῶν τὸν θεόν·',
  );
});

it('keeps Hebrew word parts together and uses right-to-left poetry lines', () => {
  const ref = { testament: 'ot', language: 'hbo', book: 'Psalms', bookNum: 19, chapter: 1, verse: 1 };
  const verse = ReadingVerseSchema.parse({
    ...ref, id: 'macula-hebrew-wlc-lowfat:Psalms 1:1', ref: 'Psalms 1:1',
    tokens: [
      { surface: 'אַשְׁרֵי', wordIndex: 1, subIndex: 0 },
      { surface: 'הָ', wordIndex: 2, subIndex: 0 },
      { surface: 'אִישׁ', wordIndex: 2, subIndex: 1 },
      { surface: 'אֲשֶׁר', wordIndex: 3, subIndex: 0 },
      { surface: 'וּ', wordIndex: 8, subIndex: 0 },
      { surface: 'בְ', wordIndex: 8, subIndex: 1 },
      { surface: 'דֶרֶךְ', wordIndex: 8, subIndex: 2 },
    ].map((token, index) => ({
      ...ref, ...token, id: String(index), sourceId: 'macula-hebrew-wlc-lowfat',
      sourceRef: `PSA 1:1!${token.wordIndex}`,
    })),
  });
  const props = {
    verse, selectedId: null, selectedClauseId: null, syntaxOn: false, vocabOn: false,
    holdToSelect: true, knownLexemes: new Set<string>(), knownParses: new Set<string>(),
    onMark: vi.fn(), onSelect: vi.fn(),
  };
  const { container, rerender } = render(<VerseView {...props} mode="both" />);
  const lines = container.querySelectorAll('.poetry-line');
  expect(lines).toHaveLength(3);
  expect(lines[2].querySelectorAll('.token')).toHaveLength(3);
  expect(lines[0]).toHaveAttribute('dir', 'rtl');
  expect(lines[0].querySelectorAll('.token')).toHaveLength(3);
  expect(lines[1]).toHaveClass('poetry-line-2');
  rerender(<VerseView {...props} mode="gloss" />);
  expect(container.querySelector('.poetry-line')).toHaveAttribute('dir', 'ltr');
});

it('aligns Psalm poetry with Hebrew verses after the superscription', async () => {
  const { default: layout } = await import('@/ui/ot-poetry.json');
  expect(layout['PSA 3:1!1']).toBe(0);
  expect(layout['PSA 3:2!1']).toBe(1);
  expect(layout['PSA 51:3!1']).toBe(1);
});

it('keeps reviewed boundaries on the retained source words', async () => {
  const { default: greek } = await import('@/ui/gnt-poetry.json');
  const { default: hebrew } = await import('@/ui/ot-poetry.json');
  expect(greek['MAT 4:6!26']).toBe(1); // SBLGNT combines μήποτε.
  expect(greek['PHP 2:8!1']).toBe(2); // Appearance phrase belongs to 2:7.
  expect(greek['REV 21:4!24']).toBe(2); // SBLGNT omits the table's ὅτι.
  expect(hebrew['JOB 21:13!2']).toBe(1); // WLC retains the qere at index 2.
});
