import { describe, expect, it } from 'vitest';

import { assertNoLeaks } from './leaks';

describe('assertNoLeaks', () => {
  it('names a secret found anywhere in the payload', () => {
    expect(() => assertNoLeaks({ a: ['x', { b: 'SECRET_1' }] }, ['SECRET_1'])).toThrow(
      /SECRET_1/,
    );
  });

  it('passes when no forbidden token appears', () => {
    expect(() =>
      assertNoLeaks({ a: ['x', { b: 'SECRET_1' }] }, ['SECRET_2']),
    ).not.toThrow();
  });
});
