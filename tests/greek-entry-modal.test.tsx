import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { GreekHeadword } from '@/io/greekHeadwords';
import { GreekEntryModal } from '@/ui/GreekEntryModal';

const lxx: GreekHeadword['lxx'] = [['lxx:propernoun|σαβαώθ', 'σαβαώθ', 'ambiguous', ['Sabaoth'], { '048': [1, [[1, '1', '9']]] }]];
const row: GreekHeadword = {
  id: 'nt:G4519', lemma: 'Σαβαώθ', kind: 'shared', gloss: 'hosts', name: true, strongs: ['G4519'], headwords: ['Σαβαώθ'], lxx,
  nt: [[2, [[45, 9, 29]], ['of Hosts'], ['nt:G4519:propernoun|Σαβαώθ'], 'G4519', false]],
};

describe('dictionary entry window', () => {
  it('does not call the NT identity unresolved when the row has an NT word', () => {
    render(<GreekEntryModal entry={row} onClose={() => {}} />);
    expect(screen.getByText(/Swete LXX/)).toBeTruthy();
    expect(screen.queryByText(/NT identity unresolved/)).toBeNull();
  });

  it('still says so for an LXX word that has no NT word', () => {
    render(<GreekEntryModal entry={{ ...row, kind: 'lxx', nt: [], strongs: [] }} onClose={() => {}} />);
    expect(screen.getByText(/NT identity unresolved/)).toBeTruthy();
  });
});
