import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ReadingToken } from '@/domain/schema';
import { useAppStore } from '@/state/store';
import { DetailPanel } from '@/ui/DetailPanel';

const base: ReadingToken = {
  id: 't', sourceId: 'test', testament: 'gnt', language: 'grc', book: 'John', bookNum: 4,
  chapter: 1, verse: 1, wordIndex: 1, subIndex: 0, surface: 'ἀπέθανεν', provenance: 'given',
};

function heading(token: ReadingToken): HTMLElement {
  act(() => useAppStore.getState().selectToken(token));
  const { container } = render(<DetailPanel />);
  return container.querySelector<HTMLElement>('.detail-surface')!;
}

afterEach(() => {
  act(() => useAppStore.getState().selectToken(null));
});

describe('word detail heading', () => {
  it('pairs a Greek word with its own transliteration', () => {
    const el = heading(base);
    expect(el.textContent).toBe('ἀπέθανεν — apethanen');
    expect(el.querySelector('[lang="grc-Latn"]')?.textContent).toBe('apethanen');
  });

  it('uses the source transliteration for Hebrew', () => {
    const el = heading({ ...base, language: 'hbo', surface: 'בָּרָא', transliteration: 'bārāʾ' });
    expect(el.textContent).toBe('בָּרָא — bārāʾ');
    expect(el.querySelector('[lang="hbo-Latn"]')).not.toBeNull();
  });

  it('names whom a pronoun refers to', () => {
    const refersTo = [{ text: 'Παῦλος', gloss: 'Paul', ref: '1:1' }, { text: 'Σιλᾶς', ref: '1:1' }];
    const row = heading({ ...base, surface: 'ἡμεῖς', refersTo }).closest('.detail, body')!;
    expect(row.textContent).toContain('Refers toΠαῦλος “Paul” 1:1; Σιλᾶς 1:1');
  });

  it('shows a Hebrew word alone when the source has none', () => {
    expect(heading({ ...base, language: 'hbo', surface: 'בָּרָא' }).textContent).toBe('בָּרָא');
  });
});
