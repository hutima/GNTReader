import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGreekLexiconCache } from '@/io/greekLexicon';
import { clearHebrewLexiconCache } from '@/io/hebrewLexicon';
import { clearRootsCache } from '@/io/roots';
import { clearStrongsCache } from '@/io/strongs';
import { useAppStore } from '@/state/store';
import { SearchPanel } from '@/ui/SearchPanel';

const SHARED_SHARD = {
  'nt:G746': [
    'ἀρχή',
    [55, { 1: [55, [[19, 4]]] }, ['beginning'], ['nt:G746:noun|ἀρχή'], 'G0746', false],
    [['lxx:noun|ἀρχή', 'ἀρχή', 'matched', ['beginning'], { '001': [12, [[1, '1', '1']]] }]],
    'beginning',
  ],
};
const LXX_SHARD = {
  'lxx:adjective|ἀκατασκεύαστοσ': [
    'ἀκατασκεύαστος',
    null,
    [['lxx:adjective|ἀκατασκεύαστοσ', 'ἀκατασκεύαστος', 'unmatched', ['unformed'], { '001': [2, [[1, '1', '2']]] }]],
    'unformed',
  ],
  'lxx:noun|ἀρχή': [
    'ἀρχή',
    null,
    [['lxx:noun|ἀρχή', 'ἀρχή', 'unmatched', ['beginning'], { '001': [2, [[1, '1', '1']]] }]],
    'beginning',
  ],
};
const HEBREW_STRONGS = {
  '430': { l: 'אֱלֹהִים', t: 'elohim', g: 'God' },
  '1254': { l: 'בָּרָא', t: 'bara', g: 'to create' },
  '7791': { l: 'שׁוּר', t: 'shur', g: 'a wall' },
  '7792': { l: 'שׁוּר', t: 'shur', g: 'a wall' },
};

const HEBREW_BOOKS = {
  '7791': { '1': [4, [[49, 22], [49, 23], [49, 24]]] },
  '7792': { '1': [1, [[50, 1]]] },
};

beforeEach(() => {
  clearRootsCache();
  useAppStore.setState({ wordFamilies: false });
  clearHebrewLexiconCache();
  clearGreekLexiconCache();
  clearStrongsCache();
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost/');
    if (url.pathname.endsWith('greek-lexicon-v1-shared.json')) {
      return { ok: true, status: 200, json: async () => SHARED_SHARD } as unknown as Response;
    }
    if (url.pathname.endsWith('greek-lexicon-v1-nt.json')) {
      return { ok: true, status: 200, json: async () => ({}) } as unknown as Response;
    }
    if (url.pathname.endsWith('greek-lexicon-v1-lxx.json')) {
      return { ok: true, status: 200, json: async () => LXX_SHARD } as unknown as Response;
    }
    if (url.pathname.endsWith('roots-v1.json')) {
      return { ok: true, status: 200, json: async () => ({ grc: [], hbo: [['שור', ['7791', '7792'], [], [[1], []]]] }) } as unknown as Response;
    }
    if (url.pathname.endsWith('hebrew-lexicon-v1.json')) {
      return { ok: true, status: 200, json: async () => HEBREW_BOOKS } as unknown as Response;
    }
    if (url.pathname.endsWith('lexicon/strongs-hebrew.json')) {
      return { ok: true, status: 200, json: async () => HEBREW_STRONGS } as unknown as Response;
    }
    return { ok: false, status: 404 } as Response;
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearGreekLexiconCache();
  clearStrongsCache();
});

describe('SearchPanel modes and scopes', () => {
  it('fills in and runs a search that a dictionary entry asks for, even from the Hebrew text', async () => {
    useAppStore.setState({ testament: 'ot', edition: 'hebrew', bookNum: 1, chapter: 1, panel: 'search' });
    useAppStore.getState().openSearch(
      { text: 'λόγος', field: 'lemma', lexemes: ['nt:G3056:noun|λόγοσ'], lexemeBooks: ['gnt:4'] }, 'gnt:4');
    render(<SearchPanel />);
    expect(screen.getByLabelText('Text')).toHaveValue('λόγος');
    expect(screen.getByLabelText('Book to search')).toHaveValue('gnt:4');
    expect(screen.getByRole('tab', { name: 'Greek' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText(/^\d+ results?/)).toBeInTheDocument();
    expect(useAppStore.getState().searchPrefill).toBeNull();
    // Editing the word goes back to a plain search.
    await userEvent.type(screen.getByLabelText('Text'), 'α');
    expect(screen.queryByText(/Searching merged entry/)).not.toBeInTheDocument();
  });

  it('opens the dictionary from a button above the first field', async () => {
    useAppStore.setState({ testament: 'gnt', edition: 'hebrew', bookNum: 4, chapter: 1, panel: 'search' });
    render(<SearchPanel />);
    const button = screen.getByRole('button', { name: 'Open dictionary' });
    const field = screen.getByLabelText('Text');
    expect(button.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(button);
    expect(useAppStore.getState().panel).toBe('strongs');
  });

  it('shows Selected book + dropdown, All OT, All NT, and All Greek OT/NT scopes in Greek and supports By lexeme original & English views', async () => {
    useAppStore.setState({ testament: 'gnt', edition: 'hebrew', bookNum: 4, chapter: 1 });
    const user = userEvent.setup();
    render(<SearchPanel />);

    const scopeBar = screen.getByRole('tablist', { name: 'Scope' });
    expect(within(scopeBar).queryByRole('tab', { name: 'John 1' })).not.toBeInTheDocument();
    expect(within(scopeBar).getByRole('tab', { name: 'Selected book' })).toHaveAttribute('aria-selected', 'true');
    expect(within(scopeBar).getByRole('tab', { name: 'All OT' })).toBeInTheDocument();
    expect(within(scopeBar).getByRole('tab', { name: 'All NT' })).toBeInTheDocument();
    expect(within(scopeBar).getByRole('tab', { name: 'All Greek OT/NT' })).toBeInTheDocument();

    const bookSelect = screen.getByLabelText('Book to search') as HTMLSelectElement;
    expect(bookSelect.value).toBe('gnt:4');
    // Can target an LXX book while currently reading NT
    await user.selectOptions(bookSelect, 'lxx:2');
    expect(bookSelect.value).toBe('lxx:2');

    await user.click(within(scopeBar).getByRole('tab', { name: 'All Greek OT/NT' }));
    expect(screen.getByText(/Download all books to cache/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'By lexeme' }));
    await screen.findByText(/2 lexemes/);

    // The word's window chooses where to search, so this list has no scope of its own.
    expect(screen.queryByRole('tablist', { name: 'Scope' })).not.toBeInTheDocument();

    const list = screen.getByRole('list');
    expect(list).toHaveTextContent('G746 - ἀρχή - beginning');
    expect(list).toHaveTextContent('ἀκατασκεύαστος - unformed');

    // Left A-Z / A-Ω scroller is present
    const scroller = screen.getByRole('navigation', { name: 'Jump to letter' });
    expect(within(scroller).getByRole('button', { name: 'Α' })).toBeInTheDocument();

    // Strong's words only checkbox filters out non-Strong's LXX-only lexemes
    await user.click(screen.getByLabelText('Strong’s words only'));
    expect(list).toHaveTextContent('G746 - ἀρχή - beginning');
    expect(list).not.toHaveTextContent('ἀκατασκεύαστος');
    await user.click(screen.getByLabelText('Strong’s words only'));

    await user.click(screen.getByRole('tab', { name: 'English gloss' }));
    const buttons = within(list).getAllByRole('button');
    expect(buttons.map((b) => b.querySelector('span')?.textContent)).toEqual(['beginning', 'unformed']);
    expect(within(scroller).getByRole('button', { name: 'B' })).toBeInTheDocument();
    expect(within(scroller).getByRole('button', { name: 'U' })).toBeInTheDocument();

    // Can toggle directly to Hebrew (OT only) from Greek mode
    await user.click(screen.getByRole('tab', { name: 'Hebrew (OT only)' }));
    await screen.findByText(/3 glosses/);
    expect(screen.queryByLabelText('Strong’s words only')).not.toBeInTheDocument();
  });

  it('hides All NT and All Greek OT/NT in Hebrew mode, provides OT book selector, and formats merged Hebrew lexemes', async () => {
    useAppStore.setState({ testament: 'ot', edition: 'hebrew', bookNum: 1, chapter: 1 });
    const user = userEvent.setup();
    render(<SearchPanel />);

    const scopeBar = screen.getByRole('tablist', { name: 'Scope' });
    expect(within(scopeBar).getByRole('tab', { name: 'Selected book' })).toHaveAttribute('aria-selected', 'true');
    expect(within(scopeBar).getByRole('tab', { name: 'All OT' })).toBeInTheDocument();
    expect(within(scopeBar).queryByRole('tab', { name: 'All NT' })).not.toBeInTheDocument();
    expect(within(scopeBar).queryByRole('tab', { name: 'All Greek OT/NT' })).not.toBeInTheDocument();

    const bookSelect = screen.getByLabelText('Book to search') as HTMLSelectElement;
    expect(bookSelect.value).toBe('1');
    await user.selectOptions(bookSelect, '2');
    expect(bookSelect.value).toBe('2');

    await user.click(screen.getByRole('tab', { name: 'By lexeme' }));
    await screen.findByText(/3 lexemes/);

    const list = screen.getByRole('list');
    expect(list).toHaveTextContent('H430 - אֱלֹהִים - God');
    expect(list).toHaveTextContent('H1254 - בָּרָא - create');
    expect(list).toHaveTextContent('H7791, H7792(A) - שׁוּר - wall');

    await user.click(screen.getByRole('tab', { name: 'English gloss' }));
    const buttons = within(list).getAllByRole('button');
    expect(buttons.map((b) => b.querySelector('span')?.textContent)).toEqual(['create', 'God', 'wall']);
  });

  it('opens the word with its books from the lexeme list, and searches only from there', async () => {
    useAppStore.setState({ testament: 'gnt', edition: 'hebrew', bookNum: 4, chapter: 1 });
    const user = userEvent.setup();
    render(<SearchPanel />);
    await user.click(screen.getByRole('tab', { name: 'By lexeme' }));
    await user.click(await screen.findByRole('button', { name: /G746 - ἀρχή/ }));
    const word = await screen.findByRole('dialog', { name: 'ἀρχή' });
    expect(within(word).getByRole('region', { name: 'Old Testament (LXX)' })).toHaveTextContent('Genesis (14)');
    expect(within(word).getByRole('region', { name: 'New Testament' })).toHaveTextContent('Matthew (55)');
    expect(screen.getByRole('tab', { name: 'By lexeme' })).toHaveAttribute('aria-selected', 'true');
    // The window warns before a slow search.
    await user.click(within(word).getByRole('button', { name: /^Search all .* New Testament/ }));
    expect(await screen.findByText('This search will be slow')).toBeInTheDocument();
  });

  it('opens a Hebrew word with the uses of all its numbers, and runs its search in Hebrew', async () => {
    useAppStore.setState({ testament: 'gnt', edition: 'hebrew', bookNum: 4, chapter: 1 });
    const user = userEvent.setup();
    render(<SearchPanel />);
    await user.click(screen.getByRole('tab', { name: 'Hebrew (OT only)' }));
    await user.click(screen.getByRole('tab', { name: 'By lexeme' }));
    await user.click(await screen.findByRole('button', { name: /H7791, H7792/ }));
    const word = await screen.findByRole('dialog', { name: 'שׁוּר' });
    const ot = await within(word).findByRole('region', { name: 'Old Testament (Hebrew)' });
    expect(ot).toHaveTextContent('Genesis (5)');
    await user.click(within(ot).getByRole('button', { name: 'All 5 in Genesis' }));
    // The word's window makes way for the results.
    expect(screen.queryByRole('dialog', { name: 'שׁוּר' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Text')).toHaveValue('שׁוּר');
    expect(screen.getByRole('tab', { name: 'Hebrew (OT only)' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Book to search')).toHaveValue('1');
    expect(await screen.findByText(/^\d+ results?/)).toBeInTheDocument();
  });

  it('asks which word a transliteration means, searches it, and keeps English as English', async () => {
    useAppStore.setState({ testament: 'ot', edition: 'hebrew', bookNum: 1, chapter: 1 });
    const user = userEvent.setup();
    render(<SearchPanel />);
    await user.type(screen.getByLabelText('Text'), 'shoor');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    const asking = await screen.findByRole('dialog', { name: 'Did you mean' });
    expect(within(asking).getByRole('list', { name: 'Closest match' })).toHaveTextContent('שׁוּר');
    expect(within(asking).getByRole('list', { name: 'Other close matches' })).toHaveTextContent('שׁוּר');
    expect(screen.queryByText(/^\d+ results?/)).not.toBeInTheDocument();

    await user.click(within(within(asking).getByRole('list', { name: 'Closest match' })).getByRole('button'));
    expect(screen.queryByRole('dialog', { name: 'Did you mean' })).not.toBeInTheDocument();
    expect(await screen.findByText(/^\d+ results?/)).toBeInTheDocument();
    expect(screen.getByText(/^Searching for/)).toHaveTextContent('שׁוּר');
    expect(screen.getByLabelText('Text')).toHaveValue('shoor');

    // The answer holds for the same text, and can be changed.
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(screen.queryByRole('dialog', { name: 'Did you mean' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Change' }));
    await user.click(screen.getByRole('button', { name: 'Search “shoor” as typed' }));
    expect(screen.queryByText(/^Searching for/)).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText('Text'));
    await user.type(screen.getByLabelText('Text'), 'wall');
    await user.click(await screen.findByRole('button', { name: 'Search' }));
    expect(await screen.findByText(/^\d+ results?/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Did you mean' })).not.toBeInTheDocument();
  });

  it('searches a whole word family by word, at once for its own letters', async () => {
    useAppStore.setState({ testament: 'ot', edition: 'hebrew', bookNum: 1, chapter: 1 });
    const user = userEvent.setup();
    render(<SearchPanel />);
    await user.click(screen.getByLabelText('Word families'));
    await user.type(screen.getByLabelText('Text'), 'שור');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText(/^\d+ results?/)).toBeInTheDocument();
    expect(screen.getByText(/^Searching the word family of/)).toHaveTextContent('(2 words)');

    await user.clear(screen.getByLabelText('Text'));
    await user.type(screen.getByLabelText('Text'), 'shoor');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByRole('dialog', { name: 'Did you mean' })).toHaveTextContent('2 words · OT 5');
  });

  it('offers a choice where an English gloss stands for several words', async () => {
    useAppStore.setState({ testament: 'ot', edition: 'hebrew', bookNum: 1, chapter: 1 });
    const user = userEvent.setup();
    render(<SearchPanel />);
    await user.click(screen.getByRole('tab', { name: 'By lexeme' }));
    await user.click(screen.getByRole('tab', { name: 'English gloss' }));
    await user.click(await screen.findByRole('button', { name: /^wall/ }));
    const choice = await screen.findByRole('dialog', { name: '“wall”' });
    await user.click(within(choice).getByRole('button', { name: /H7791/ }));
    expect(await screen.findByRole('dialog', { name: 'שׁוּר' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('dialog', { name: '“wall”' })).toBeInTheDocument();
  });

  it('scrubs through letters when dragging a pointer vertically across the left letter rail', async () => {
    useAppStore.setState({ testament: 'ot', edition: 'hebrew', bookNum: 1, chapter: 1 });
    const user = userEvent.setup();
    render(<SearchPanel />);

    await user.click(screen.getByRole('tab', { name: 'By lexeme' }));
    await screen.findByText(/3 lexemes/);
    await user.click(screen.getByRole('tab', { name: 'English gloss' }));

    const scroller = screen.getByRole('navigation', { name: 'Jump to letter' });
    vi.spyOn(scroller, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 400,
      height: 300,
      left: 0,
      right: 30,
      width: 30,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    });

    const scrolledLetters: string[] = [];
    const origScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      const letter = this.getAttribute('data-letter');
      if (letter) scrolledLetters.push(letter);
    };

    try {
      // Letters for Hebrew English glosses are C, G, W
      fireEvent.pointerDown(scroller, { pointerId: 1, isPrimary: true, button: 0, clientY: 110 });
      fireEvent.pointerMove(window, { pointerId: 1, isPrimary: true, clientY: 250 });
      fireEvent.pointerMove(window, { pointerId: 1, isPrimary: true, clientY: 380 });
      fireEvent.pointerUp(window, { pointerId: 1, isPrimary: true, clientY: 380 });

      expect(scrolledLetters).toEqual(['C', 'G', 'W']);
    } finally {
      Element.prototype.scrollIntoView = origScrollIntoView;
    }
  });
});
