import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGreekLexiconCache } from '@/io/greekLexicon';
import { clearHebrewLexiconCache } from '@/io/hebrewLexicon';
import { clearStrongsCache } from '@/io/strongs';
import { useAppStore } from '@/state/store';
import { StrongsPanel } from '@/ui/StrongsPanel';

const greekLexicon = {
  '3056': { l: 'λόγος', t: 'logos', g: 'word' },
  '5622': { l: 'ὠφέλεια', t: 'opheleia', g: 'benefit' },
  '1': { l: 'ἄλφα', t: 'alpha', g: 'alpha' },
};

const hebrewLexicon = {
  '1': { l: 'אָב', t: 'ab', g: 'father' },
  '2': { l: 'תָּו', t: 'tav', g: 'mark' },
  '3': { l: 'אֵם', t: 'em', g: 'mother' },
};

const combinedShared = {
  'nt:G3056': ['λόγος', [1, {}, ['word'], ['nt:G3056:noun|λόγος'], 'G3056', false], [], 'word'],
  'nt:G5622': ['ὠφέλεια', [1, {}, ['benefit'], ['nt:G5622:noun|ὠφέλεια'], 'G5622', false], [], 'benefit'],
  'nt:G1': ['ἄλφα', [1, {}, ['alpha'], ['nt:G1:noun|ἄλφα'], 'G0001', false], [], 'alpha'],
};

function railLetters(): string[] {
  const nav = screen.getByRole('navigation', { name: 'Jump to letter' });
  return [...nav.querySelectorAll('.alpha-btn')].map((node) => node.textContent ?? '');
}

/** Press a rail letter and return the text of the row scrolled into view. */
function jump(letter: string): string {
  const spy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
  fireEvent.click(screen.getByRole('button', { name: letter }));
  const target = spy.mock.contexts[0] as HTMLElement;
  spy.mockRestore();
  return target.textContent ?? '';
}

describe('Strong’s lexicon browser', () => {
  beforeEach(() => {
    clearStrongsCache();
    useAppStore.setState({
      testament: 'gnt',
      strongsQuery: '',
      panel: 'strongs',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => greekLexicon,
      })) as unknown as typeof fetch,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearStrongsCache();
  });

  it('browses the whole lexicon in Strong’s-number order when search is blank', async () => {
    render(<StrongsPanel />);

    await screen.findByText('G1');
    const refs = [...document.querySelectorAll('.strongs-hit .hit-ref')].map(
      (node) => node.textContent,
    );
    expect(refs).toEqual(['G1', 'G3056', 'G5622']);
    expect(railLetters()).toEqual(['Α', 'Λ', 'Ω']);
    expect(screen.getByText(/3 entries · Strong’s number order/)).toBeInTheDocument();
  });

  it('keeps the existing ranked search behavior once a query is entered', async () => {
    render(<StrongsPanel />);

    const search = await screen.findByRole('searchbox');
    fireEvent.change(search, { target: { value: 'logos' } });

    await waitFor(() => {
      const refs = [...document.querySelectorAll('.strongs-hit .hit-ref')].map(
        (node) => node.textContent,
      );
      expect(refs).toEqual(['G3056']);
    });
    expect(screen.queryByRole('navigation', { name: 'Jump to letter' })).not.toBeInTheDocument();
    expect(screen.getByText(/1 search match/)).toBeInTheDocument();
  });

  it('jumps to the first entry of a letter, in Greek and Hebrew', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => (String(input).includes('hebrew') || String(input).includes('hbo')
        ? hebrewLexicon
        : greekLexicon),
    })) as unknown as typeof fetch);
    render(<StrongsPanel />);
    await screen.findByText('G1');
    expect(jump('Ω')).toContain('G5622');
    expect(screen.getByRole('button', { name: 'Occurrences of λόγος' })).toHaveTextContent('»');

    fireEvent.click(screen.getByRole('tab', { name: 'Hebrew' }));
    await screen.findByText('H1');
    expect(railLetters()).toEqual(['א', 'ת']);
    expect(jump('א')).toContain('H1');
    expect(jump('ת')).toContain('H2');
  });

  it('opens a word with its books from a Strong’s row, Greek and Hebrew', async () => {
    clearGreekLexiconCache();
    clearHebrewLexiconCache();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => {
        const url = String(input);
        if (url.includes('hebrew-lexicon')) return { 1: { 1: [2, [[2, 24], [4, 20]]] } };
        if (url.includes('greek-lexicon-v1-shared')) return { 'nt:G3056': ['λόγος', [1, { 4: [1, [[1, 1]]] }, ['word'], ['nt:G3056:noun|λόγος'], 'G3056', false], [], 'word'] };
        if (url.includes('greek-lexicon')) return {};
        return url.includes('hebrew') ? hebrewLexicon : greekLexicon;
      },
    })) as unknown as typeof fetch);
    render(<StrongsPanel />);
    fireEvent.click(await screen.findByText('G3056'));
    expect(await screen.findByRole('dialog', { name: 'λόγος' })).toHaveTextContent('New Testament (1)John (1)1:1');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    // A number that the texts do not use still shows its definition.
    fireEvent.click(screen.getByText('G5622'));
    expect(await screen.findByRole('dialog', { name: 'ὠφέλεια' })).toHaveTextContent('benefit');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('tab', { name: 'Hebrew' }));
    fireEvent.click(await screen.findByText('H1'));
    const father = await screen.findByRole('dialog', { name: 'אָב' });
    await waitFor(() => expect(father).toHaveTextContent('Old Testament (Hebrew) (2)Genesis (2)2:244:20'));
    clearGreekLexiconCache();
    clearHebrewLexiconCache();
  });

  it('offers every letter in the LXX + NT list, but not during a search', async () => {
    clearGreekLexiconCache();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => ({
      ok: true,
      json: async () => {
        const url = String(input);
        if (url.includes('greek-lexicon-v1-shared')) return combinedShared;
        return url.includes('greek-lexicon') ? {} : greekLexicon;
      },
    })) as unknown as typeof fetch);
    render(<StrongsPanel />);
    fireEvent.click(screen.getByRole('button', { name: 'LXX + NT' }));

    await screen.findByText('3 entries');
    expect(railLetters()).toEqual(['Α', 'Λ', 'Ω']);
    expect(jump('Ω')).toContain('ὠφέλεια');

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'λόγος' } });
    await screen.findByText('1 entry');
    expect(screen.queryByRole('navigation', { name: 'Jump to letter' })).not.toBeInTheDocument();
    clearGreekLexiconCache();
  });
});
