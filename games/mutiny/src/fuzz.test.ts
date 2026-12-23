import { fuzzGame } from '@mh-tabletop/platform/testing';
import { expect, it } from 'vitest';

import { mutiny } from './rules';

it.each([2, 3, 4, 5, 6])(
  'plays and replays three hundred random games with %i players',
  (players) => {
    expect(() =>
      fuzzGame(mutiny, { games: 300, players, seed: `mutiny-${players}` }),
    ).not.toThrow();
  },
);

it('plays and replays three hundred games of two who choose', () => {
  const options = { pick: true };
  expect(() =>
    fuzzGame(mutiny, { games: 300, players: 2, seed: 'mutiny-pick', options }),
  ).not.toThrow();
});
