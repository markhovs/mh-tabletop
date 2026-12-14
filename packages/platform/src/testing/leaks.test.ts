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

  it('finds a secret inside a sentence', () => {
    expect(() => assertNoLeaks({ log: 'p2 drew c37.' }, ['c37'])).toThrow(/c37/);
  });

  it('ignores a secret that is only part of a longer identifier', () => {
    expect(() => assertNoLeaks({ seat: 'seat_abc37x' }, ['c37'])).not.toThrow();
  });
});
