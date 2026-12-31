import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAppStore } from '@/state/store';
import { BookPicker } from '@/ui/BookPicker';

function Harness() {
  const panel = useAppStore((s) => s.panel);
  const openPanel = useAppStore((s) => s.openPanel);
  return (
    <>
      <button type="button" className="title-button" onClick={() => openPanel('picker')}>
        Open
      </button>
      {panel === 'picker' && <BookPicker />}
    </>
  );
}

describe('full-screen book picker', () => {
  beforeEach(() => {
    useAppStore.getState().navigate('gnt', 4, 1);
    useAppStore.getState().openPanel('none');
  });
  afterEach(cleanup);

  async function open() {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Open' }));
    return { user, dialog: screen.getByRole('dialog', { name: 'Choose book and chapter' }) };
  }

  it('is a page without backdrop or grabber, and takes focus', async () => {
    const { dialog } = await open();
    expect(dialog).toHaveClass('picker-page');
    expect(document.querySelector('.sheet-backdrop, .panel-sheet, .grabber')).toBeNull();
    expect(dialog).toHaveFocus();
  });

  it('Close and Escape close it and return focus to the opener', async () => {
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'Close book picker' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    const opener = screen.getByRole('button', { name: 'Open' });
    expect(opener).toHaveFocus();

    await user.click(opener);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('keeps Tab inside', async () => {
    const { user, dialog } = await open();
    const buttons = dialog.querySelectorAll('button');
    const last = buttons[buttons.length - 1]!;
    await user.tab({ shift: true });
    expect(last).toHaveFocus();
    await user.tab();
    expect(buttons[0]).toHaveFocus();
  });

  it('shows the back link on the chapter step, keeps focus and resets scroll', async () => {
    const { user, dialog } = await open();
    const body = dialog.querySelector<HTMLElement>('.picker-body')!;
    body.scrollTop = 120;
    await user.click(screen.getByRole('button', { name: 'John' }));
    expect(screen.getByRole('heading', { name: 'John' })).toBeInTheDocument();
    expect(body.scrollTop).toBe(0);
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    await user.click(screen.getByRole('button', { name: '‹ Books' }));
    expect(screen.getByRole('button', { name: 'Revelation' })).toBeInTheDocument();
  });

  it('goes straight to the text for a one-chapter book', async () => {
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'Jude' }));
    expect(useAppStore.getState().chapter).toBe(1);
    expect(screen.queryByRole('heading', { name: 'Jude' })).toBeNull();
  });

  it('opens on English when reading English and stays in English', async () => {
    useAppStore.getState().navigate('gnt', 4, 1, undefined, 'bsb');
    useAppStore.getState().openPanel('none');
    const { user } = await open();
    expect(screen.getByRole('tab', { name: 'English' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: 'John' })).toHaveAttribute('aria-current', 'true');
    // Same number in the other testament (OT 4) is not the current book.
    expect(screen.getByRole('button', { name: 'Numbers' })).not.toHaveAttribute('aria-current');

    await user.click(screen.getByRole('button', { name: 'Malachi' }));
    await user.click(screen.getByRole('button', { name: '4' }));
    expect(useAppStore.getState()).toMatchObject({ testament: 'ot', edition: 'bsb', bookNum: 39, chapter: 4 });
  });

  it('switches from English to Greek only when that tab is chosen', async () => {
    useAppStore.getState().navigate('ot', 1, 1, undefined, 'bsb');
    useAppStore.getState().openPanel('none');
    const { user } = await open();
    await user.click(screen.getByRole('tab', { name: 'Greek NT' }));
    await user.click(screen.getByRole('button', { name: 'Jude' }));
    expect(useAppStore.getState()).toMatchObject({ testament: 'gnt', edition: 'hebrew', bookNum: 26 });
  });
});
