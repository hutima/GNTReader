import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { useAppStore } from '@/state/store';
import { roleClass } from '@/ui/syntax';

beforeEach(() => useAppStore.setState({ panel: 'none', syntaxHighlight: true }));

describe('color guide', () => {
  it('opens from the top bar, covers every highlight and closes', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Highlight colors' }));
    const dialog = screen.getByRole('dialog', { name: 'Highlight colors' });
    const roles = ['s', 'v', 'o', 'io', 'p', 'vc', 'adv', 'pp', 'aux', 'unknown'].map((role) => roleClass(role)!);
    for (const cls of [...roles, 'finite-verb', 'participle-verb', 'infinitive-verb', 'antecedent', 'clause', 'same-subject']) {
      expect(dialog.querySelector(`.syn-chip.${cls}`), cls).not.toBeNull();
    }
    expect(dialog).not.toHaveTextContent('Highlighting is off');
    await user.click(within(dialog).getByRole('button', { name: 'Close highlight colors' }));
    expect(screen.queryByRole('dialog', { name: 'Highlight colors' })).not.toBeInTheDocument();
  });

  it('says so when highlighting is off', () => {
    useAppStore.setState({ panel: 'colors', syntaxHighlight: false });
    render(<App />);
    expect(screen.getByRole('dialog', { name: 'Highlight colors' })).toHaveTextContent('Highlighting is off now');
  });
});
