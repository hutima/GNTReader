import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReadingToken } from '@/domain/schema';
import { useAppStore } from '@/state/store';
import { DetailPanel } from '@/ui/DetailPanel';

const viewport = vi.hoisted(() => ({ mobile: true }));
vi.mock('@/ui/useViewport', () => ({ useIsMobile: () => viewport.mobile }));
vi.mock('@/io/strongs', async (original) => ({
  ...(await original<typeof import('@/io/strongs')>()), loadStrongs: async () => ({}),
}));

const word = (id: string) => ({ id, language: 'grc', surface: id, after: ' ', ref: 'JHN 1:1' }) as unknown as ReadingToken;
const [a, b] = [word('λόγος'), word('θεός')];
const tap = (token: ReadingToken) => act(() => useAppStore.getState().tapToken(token));
const selected = () => useAppStore.getState().selectedToken?.id;
function swipe() {
  const grabber = document.querySelector('.grabber')!;
  fireEvent.pointerDown(grabber, { clientY: 0, pointerId: 1, isPrimary: true });
  fireEvent.pointerMove(window, { clientY: 200, pointerId: 1 });
  fireEvent.pointerUp(window, { clientY: 200, pointerId: 1 });
}

beforeEach(() => {
  viewport.mobile = true;
  useAppStore.getState().selectToken(null);
  render(<DetailPanel />);
});

// A swipe swallows clicks for 50 ms (useSheetDrag.ts); the timer must end before the page is gone.
afterAll(() => new Promise((done) => setTimeout(done, 80)));

describe('tapping words and the details sheet', () => {
  it('keeps the word selected when the sheet is swiped away, and clears it on the next tap', () => {
    tap(a!);
    expect(screen.getByRole('dialog', { name: 'Word details' })).toBeInTheDocument();
    swipe();
    expect(screen.queryByRole('dialog', { name: 'Word details' })).toBeNull();
    expect(selected()).toBe(a!.id);
    tap(a!);
    expect(selected()).toBeUndefined();
    tap(a!);
    expect(screen.getByRole('dialog', { name: 'Word details' })).toBeInTheDocument();
  });

  it('opens the sheet again for another word', () => {
    tap(a!);
    swipe();
    tap(b!);
    expect(selected()).toBe(b!.id);
    expect(screen.getByRole('dialog', { name: 'Word details' })).toBeInTheDocument();
  });

  it('clears an open word on a second tap', () => {
    tap(a!);
    tap(a!);
    expect(selected()).toBeUndefined();
    expect(screen.queryByRole('dialog', { name: 'Word details' })).toBeNull();
  });
});
