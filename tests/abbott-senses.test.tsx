import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReadingToken } from '@/domain/schema';
import { clearAbbottSmithCache, firstSenses, type Sense } from '@/io/abbottSmith';
import { useAppStore } from '@/state/store';
import { AbbottSenses } from '@/ui/AbbottSenses';
import { DetailPanel } from '@/ui/DetailPanel';

const word: ReadingToken = {
  id: 't', sourceId: 'test', testament: 'gnt', language: 'grc', book: 'John', bookNum: 4, chapter: 1,
  verse: 1, wordIndex: 1, subIndex: 0, surface: 'λόγος', lemma: 'λόγος', strong: '3056', provenance: 'given',
};
const entry: Sense[] = [{ s: [
  { n: 'I', h: 'of speech', s: [{ n: '1', g: [['a word', 'as in ὁ λόγος'], ['a saying']], r: [7012008] }] },
  { n: 'II', d: 'an old use', x: 1 },
] }];

const serve = (data: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(data), { status }));

afterEach(() => {
  cleanup();
  clearAbbottSmithCache();
  vi.unstubAllGlobals();
  act(() => useAppStore.getState().selectToken(null));
});

const show = (definition?: string, onVerse = vi.fn()) =>
  render(<dl><AbbottSenses lemma="λόγος" strong="3056" definition={definition} onVerse={onVerse} /></dl>);

describe('Abbott-Smith senses', () => {
  it('lists nested senses with labels, headings, verses and the mark for senses outside the NT', async () => {
    vi.stubGlobal('fetch', serve({ 'λόγος|G3056': 'λόγος|G1', 'λόγος|G1': entry }));
    const onVerse = vi.fn();
    const { container } = show(undefined, onVerse);
    await screen.findByText('Senses');
    const top = container.querySelector('ol.senses')!;
    expect(top.children).toHaveLength(2);
    expect(container.querySelector('ol.senses ol.senses li')?.textContent).toBe('1.a word (as in ὁ λόγος); a saying1 Cor 12:8');
    expect(container.querySelector('[lang="grc"]')?.textContent).toBe('ὁ λόγος');
    expect(top.children[1]!.className).toBe('sense-absent');
    expect(top.children[1]!.textContent).toBe('II.an old use (not in the NT)');
    expect(container.textContent).toContain('— Abbott-Smith, 1922');
    fireEvent.click(screen.getByRole('button', { name: '1 Cor 12:8' }));
    expect(onVerse).toHaveBeenCalledWith(7, 12, 8);
    expect(screen.queryByRole('button', { name: /senses|fewer/ })).toBeNull();
  });

  it('shows the first senses and the rest on request', async () => {
    const many: Sense[] = ['1', '2', '3', '4', '5'].map((n) => ({ n, g: [[`gloss ${n}`]] }));
    expect(firstSenses(many).shown).toHaveLength(3);
    expect(firstSenses([{ g: [['flesh']], s: [{ d: 'x'.repeat(900) }, { d: 'y' }] }]))
      .toMatchObject({ cut: true, shown: [{ s: [{ d: 'x'.repeat(900) }] }] });
    // No heading or lead-in without the senses it opens.
    const long = { n: '1', d: 'x'.repeat(430) };
    expect(firstSenses([long, { n: '2', h: 'with the accusative', s: [long] }])).toEqual({ cut: true, shown: [long] });
    expect(firstSenses([long, { n: '2', g: [['below']], t: 'figuratively', s: [long] }]))
      .toEqual({ cut: true, shown: [long, { n: '2', g: [['below']] }] });
    vi.stubGlobal('fetch', serve({ 'λόγος|G3056': many }));
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Show all senses' }));
    expect(screen.getByText('gloss 5')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(screen.queryByText('gloss 5')).toBeNull();
  });

  it('shows no row without an entry or when the entry only repeats the definition', async () => {
    for (const [data, definition] of [[{}, undefined], [{ 'λόγος|G3056': [{ g: [['a word']] }] }, 'A word.'],
      [{ 'λόγος|G3056': [{ d: 'a word' }] }, 'a word']] as const) {
      clearAbbottSmithCache();
      const fetch = serve(data);
      vi.stubGlobal('fetch', fetch);
      const { container } = show(definition);
      await waitFor(() => expect(fetch).toHaveBeenCalled());
      await act(() => new Promise((done) => setTimeout(done, 0)));
      expect(container.querySelector('.row')).toBeNull();
      cleanup();
    }
  });

  it('shows nothing for a missing file and asks again later', async () => {
    const missing = serve('', 404);
    vi.stubGlobal('fetch', missing);
    const first = show();
    await waitFor(() => expect(missing).toHaveBeenCalled());
    await act(() => new Promise((done) => setTimeout(done, 0)));
    expect(first.container.querySelector('.row')).toBeNull();
    first.unmount();
    vi.stubGlobal('fetch', serve({ 'λόγος|G3056': entry }));
    show();
    expect(await screen.findByText('Senses')).toBeTruthy();
  });

  it('opens a verse from the word details, and leaves Hebrew words alone', async () => {
    const fetch = vi.fn(async (url: unknown) => String(url).includes('abbott')
      ? new Response(JSON.stringify({ 'λόγος|G3056': entry }))
      : new Response('', { status: 404 }));
    vi.stubGlobal('fetch', fetch);
    const navigate = vi.fn();
    const before = useAppStore.getState().navigate;
    useAppStore.setState({ navigate });
    act(() => useAppStore.getState().selectToken(word));
    render(<DetailPanel />);
    fireEvent.click(await screen.findByRole('button', { name: '1 Cor 12:8' }));
    expect(navigate).toHaveBeenCalledWith('gnt', 7, 12, 8);
    act(() => useAppStore.getState().selectToken({ ...word, id: 'h', testament: 'ot', language: 'hbo' }));
    expect(screen.queryByText('Senses')).toBeNull();
    useAppStore.setState({ navigate: before });
  });
});
