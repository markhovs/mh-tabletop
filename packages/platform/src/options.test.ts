import { describe, expect, expectTypeOf, it } from 'vitest';

import { type GameOption, optionsAllowed, readOptions } from './options';

const list = [
  {
    key: 'rounds',
    label: 'Rounds',
    kind: 'choice',
    choices: [
      { value: 1, label: '1' },
      { value: 3, label: '3' },
    ],
    default: 3,
  },
  { key: 'jokers', label: 'Jokers', kind: 'toggle', default: false },
] as const satisfies readonly GameOption[];

describe('readOptions', () => {
  it('gives every option its default', () => {
    expect(readOptions(list, {})).toEqual({ rounds: 3, jokers: false });
  });

  it('keeps allowed values', () => {
    expect(readOptions(list, { rounds: 1, jokers: true })).toEqual({
      rounds: 1,
      jokers: true,
    });
  });

  it('falls back for a value the game doesn’t offer, and drops what it doesn’t know', () => {
    expect(readOptions(list, { rounds: 99, jokers: 'yes', other: 1 })).toEqual({
      rounds: 3,
      jokers: false,
    });
  });

  it('knows each option’s own values', () => {
    expectTypeOf(readOptions(list, {})).toEqualTypeOf<{
      readonly rounds: 1 | 3;
      readonly jokers: boolean;
    }>();
  });
});

describe('optionsAllowed', () => {
  it('accepts any part of what the game offers', () => {
    expect(optionsAllowed(list, {})).toBe(true);
    expect(optionsAllowed(list, { rounds: 1 })).toBe(true);
    expect(optionsAllowed(list, { rounds: 3, jokers: true })).toBe(true);
  });

  it.each([
    ['an option the game doesn’t have', { speed: 1 }],
    ['a value it doesn’t offer', { rounds: 2 }],
    ['a value of another type', { rounds: '3' }],
    ['a number for a toggle', { jokers: 1 }],
  ])('turns away %s', (_what, given) => {
    expect(optionsAllowed(list, given)).toBe(false);
  });

  it('is not fooled by names every object has', () => {
    expect(optionsAllowed([], { constructor: 1 })).toBe(false);
  });
});
