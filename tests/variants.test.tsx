import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import type { BookVariants, VariantNote } from '@/io/variants';
import { clearMemoryCache } from '@/io/sources';
import { useAppStore } from '@/state/store';
import { editionNames, isMainVariant, readingParts, shownVariants } from '@/ui/variants';

/** Run a line of Python with the generator loaded as `g`. */
const python = (code: string) => execFileSync('python3', [
  '-c',
  `import json, runpy, sys\ng = runpy.run_path(sys.argv[1])\n${code}`,
  resolve(process.cwd(), 'scripts/generate/sbl-variants.py'),
], { encoding: 'utf8' });
const parse = (note: string) => JSON.parse(python(`print(json.dumps(g['parse_note'](${JSON.stringify(note)})))`)) as unknown;
const book = (num: string) => JSON.parse(readFileSync(resolve(process.cwd(), `public/variants/${num}.json`), 'utf8')) as BookVariants;

const note = (word: number, editions: string): VariantNote => [word, 'α', 'WH', [['β', editions]]];

describe('variant note parser', () => {
  it('supplies the plus that the source leaves to be understood', () => {
    expect(book('02')['1:1']![0]![3]).toEqual([['+ υἱοῦ θεοῦ', 'Treg NA28'], ['+ υἱοῦ τοῦ θεοῦ', 'RP']]);
  });

  it('splits readings only where edition names end, not at a Greek question mark', () => {
    expect(parse('9 ἰδεῖν; προφήτην WH ] προφήτην ἰδεῖν; Treg NA28 RP')).toEqual(
      ['ἰδεῖν; προφήτην', 'WH', [['προφήτην ἰδεῖν;', 'Treg NA28 RP']]]);
  });

  it('reads emendations, bare double brackets and the one passage with its edition first', () => {
    expect(parse('• x WH ] y em NA28; ⟦WH⟧'.replace('x', 'α').replace('y', 'β'))).toEqual(
      ['α', 'WH', [['β', 'em NA28'], ['⟦⟧', '⟦WH⟧']]]);
    expect(parse('• α WH ] β RP; + 7:53–8:11 RP: 53 γ· 8:1 δ.')).toEqual(
      ['α', 'WH', [['β', 'RP'], ['+ verses 7:53–8:11: 53 γ· 8:1 δ.', 'RP']]]);
  });

  it('stops at what it cannot parse', () => {
    for (const bad of ['α WH ] β', 'α ] β RP', 'α WH ] β XY', 'α WH ] some words RP', 'α WH β RP']) {
      expect(() => parse(bad), bad).toThrow();
    }
  });
});

describe('generated notes', () => {
  it('letters follow the last noted word, also past the first verse of a note', () => {
    expect(book('02')['1:1']![0]![0]).toBe(5);
    expect(book('01')['16:3']!.some(([, text]) => text.includes('…'))).toBe(true);
    expect(book('02')['16:8']!.flatMap(([, , , readings]) => readings.map(([r]) => r))).toContain('+ verses 9–20');
  });
});

describe('letters and filtering', () => {
  const verses: BookVariants = { '1:1': [note(2, 'RP'), note(4, 'NA28 RP'), note(4, '⟦WH⟧')], '1:2': [note(1, 'WHmarg RP')] };

  it('counts only the texts of Westcott-Hort, Tregelles and Nestle-Aland as main', () => {
    expect(isMainVariant(note(1, 'em NA28'))).toBe(true);
    expect(isMainVariant(note(1, 'WHmarg WHapp Tregmarg NIV RP'))).toBe(false);
  });

  it('letters each verse from a, after filtering', () => {
    const letters = (setting: 'main' | 'all') => [...shownVariants(verses, setting)].map(([ref, words]) =>
      [ref, [...words].map(([word, notes]) => `${word}${notes.map((n) => n.letter).join('')}`).join(' ')]);
    expect(letters('all')).toEqual([['1:1', '2a 4bc'], ['1:2', '1a']]);
    expect(letters('main')).toEqual([['1:1', '4ab']]);
    expect(shownVariants(verses, 'off').size).toBe(0);
  });

  it('says what each edition does', () => {
    expect(readingParts('+ υἱοῦ', 'χριστοῦ')).toEqual(['adds', 'υἱοῦ']);
    expect(readingParts('–', 'χριστοῦ')).toEqual(['leaves out', 'χριστοῦ']);
    expect(readingParts('+ verses 9–20', 'γάρ')).toEqual(['adds verses 9–20', '']);
    expect(editionNames('WH em NA28')).toBe('Westcott-Hort 1881; Nestle-Aland 28 (an emendation, a conjectured wording)');
  });
});

describe('variant notes in the reader', () => {
  const notes: BookVariants = { '1:1': [[1, 'Ἐν', 'WH Treg NA28', [['+ τῇ', 'RP']]], [2, 'ἀρχῇ', 'WH', [['–', 'Treg']]]] };

  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState({ panel: 'none', variant: null, variantNotes: 'main', displayMode: 'original' });
    useAppStore.getState().navigate('gnt', 4, 1);
    clearMemoryCache();
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.includes('variants/') ? JSON.stringify(notes)
        : url.endsWith('john-1.xml') ? readFileSync(resolve(process.cwd(), 'public/fixtures/gnt/john-1.xml'), 'utf8') : null;
      return body == null ? new Response(null, { status: 404 }) : new Response(body);
    });
  });

  const text = () => document.getElementById('v-1-1')!.textContent;

  it('adds letters without changing the text, and opens a note', async () => {
    const user = userEvent.setup();
    useAppStore.setState({ variantNotes: 'off' });
    render(<App />);
    await screen.findByRole('heading', { name: 'John 1' });
    const plain = text();
    expect(screen.queryByRole('button', { name: /^Variant/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(within(screen.getByRole('group', { name: 'Variant notes' })).getByRole('button', { name: 'All' }));
    expect(localStorage.getItem('gr:variants')).toBe('all');
    useAppStore.getState().openPanel('none');
    await screen.findByRole('button', { name: 'Variant b, verse 1:1' });
    expect(text()).toBe(plain);

    await user.click(screen.getByRole('button', { name: 'Variant a, verse 1:1' }));
    const dialog = screen.getByRole('dialog', { name: 'Variant a, John 1:1' });
    expect(dialog).toHaveTextContent('adds τῇ');
    expect(dialog).toHaveTextContent('Robinson-Pierpont Byzantine text 2005');
    expect(dialog).toHaveTextContent('not a list of manuscripts');
    await user.click(within(dialog).getByRole('button', { name: 'Close variant note' }));
    expect(screen.queryByRole('dialog', { name: /^Variant/ })).not.toBeInTheDocument();
  });

  it('shows only the main notes by default, in Original and in Gloss', async () => {
    render(<App />);
    await screen.findByRole('button', { name: 'Variant a, verse 1:1' });
    expect(screen.getAllByRole('button', { name: /^Variant/ })).toHaveLength(1);
    useAppStore.setState({ displayMode: 'both' });
    await expect.poll(() => document.querySelector('.verses.mode-both .variant-mark')).not.toBeNull();
  });
});
