import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REST_MS, ScrollRest } from '@/ui/scrollRest';

const touch = (name: string, fingers: number) => {
  const e = new Event(name);
  Object.defineProperty(e, 'touches', { value: { length: fingers } });
  window.dispatchEvent(e);
};

describe('ScrollRest', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); });
  afterEach(() => { vi.useRealTimers(); });

  it('resolves at once when nothing scrolls, and not before finger and momentum have stopped', async () => {
    const el = document.createElement('div');
    const rest = new ScrollRest();
    const stop = rest.watch(el);
    await rest.wait();

    const done = vi.fn();
    touch('touchstart', 1);
    void rest.wait().then(done);
    await vi.advanceTimersByTimeAsync(5000);
    expect(done).not.toHaveBeenCalled();
    touch('touchend', 0);
    for (let i = 0; i < 20; i++) {
      el.dispatchEvent(new Event('scroll'));
      await vi.advanceTimersByTimeAsync(REST_MS / 2);
    }
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(done).toHaveBeenCalledOnce();
    stop();
  });
});
