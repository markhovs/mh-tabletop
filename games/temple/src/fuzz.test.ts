import { fuzzGame } from '@mh-tabletop/platform/testing';
import { expect, it } from 'vitest';

import { temple } from './index';

it.each([3, 4, 5, 6, 7, 8, 9, 10])(
  'plays and replays three hundred random games with %i players',
  (players) => {
    expect(() =>
      fuzzGame(temple, { games: 300, players, seed: `temple-${players}` }),
    ).not.toThrow();
  },
);
