import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { GreekHeadword } from '@/io/greekHeadwords';
import loans from '@/io/lxxHebrewLoans.json';
import { lxxLoansOf } from '@/io/lxxHebrewLoans';
import { GreekEntryModal } from '@/ui/GreekEntryModal';

const lxx: GreekHeadword['lxx'] = [['lxx:propernoun|σαβαώθ', 'σαβαώθ', 'ambiguous', ['Sabaoth'], { '048': [1, [[1, '1', '9']]] }]];
const row: GreekHeadword = {
  id: 'nt:G4519', lemma: 'Σαβαώθ', kind: 'shared', gloss: 'hosts', name: true, strongs: ['G4519'], headwords: ['Σαβαώθ'], lxx,
  nt: [[2, [[45, 9, 29]], ['of Hosts'], ['nt:G4519:propernoun|Σαβαώθ'], 'G4519', false]],
};

describe('dictionary entry window', () => {
  it('does not call the NT identity unresolved when the row has an NT word', () => {
    render(<GreekEntryModal entry={row} onClose={() => {}} onOpenStrong={() => {}} />);
    expect(screen.getByText(/Swete LXX/)).toBeTruthy();
    expect(screen.queryByText(/NT identity unresolved/)).toBeNull();
  });

  it('still says so for an LXX word that has no NT word', () => {
    render(<GreekEntryModal entry={{ ...row, kind: 'lxx', nt: [], strongs: [] }} onClose={() => {}} onOpenStrong={() => {}} />);
    expect(screen.getByText(/NT identity unresolved/)).toBeTruthy();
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
