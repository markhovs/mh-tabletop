import { fuzzGame } from '@mh-tabletop/platform/testing';
import { describe, expect, it } from 'vitest';

import { buildDeck } from './deck';
import { checked } from './fuzzing';
import { setsOf } from './options';

describe('random games with a deck of events', () => {
  it.each(
    (['town', 'wild', 'both'] as const).flatMap((deck) =>
      (
        [
          [3, true],
          [4, false],
          [5, true],
          [6, false],
          [7, true],
          [8, true],
        ] as const
      ).map(([players, cowtown]) => [deck, players, cowtown] as const),
    ),
  )('%s with %i players (Cowtown: %s)', (deck, players, cowtown) => {
    const options = { events: deck, cowtown };
    expect(() =>
      fuzzGame(checked(buildDeck(false, setsOf(options)).sort()), {
        games: 25,
        players,
        seed: `events-${deck}`,
        options,
      }),
    ).not.toThrow();
  });
});
