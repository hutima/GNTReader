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
