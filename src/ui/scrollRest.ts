/** Momentum scrolling sends a scroll event every frame, so a gap this long means that it ended. */
export const REST_MS = 150;

/** Tells when nothing scrolls an element any more: no finger on it and no scroll event for a moment. */
export class ScrollRest {
  private touching = false;
  private last = -Infinity;
  private waiting: Array<() => void> = [];
  private timer: ReturnType<typeof setTimeout> | undefined;

  watch(el: HTMLElement): () => void {
    const onScroll = () => { this.last = performance.now(); };
    const onTouch = (e: TouchEvent) => {
      this.touching = e.touches.length > 0;
      this.last = performance.now();
      this.check();
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    // On the window: the touched word can be removed while the finger is down.
    const events = ['touchstart', 'touchend', 'touchcancel'] as const;
    events.forEach((name) => window.addEventListener(name, onTouch, { passive: true, capture: true }));
    return () => {
      el.removeEventListener('scroll', onScroll);
      events.forEach((name) => window.removeEventListener(name, onTouch, { capture: true }));
      this.touching = false;
      this.last = -Infinity;
      this.check();
    };
  }

  /** Resolves at once if the element rests now. */
  wait(): Promise<void> {
    return new Promise((resolve) => {
      this.waiting.push(resolve);
      this.check();
    });
  }

  private check(): void {
    clearTimeout(this.timer);
    if (!this.waiting.length || this.touching) return;
    const left = this.last + REST_MS - performance.now();
    if (left > 0) {
      this.timer = setTimeout(() => this.check(), left);
      return;
    }
    this.waiting.splice(0).forEach((resolve) => resolve());
  }
}
