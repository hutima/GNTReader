import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGreekLexiconCache } from '@/io/greekLexicon';
import { clearStrongsCache } from '@/io/strongs';
import { useAppStore } from '@/state/store';
import { SearchPanel } from '@/ui/SearchPanel';

const SHARED_SHARD = {
  'nt:G746': [
    'ἀρχή',
    [55, [[40, 19, 4]], ['beginning'], ['nt:G746:noun|ἀρχή'], 'G0746', false],
    [['lxx:noun|ἀρχή', 'ἀρχή', 'matched', ['beginning'], { '001': [12, [[1, '1', '1']]] }]],
  ],
};
const LXX_SHARD = {
  'lxx:adjective|ἀκατασκεύαστοσ': [
    'ἀκατασκεύαστος',
    null,
    [['lxx:adjective|ἀκατασκεύαστοσ', 'ἀκατασκεύαστος', 'unmatched', ['unformed'], { '001': [2, [[1, '1', '2']]] }]],
  ],
  'lxx:noun|ἀρχή': [
    'ἀρχή',
    null,
    [['lxx:noun|ἀρχή', 'ἀρχή', 'unmatched', ['beginning'], { '001': [2, [[1, '1', '1']]] }]],
  ],
};
const HEBREW_STRONGS = {
  '430': { l: 'אֱלֹהִים', t: 'elohim', g: 'God' },
  '1254': { l: 'בָּרָא', t: 'bara', g: 'to create' },
  '7791': { l: 'שׁוּר', t: 'shur', g: 'a wall' },
  '7792': { l: 'שׁוּר', t: 'shur', g: 'a wall' },
};

beforeEach(() => {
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
  it('shows book, testament, and All OT/NT scopes in Greek (no current chapter) and supports By lexeme original & English views', async () => {
    useAppStore.setState({ testament: 'gnt', edition: 'hebrew', bookNum: 4, chapter: 1 });
    const user = userEvent.setup();
    render(<SearchPanel />);

    const scopeBar = screen.getByRole('tablist', { name: 'Scope' });
    expect(within(scopeBar).queryByRole('tab', { name: 'John 1' })).not.toBeInTheDocument();
    expect(within(scopeBar).getByRole('tab', { name: 'All of John' })).toHaveAttribute('aria-selected', 'true');
    expect(within(scopeBar).getByRole('tab', { name: 'All NT' })).toBeInTheDocument();
    expect(within(scopeBar).getByRole('tab', { name: 'All OT/NT' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'By lexeme' }));
    await screen.findByText(/2 lexemes/);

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

  it('hides All OT/NT in Hebrew mode and formats merged Hebrew lexemes as Strongs - root - gloss', async () => {
    useAppStore.setState({ testament: 'ot', edition: 'hebrew', bookNum: 1, chapter: 1 });
    const user = userEvent.setup();
    render(<SearchPanel />);

    const scopeBar = screen.getByRole('tablist', { name: 'Scope' });
    expect(within(scopeBar).getByRole('tab', { name: 'All of Genesis' })).toBeInTheDocument();
    expect(within(scopeBar).getByRole('tab', { name: 'All OT' })).toBeInTheDocument();
    expect(within(scopeBar).queryByRole('tab', { name: 'All OT/NT' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'By lexeme' }));
    await screen.findByText(/3 lexemes/);

    const list = screen.getByRole('list');
    expect(list).toHaveTextContent('H430 - אֱלֹהִים - God');
    expect(list).toHaveTextContent('H1254 - בָּרָא - create');
    expect(list).toHaveTextContent('H7791, H7792 - שׁוּר - wall');

    await user.click(screen.getByRole('tab', { name: 'English gloss' }));
    const buttons = within(list).getAllByRole('button');
    expect(buttons.map((b) => b.querySelector('span')?.textContent)).toEqual(['create', 'God', 'wall']);
  });
});
