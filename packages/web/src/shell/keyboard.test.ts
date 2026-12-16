import { describe, expect, it } from 'vitest';

import { keyboardInset } from './keyboard';

describe('keyboardInset', () => {
  it('is the height the on-screen keyboard covers', () => {
    expect(keyboardInset(800, { height: 500, offsetTop: 0 })).toBe(300);
  });

  it('allows for a visual viewport scrolled down by the browser', () => {
    expect(keyboardInset(800, { height: 500, offsetTop: 120 })).toBe(180);
  });

  it('is zero with no keyboard, never negative', () => {
    expect(keyboardInset(800, { height: 800, offsetTop: 0 })).toBe(0);
    expect(keyboardInset(800, { height: 820, offsetTop: 0 })).toBe(0);
  });
});
