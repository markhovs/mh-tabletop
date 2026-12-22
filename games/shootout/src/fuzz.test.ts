import { fuzzGame } from '@mh-tabletop/platform/testing';
import { describe, expect, it } from 'vitest';

import { buildDeck } from './deck';
import { checked } from './fuzzing';

describe('random games of the base game', () => {
  it.each([
    [4, false],
    [5, false],
    [6, false],
    [7, false],
    [5, true],
  ])(
    'with %i players (simple: %s) lose no card, finish, and replay exactly',
    (players, simple) => {
      const deck = buildDeck(simple, ['base']).sort();
      expect(() =>
        fuzzGame(checked(deck), {
          games: 60,
          players,
          seed: `shootout-${players}`,
          options: { simple },
        }),
      ).not.toThrow();
    },
  );
});
