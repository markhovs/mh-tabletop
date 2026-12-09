import { fuzzGame } from '@mh-tabletop/platform/testing';
import { expect, it } from 'vitest';

import { sandboxGame } from './index';

it('plays a thousand random five-player games and replays each exactly', () => {
  expect(() =>
    fuzzGame(sandboxGame, { games: 1000, players: 5, seed: 'sbx' }),
  ).not.toThrow();
});
