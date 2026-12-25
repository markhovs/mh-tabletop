import { fuzzGame } from '@mh-tabletop/platform/testing';
import { expect, it } from 'vitest';

import { skyfolk } from './rules';

// Games on the larger island are long, so they have a file of their own.
it.each([
  { players: 5, board: 'free' },
  { players: 6, board: 'balanced' },
  { players: 5, board: 'first' },
  { players: 6, board: 'first' },
])('plays and replays random games: $players players, $board', ({ players, board }) => {
  expect(() =>
    fuzzGame(skyfolk, {
      games: 12,
      players,
      seed: `skyfolk-${players}`,
      options: { board },
    }),
  ).not.toThrow();
});
