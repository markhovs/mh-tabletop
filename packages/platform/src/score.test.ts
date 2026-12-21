import { describe, expect, it } from 'vitest';

import type { FinishedGame } from './protocol';
import { tallyOf } from './score';

const game = (number: number, players: string[], winners: string[]): FinishedGame => ({
  number,
  players: players.map((id) => ({ id, name: id.toUpperCase() })),
  winners,
  summary: null,
});

const seats = (...ids: string[]) => ids.map((id) => ({ id, name: `${id} now` }));

describe('the tally of a table', () => {
  it('counts wins and games for everyone who played, most wins first', () => {
    const rows = tallyOf(
      [game(1, ['a', 'b', 'c'], ['b']), game(2, ['a', 'b', 'c'], ['b', 'c'])],
      seats('a', 'b', 'c'),
    );
    expect(rows).toEqual([
      { id: 'b', name: 'b now', won: 2, played: 2, here: true },
      { id: 'c', name: 'c now', won: 1, played: 2, here: true },
      { id: 'a', name: 'a now', won: 0, played: 2, here: true },
    ]);
  });

  it('puts whoever needed fewer games first among equal wins, then keeps seat order', () => {
    const rows = tallyOf(
      [
        game(1, ['a', 'b'], ['a']),
        game(2, ['a', 'b', 'c'], ['c']),
        game(3, ['a', 'b', 'c'], []),
      ],
      seats('a', 'b', 'c'),
    );
    expect(rows.map((r) => r.id)).toEqual(['c', 'a', 'b']);
  });

  it('leaves out someone who sat down but hasn’t played yet', () => {
    expect(tallyOf([game(1, ['a', 'b'], ['a'])], seats('a', 'b', 'new'))).toHaveLength(2);
  });

  it('keeps someone who left, under the name they last played with', () => {
    const rows = tallyOf(
      [game(1, ['a', 'gone'], ['gone']), game(2, ['a', 'gone'], ['a'])],
      seats('a'),
    );
    expect(rows).toEqual([
      { id: 'a', name: 'a now', won: 1, played: 2, here: true },
      { id: 'gone', name: 'GONE', won: 1, played: 2, here: false },
    ]);
  });

  it('is empty before any game has finished', () => {
    expect(tallyOf([], seats('a'))).toEqual([]);
  });
});
