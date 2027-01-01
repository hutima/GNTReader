import { readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { GreekHeadword } from '@/io/greekHeadwords';
import loans from '@/io/lxxHebrewLoans.json';
import { lxxLoansOf } from '@/io/lxxHebrewLoans';
import { useAppStore } from '@/state/store';
import { GreekEntryModal } from '@/ui/GreekEntryModal';

const lxx: GreekHeadword['lxx'] = [['lxx:propernoun|σαβαώθ', 'σαβαώθ', 'ambiguous', ['Sabaoth'], { '048': [1, [[1, '1', '9']]] }]];
const row: GreekHeadword = {
  id: 'nt:G4519', members: ['nt:G4519'], lemma: 'Σαβαώθ', kind: 'shared', gloss: 'hosts', name: true, strongs: ['G4519'], headwords: ['Σαβαώθ'], lxx,
  nt: [[2, { 6: [1, [[9, 29]]], 20: [1, [[5, 4]]] }, ['of Hosts'], ['nt:G4519:propernoun|Σαβαώθ'], 'G4519', false]],
};

describe('dictionary entry window', () => {
  it('does not call the NT identity unresolved when the row has an NT word', () => {
    render(<GreekEntryModal entry={row} onClose={() => {}} onOpenStrong={() => {}} />);
    expect(screen.getByText('Old Testament (LXX) (1)')).toBeTruthy();
    expect(screen.queryByText(/NT identity unresolved/)).toBeNull();
  });

  it('still says so for an LXX word that has no NT word', () => {
    render(<GreekEntryModal entry={{ ...row, kind: 'lxx', nt: [], strongs: [] }} onClose={() => {}} onOpenStrong={() => {}} />);
    expect(screen.getByText(/NT identity unresolved/)).toBeTruthy();
  });

  it('shows one definition, and both testaments as foldable lists of books', async () => {
    const navigate = vi.fn();
    useAppStore.setState({ navigate } as never);
    const spelled: GreekHeadword['lxx'] = [...lxx, ['lxx:propernoun|σαβαωθ', 'Σαβαωθ', 'ambiguous', ['Sabaoth'],
      { '048': [2, [[1, '1', '9'], [1, '1', '2']]], '011': [1, [[1, '1', '3']]] }]];
    render(<GreekEntryModal entry={{ ...row, lxx: spelled }} onClose={() => {}} onOpenStrong={() => {}} />);
    expect(screen.getByText('(Both) - hosts')).toBeTruthy();
    expect(screen.queryByText(/of Hosts/)).toBeNull();

    const [ot, nt] = [/^Old Testament/, /^New Testament/].map(name => screen.getByRole('region', { name }));
    expect(within(ot!).getAllByRole('heading', { level: 4 }).map(item => item.textContent)).toEqual(['1 Kingdoms (1)', 'Isaiah (3)']);
    expect(within(nt!).getAllByRole('heading', { level: 4 }).map(item => item.textContent)).toEqual(['Romans (1)', 'James (1)']);
    // Two spellings of one word give each verse once, in order.
    expect(within(within(ot!).getByRole('list', { name: 'Example Isaiah passages' })).getAllByRole('button')
      .map(item => item.textContent)).toEqual(['1:2', '1:9']);

    within(ot!).getByRole('button', { name: 'Isaiah 1:9' }).click();
    within(nt!).getByRole('button', { name: 'Romans 9:29' }).click();
    expect(navigate.mock.calls).toEqual([['ot', 23, 1, '9', 'lxx'], ['gnt', 6, 9, 29, 'hebrew']]);
    await userEvent.click(screen.getByRole('button', { name: 'Old Testament books' }));
    expect(screen.queryByText('Isaiah (3)')).toBeNull();
    expect(screen.getByText('Romans (1)')).toBeTruthy();
  });

  it('shows a definition for each testament when the word changed its meaning', () => {
    render(<GreekEntryModal entry={{ ...row, senses: { lxx: 'army', nt: 'miracle' } }} onClose={() => {}} onOpenStrong={() => {}} />);
    expect(screen.getByText('(LXX) - army')).toBeTruthy();
    expect(screen.getByText('(NT) - miracle')).toBeTruthy();
    expect(screen.queryByText(/\(Both\)/)).toBeNull();
  });

  it('searches a book or a testament for every use, only where there are more', async () => {
    const openSearch = vi.fn();
    useAppStore.setState({ openSearch } as never);
    const many: GreekHeadword['lxx'] = [[lxx[0]![0], 'σαβαώθ', 'matched', [],
      { '001': [2, [[1, '1', '1'], [1, '1', '2']]], '048': [57, [[1, '1', '9'], [1, '1', '24'], [2, '2', '12'], [3, '3', '1']]] }]];
    render(<GreekEntryModal entry={{ ...row, lxx: many }} onClose={() => {}} onOpenStrong={() => {}} />);
    expect(screen.getAllByRole('button', { name: /^(All|Search all)/ }).map(item => item.getAttribute('aria-label') ?? item.textContent))
      .toEqual(['Search all 59 in the Old Testament', 'All 57 in Isaiah', 'Search all 2 in the New Testament']);
    expect(within(screen.getByRole('list', { name: 'Example Isaiah passages' })).getAllByRole('button').map(item => item.textContent))
      .toEqual(['1:9', '1:24', '2:12', 'All 57']);
    screen.getByRole('button', { name: 'All 57 in Isaiah' }).click();
    screen.getByRole('button', { name: 'Search all 59 in the Old Testament' }).click();
    (await screen.findByRole('button', { name: 'Search anyway' })).click();
    expect(openSearch.mock.calls.map(call => call[1])).toEqual(['lxx:23', 'all-ot']);
    expect(openSearch.mock.calls[0]![0]).toEqual({ text: 'Σαβαώθ', field: 'lemma',
      lexemes: ['lxx:propernoun|σαβαώθ', 'nt:G4519:propernoun|Σαβαώθ'], lexemeBooks: ['lxx:1', 'lxx:23', 'gnt:6', 'gnt:20'] });
  });

  it('links a Hebrew word in Greek letters to its Hebrew entry', () => {
    const opened: string[] = [];
    const briers: GreekHeadword['lxx'] = [['lxx:noun|ἁβαρκηνείν', 'ἁβαρκηνείν', 'unmatched', ['brier'], { '008': [1, [[8, '8', '7']]] }]];
    render(<GreekEntryModal entry={{ ...row, kind: 'lxx', nt: [], strongs: [], lxx: briers }} onClose={() => {}}
      onOpenStrong={query => opened.push(query)} />);
    screen.getByRole('button', { name: 'H1303' }).click();
    expect(opened).toEqual(['H1303']);
  });
});

describe('Hebrew words in the LXX', () => {
  it('names a Hebrew entry and a glossed LXX word for each, both ways', () => {
    const hebrew = JSON.parse(readFileSync('public/lexicon/strongs-hebrew.json', 'utf8')) as Record<string, unknown>;
    const glosses = JSON.parse(readFileSync('src/io/lxx-glosses/corpus.json', 'utf8')) as Record<string, string>;
    for (const [key, number] of Object.entries(loans)) {
      expect(hebrew[number.slice(1)], number).toBeTruthy();
      expect(glosses[key], key).toBeTruthy();
      expect(lxxLoansOf(number.slice(1)).length).toBeGreaterThan(0);
    }
    expect(glosses['noun|ἁβαρκηνείν']).toBe('brier');
    expect(lxxLoansOf('1303')).toEqual(['ἁβαρκηνείν']);
  });
});
