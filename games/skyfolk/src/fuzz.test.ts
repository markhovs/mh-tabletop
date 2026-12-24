import { fuzzGame } from '@mh-tabletop/platform/testing';
import { expect, it } from 'vitest';

import { skyfolk } from './rules';

it.each([
  { players: 3, board: 'free' },
  { players: 4, board: 'balanced' },
  { players: 3, board: 'first' },
  { players: 4, board: 'first' },
])('plays and replays random games: $players players, $board', ({ players, board }) => {
  expect(() =>
    fuzzGame(skyfolk, {
      games: 40,
      players,
      seed: `skyfolk-${players}`,
      options: { board },
    }),
  ).not.toThrow();
});
