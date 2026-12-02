import { useEffect, useRef, useState } from 'react';
import type React from 'react';

export interface SheetDrag {
  grabberProps: {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
    style: React.CSSProperties;
  };
  sheetStyle: React.CSSProperties;
  dragging: boolean;
}

const DEFAULT_THRESHOLD = 80;
const FLICK_VELOCITY = 0.5; // px/ms
const MIN_FLICK_DISTANCE = 28;
const FLICK_MAX_PAUSE = 100; // ms between the last movement and release

/** Drag the bottom sheet's handle down to dismiss, or release early to snap it back. */
export function useSheetDrag(onDismiss: () => void, opts?: { threshold?: number }): SheetDrag {
  const threshold = opts?.threshold ?? DEFAULT_THRESHOLD;
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const cleanupDrag = useRef<(() => void) | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => () => cleanupDrag.current?.(), []);

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!e.isPrimary || e.button !== 0 || cleanupDrag.current) return;

    const handle = e.currentTarget;
    const { pointerId, clientY: startY } = e;
    let last = { y: startY, time: e.timeStamp };
    let velocity = 0;

    function move(ev: PointerEvent) {
      if (ev.pointerId !== pointerId) return;
      const elapsed = ev.timeStamp - last.time;
      if (elapsed > 0) velocity = (ev.clientY - last.y) / elapsed;
      last = { y: ev.clientY, time: ev.timeStamp };
      setOffset(Math.max(0, ev.clientY - startY));
    }

    function end(ev: PointerEvent) {
      if (ev.pointerId !== pointerId) return;
      cleanupDrag.current?.();
      setDragging(false);
      setOffset(0);

      if (ev.type !== 'pointerup') return;
      const distance = ev.clientY - startY;
      const pause = ev.timeStamp - last.time;
      const flick = distance >= MIN_FLICK_DISTANCE
        && ev.clientY >= last.y && pause <= FLICK_MAX_PAUSE && velocity > FLICK_VELOCITY;
      if (distance >= threshold || flick) onDismissRef.current();
    }

    // Install once, during pointerdown. Window capture covers the whole drag
    // even if setPointerCapture is unavailable or the handle moves under the finger.
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    handle.addEventListener('lostpointercapture', end);
    cleanupDrag.current = () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      handle.removeEventListener('lostpointercapture', end);
      cleanupDrag.current = null;
    };
    try {
      handle.setPointerCapture(pointerId);
    } catch {
      // Window listeners still track the active pointer.
    }

    setDragging(true);
  };

  return {
    grabberProps: {
      onPointerDown,
      style: { touchAction: 'none', cursor: 'grab' },
    },
    sheetStyle: {
      transform: offset ? `translateY(${offset}px)` : undefined,
      transition: dragging ? 'none' : 'transform 0.2s ease',
    },
    dragging,
  };
}
