import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearHebrewLexiconCache } from '@/io/hebrewLexicon';
import { HebrewEntryModal } from '@/ui/HebrewEntryModal';

beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}'))));
afterEach(() => { vi.unstubAllGlobals(); clearHebrewLexiconCache(); });

describe('the meaning in a word window', () => {
  it.each([
    ['an Aramaic word', ['H3916'], '(OT) - Aramaic - night'],
    ['a Hebrew word', ['H3915'], '(OT) - night'],
    ['a Hebrew and an Aramaic word together', ['H7791', 'H7792'], '(OT) - night'],
  ])('of %s', async (_, strongs, text) => {
    render(<HebrewEntryModal word={{ strongs, lemma: 'לילה', gloss: 'night' }} onClose={() => {}} />);
    expect(await screen.findByText(/^This number is not used/)).toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
