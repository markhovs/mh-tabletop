import { fuzzGame } from '@mh-tabletop/platform/testing';
import { expect, it } from 'vitest';

import { sandboxGame } from './index';

it.each([
  [1, 2],
  [5, 2],
  [5, 8],
  [5, 10],
])('plays and replays games of %i rounds with %i players', (rounds, players) => {
  expect(() =>
    fuzzGame(sandboxGame, { games: 100, players, seed: 'rounds', options: { rounds } }),
  ).not.toThrow();
});

it('plays a thousand random five-player games and replays each exactly', () => {
  expect(() =>
    fuzzGame(sandboxGame, { games: 1000, players: 5, seed: 'sbx' }),
  ).not.toThrow();
});
