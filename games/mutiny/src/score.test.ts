import type { FinishedGame } from '@mh-tabletop/platform';
import { expect, it } from 'vitest';

import { gamesOf } from './score';

const game = (number: number, players: string[], winner: string): FinishedGame => ({
  number,
  players: players.map((id) => ({ id, name: id })),
  winners: [winner],
  summary: null,
});

it('counts only the games someone played', () => {
  const games = [
    game(1, ['ana', 'ben'], 'ana'),
    game(2, ['ben', 'cy'], 'cy'),
    game(3, ['ana', 'ben', 'cy'], 'ben'),
  ];
  expect(gamesOf(games, 'ana')).toEqual([true, false]);
  expect(gamesOf(games, 'ben')).toEqual([false, false, true]);
  expect(gamesOf(games, 'eve')).toEqual([]);
});
