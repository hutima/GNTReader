import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { buildAlphaRailItems } from '@/search/lexemes';

const ALPHA_SLOT_MIN_PX = 18;

/** Vertical quick-jump rail: tap a letter, or drag along the rail to scrub. */
export function AlphaRail({ letters, onJump }: { letters: string[]; onJump(letter: string): void }) {
  const [railMaxSlots, setRailMaxSlots] = useState<number>(30);
  const [scrubLetter, setScrubLetter] = useState<string | null>(null);
  const alphaNavRef = useRef<HTMLElement | null>(null);
  const cleanupRailDrag = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanupRailDrag.current?.(), []);

  useEffect(() => {
    const nav = alphaNavRef.current;
    if (!nav) return;
    const measure = () => {
      const h = nav.clientHeight;
      if (h > 0) setRailMaxSlots(Math.max(5, Math.floor((h - 8) / ALPHA_SLOT_MIN_PX)));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [letters.length]);

  const railItems = useMemo(
    () => buildAlphaRailItems(letters, railMaxSlots),
    [letters, railMaxSlots],
  );

  const letterAtClientY = (nav: HTMLElement, clientY: number): string | undefined => {
    if (letters.length === 0) return undefined;
    const rect = nav.getBoundingClientRect();
    if (rect.height <= 0) return letters[0];
    const ratio = Math.max(0, Math.min(0.9999, (clientY - rect.top) / rect.height));
    return letters[Math.floor(ratio * letters.length)];
  };

  const onRailPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!e.isPrimary || e.button !== 0 || letters.length === 0 || cleanupRailDrag.current) return;
    const nav = e.currentTarget;
    const { pointerId } = e;
    e.preventDefault();

    const targetBtn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-rail-target]');
    let lastLetter = targetBtn?.dataset.railTarget ?? letterAtClientY(nav, e.clientY);
    if (lastLetter) {
      setScrubLetter(lastLetter);
      onJump(lastLetter);
    }

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const next = letterAtClientY(nav, ev.clientY);
      if (next && next !== lastLetter) {
        lastLetter = next;
        setScrubLetter(next);
        onJump(next);
      }
    };

    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanupRailDrag.current?.();
      setScrubLetter(null);
    };

    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    nav.addEventListener('lostpointercapture', end);
    cleanupRailDrag.current = () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      nav.removeEventListener('lostpointercapture', end);
      cleanupRailDrag.current = null;
    };
    try {
      nav.setPointerCapture(pointerId);
    } catch {
      // Window listeners still track the active pointer.
    }
  };

  if (letters.length === 0) return null;
  return (
    <nav
      ref={alphaNavRef}
      className={`alpha-scroller${scrubLetter ? ' scrubbing' : ''}`}
      aria-label="Jump to letter"
      onPointerDown={onRailPointerDown}
    >
      {railItems.map((item, idx) => (
        <button
          key={`${item.kind}:${item.target}:${idx}`}
          type="button"
          className={`alpha-btn${item.kind === 'dot' ? ' alpha-dot' : ''}${scrubLetter === item.target ? ' active' : ''}`}
          data-rail-target={item.target}
          aria-label={item.kind === 'dot' ? `Jump near ${item.target}` : item.label}
          onClick={() => onJump(item.target)}
        >
          {item.label}
        </button>
      ))}
      {scrubLetter && (
        <div className="alpha-scrub-badge" aria-hidden="true">
          {scrubLetter}
        </div>
      )}
    </nav>
  );
}
