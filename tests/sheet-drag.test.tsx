import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSheetDrag } from '@/ui/useSheetDrag';

/**
 * The grabber must actually dismiss on a downward drag (this regressed twice
 * because unit tests never exercised the pointer sequence — see CLAUDE.md; the
 * authoritative check is a real-browser drag).
 */
function Harness({ onDismiss }: { onDismiss: () => void }) {
  const { grabberProps } = useSheetDrag(onDismiss);
  return <div data-testid="grabber" {...grabberProps} />;
}

describe('useSheetDrag', () => {
  it('dismisses on a drag past the threshold', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    const g = screen.getByTestId('grabber');
    fireEvent.pointerDown(g, { clientY: 0, pointerId: 1, isPrimary: true });
    fireEvent.pointerMove(g, { clientY: 200, pointerId: 1 });
    fireEvent.pointerUp(g, { clientY: 200, pointerId: 1 });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('snaps back (no dismiss) on a small drag', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    const g = screen.getByTestId('grabber');
    fireEvent.pointerDown(g, { clientY: 0, pointerId: 1, isPrimary: true });
    fireEvent.pointerMove(g, { clientY: 20, pointerId: 1 });
    fireEvent.pointerUp(g, { clientY: 20, pointerId: 1 });
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('uses the release position when the last move fell short', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    const g = screen.getByTestId('grabber');
    fireEvent.pointerDown(g, { clientY: 0, pointerId: 1, isPrimary: true });
    fireEvent.pointerMove(g, { clientY: 20, pointerId: 1 });
    fireEvent.pointerUp(window, { clientY: 105, pointerId: 1 });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('ignores a second finger, then accepts a new drag after cancellation', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    const g = screen.getByTestId('grabber');
    fireEvent.pointerDown(g, { clientY: 0, pointerId: 1, isPrimary: true });
    fireEvent.pointerDown(g, { clientY: 0, pointerId: 2, isPrimary: false });
    fireEvent.pointerMove(window, { clientY: 120, pointerId: 1 });
    fireEvent.pointerUp(window, { clientY: 120, pointerId: 2 });
    fireEvent.pointerCancel(window, { clientY: 120, pointerId: 1 });
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.pointerDown(g, { clientY: 0, pointerId: 3, isPrimary: true });
    fireEvent.pointerUp(window, { clientY: 105, pointerId: 3 });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('stops tracking a gesture when the handle unmounts', () => {
    const onDismiss = vi.fn();
    const { unmount } = render(<Harness onDismiss={onDismiss} />);
    fireEvent.pointerDown(screen.getByTestId('grabber'), { clientY: 0, pointerId: 1, isPrimary: true });
    unmount();
    fireEvent.pointerUp(window, { clientY: 120, pointerId: 1 });
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
