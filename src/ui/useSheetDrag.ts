import { useEffect, useRef, useState } from 'react';
import type React from 'react';

export interface SheetDrag {
  /** Spread on the sheet itself; drags start only in its top strip. */
  sheetProps: {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
    style: React.CSSProperties;
  };
  dragging: boolean;
}

const DEFAULT_THRESHOLD = 80;
const FLICK_VELOCITY = 0.5; // px/ms
const MIN_FLICK_DISTANCE = 28;
const FLICK_MAX_PAUSE = 100; // ms between the last movement and release
const SLOP = 8; // px of movement that is still a tap
/** The strip at the top of every sheet. styles.css gives it `touch-action: none`. */
const DRAG_ZONE = '.grabber, .search-frozen, .detail-top';
const TEXT_FIELDS = 'input, select, textarea';

/**
 * Drag a bottom sheet down by its top strip to dismiss, or release early to
 * snap it back. Buttons in the strip still tap: a drag begins after SLOP px.
 *
 * With `setExpanded` the sheet has two heights, set as `max-height` in CSS: a drag up opens
 * the full one, a drag down from there returns to the normal one, and a long one dismisses.
 */
export function useSheetDrag(
  onDismiss: () => void,
  opts?: { threshold?: number; expanded?: boolean; setExpanded?: (expanded: boolean) => void },
): SheetDrag {
  const threshold = opts?.threshold ?? DEFAULT_THRESHOLD;
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const cleanupDrag = useRef<(() => void) | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const [height, setHeight] = useState(0);

  useEffect(() => () => cleanupDrag.current?.(), []);

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!e.isPrimary || e.button !== 0 || cleanupDrag.current) return;

    const sheet = e.currentTarget;
    const target = e.target as Element;
    if (!target.closest(DRAG_ZONE) || target.closest(TEXT_FIELDS)) return;
    // Wide screens show a centred dialog with no grabber; it does not drag.
    const grabber = sheet.querySelector('.grabber');
    if (!grabber || getComputedStyle(grabber).display === 'none') return;

    const { pointerId, clientX: startX, clientY: startY } = e;
    const { expanded, setExpanded } = opts ?? {};
    const startHeight = sheet.clientHeight;
    // Nothing to open when the whole content already shows.
    const canExpand = Boolean(setExpanded) && !expanded && sheet.scrollHeight > startHeight + 1;
    let moved = false;
    let last = { y: startY, time: e.timeStamp };
    let velocity = 0;

    function move(ev: PointerEvent) {
      if (ev.pointerId !== pointerId) return;
      const elapsed = ev.timeStamp - last.time;
      if (elapsed > 0) velocity = (ev.clientY - last.y) / elapsed;
      last = { y: ev.clientY, time: ev.timeStamp };
      if (!moved) {
        const dx = Math.abs(ev.clientX - startX);
        const dy = Math.abs(ev.clientY - startY);
        if (Math.max(dx, dy) < SLOP) return;
        if (dx > dy) {
          cleanupDrag.current?.();
          return;
        }
        moved = true;
        setDragging(true);
        try {
          // Not before the drag begins: capture would redirect a button's click.
          sheet.setPointerCapture(pointerId);
        } catch {
          // Window listeners still track the active pointer.
        }
      }
      setOffset(Math.max(0, ev.clientY - startY));
      setHeight(canExpand && ev.clientY < startY ? startHeight + startY - ev.clientY : 0);
    }

    function end(ev: PointerEvent) {
      if (ev.pointerId !== pointerId) return;
      cleanupDrag.current?.();
      setDragging(false);
      setOffset(0);
      setHeight(0);
      if (moved) swallowClick();

      if (ev.type !== 'pointerup') return;
      const distance = ev.clientY - startY;
      const pause = ev.timeStamp - last.time;
      const flicked = (way: 1 | -1) => way * distance >= MIN_FLICK_DISTANCE
        && way * (ev.clientY - last.y) >= 0 && pause <= FLICK_MAX_PAUSE && way * velocity > FLICK_VELOCITY;
      if (canExpand && (-distance >= threshold || flicked(-1))) optsRef.current?.setExpanded?.(true);
      else if (distance >= threshold || flicked(1)) {
        if (expanded && distance < startHeight / 2) optsRef.current?.setExpanded?.(false);
        else onDismissRef.current();
      }
    }

    // A touch is first captured by the element under it. When the sheet takes
    // over, that element's loss bubbles up here and must not end the drag.
    function lost(ev: PointerEvent) {
      if (ev.target === sheet) end(ev);
    }

    // Install once, during pointerdown. Window capture covers the whole drag
    // even if setPointerCapture is unavailable or the strip moves under the finger.
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    sheet.addEventListener('lostpointercapture', lost);
    cleanupDrag.current = () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      sheet.removeEventListener('lostpointercapture', lost);
      cleanupDrag.current = null;
    };
  };

  return {
    sheetProps: {
      onPointerDown,
      style: {
        transform: offset ? `translateY(${offset}px)` : undefined,
        maxHeight: height || undefined,
        transition: dragging ? 'none' : 'transform 0.2s ease, max-height 0.2s ease',
      },
    },
    dragging,
  };
}

/** A drag that began on a button must not also press it. */
function swallowClick(): void {
  const stop = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener('click', stop, true);
  setTimeout(() => window.removeEventListener('click', stop, true), 50);
}
