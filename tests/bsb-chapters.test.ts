import { beforeEach, describe, expect, it } from 'vitest';
import { bookInfo } from '@/io/books';
import { useAppStore } from '@/state/store';

describe('English chapter counts', () => {
  beforeEach(() => localStorage.clear());

  it('differ from the Hebrew only in Joel and Malachi', () => {
    expect([bookInfo('ot', 29)?.chapters, bookInfo('ot', 29, 'bsb')?.chapters]).toEqual([4, 3]);
    expect([bookInfo('ot', 39)?.chapters, bookInfo('ot', 39, 'bsb')?.chapters]).toEqual([3, 4]);
    expect(bookInfo('ot', 1, 'bsb')).toBe(bookInfo('ot', 1));
  });

  it('keep an edition switch inside the book', () => {
    const { navigate } = useAppStore.getState();
    navigate('ot', 39, 4, undefined, 'bsb');
    expect(useAppStore.getState().chapter).toBe(4);
    navigate('ot', 39, 4, undefined, 'hebrew');
    expect(useAppStore.getState().chapter).toBe(3);
    navigate('ot', 29, 4, undefined, 'bsb');
    expect(useAppStore.getState().chapter).toBe(3);
  });
});
