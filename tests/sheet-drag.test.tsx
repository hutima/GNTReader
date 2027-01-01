import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSheetDrag } from '@/ui/useSheetDrag';

/**
 * The grabber must actually dismiss on a downward drag (this regressed twice
 * because unit tests never exercised the pointer sequence — see CLAUDE.md; the
 * authoritative check is a real-browser drag).
 */
function Harness({ onDismiss }: { onDismiss: () => void }) {
  const { sheetProps } = useSheetDrag(onDismiss);
  return (
    <section {...sheetProps}>
      <div className="grabber" data-testid="grabber" />
      <div className="search-frozen">
        <button type="button">Tab</button>
        <input aria-label="field" />
      </div>
      <p>content</p>
    </section>
  );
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

  it('opens to the full height on a drag up, and comes back before it closes', () => {
    const onDismiss = vi.fn();
    const setExpanded = vi.fn();
    const Tall = ({ expanded }: { expanded: boolean }) => {
      const { sheetProps } = useSheetDrag(onDismiss, { expanded, setExpanded });
      return <section data-testid="sheet" {...sheetProps}><div className="grabber" data-testid="grabber" /></section>;
    };
    const { rerender } = render(<Tall expanded={false} />);
    const size = (clientHeight: number, scrollHeight: number) => Object.entries({ clientHeight, scrollHeight })
      .forEach(([key, value]) => Object.defineProperty(screen.getByTestId('sheet'), key, { value, configurable: true }));
    const g = screen.getByTestId('grabber');
    size(300, 300);
    drag(g, { clientY: -200 });
    expect(setExpanded).not.toHaveBeenCalled(); // all of it shows already
    size(300, 900);
    drag(g, { clientY: -20 });
    expect(setExpanded).not.toHaveBeenCalled();
    drag(g, { clientY: -200 });
    expect(setExpanded).toHaveBeenLastCalledWith(true);
    rerender(<Tall expanded />);
    size(700, 900);
    drag(g, { clientY: 200 });
    expect(setExpanded).toHaveBeenLastCalledWith(false);
    expect(onDismiss).not.toHaveBeenCalled();
    drag(g, { clientY: 400 });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  const drag = (el: Element, to: { clientX?: number; clientY: number }) => {
    fireEvent.pointerDown(el, { clientX: 0, clientY: 0, pointerId: 1, isPrimary: true });
    fireEvent.pointerMove(window, { clientX: 0, ...to, pointerId: 1 });
    fireEvent.pointerUp(window, { clientX: 0, ...to, pointerId: 1 });
  };

  it('drags from a button in the top strip, but not from a field or the content', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    drag(screen.getByLabelText('field'), { clientY: 200 });
    drag(screen.getByText('content'), { clientY: 200 });
    drag(screen.getByText('Tab'), { clientX: 200, clientY: 100 });
    expect(onDismiss).not.toHaveBeenCalled();
    drag(screen.getByText('Tab'), { clientY: 200 });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('keeps dragging when the touched element loses its implicit capture', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    const tab = screen.getByText('Tab');
    fireEvent.pointerDown(tab, { clientY: 0, pointerId: 1, isPrimary: true });
    fireEvent.pointerMove(window, { clientY: 20, pointerId: 1 });
    fireEvent.lostPointerCapture(tab, { clientY: 20, pointerId: 1 });
    fireEvent.pointerUp(window, { clientY: 200, pointerId: 1 });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('keeps a tap on a button, and swallows the click after a drag', async () => {
    await new Promise((r) => setTimeout(r, 60)); // an earlier drag's click guard
    render(<Harness onDismiss={vi.fn()} />);
    const tab = screen.getByText('Tab');
    const onClick = vi.fn();
    tab.addEventListener('click', onClick);
    drag(tab, { clientY: 4 });
    fireEvent.click(tab);
    expect(onClick).toHaveBeenCalledTimes(1);
    drag(tab, { clientY: 40 });
    fireEvent.click(tab);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
