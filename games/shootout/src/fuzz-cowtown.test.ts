import { fuzzGame } from '@mh-tabletop/platform/testing';
import { describe, expect, it } from 'vitest';

import { buildDeck } from './deck';
import { checked } from './fuzzing';
import { setsOf } from './options';

describe('random games with Cowtown', () => {
  it.each([
    [3, false],
    [4, false],
    [5, false],
    [6, false],
    [7, false],
    [8, false],
    [6, true],
  ])(
    'with %i players (simple: %s) lose no card, finish, and replay exactly',
    (players, simple) => {
      const options = { simple, cowtown: true };
      const deck = buildDeck(simple, setsOf(options)).sort();
      expect(() =>
        fuzzGame(checked(deck), {
          games: 60,
          players,
          seed: `shootout-${players}-cowtown`,
          options,
        }),
      ).not.toThrow();
    },
  );
});
