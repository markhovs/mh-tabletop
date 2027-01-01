import { describe, expect, it } from 'vitest';
import { owlFor } from './owl';
import type { FinishedGame } from './protocol';
import { tallyOf, whoPlayed } from './score';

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

it('still names someone who left after the game, in turn order', () => {
  const owl = owlFor('a');
  const seat = { owl, connected: true, ready: false, open: false };
  const room = {
    players: ['b', 'a', 'c'],
    // One left, and someone else has sat down for the next game.
    seats: [
      { ...seat, id: 'a', name: 'Ana' },
      { ...seat, id: 'c', name: 'Cy' },
      { ...seat, id: 'd', name: 'Dana' },
    ],
    scores: [game(1, ['a', 'b', 'c'], ['b'])],
  };
  expect(whoPlayed(room).map(({ name }) => name)).toEqual(['B', 'Ana', 'Cy']);
  expect(whoPlayed(room)[0]?.owl).toEqual(owlFor('b'));
  // Without a score nothing is known of them any more.
  expect(whoPlayed({ ...room, scores: [] }).map(({ id }) => id)).toEqual(['a', 'c']);
});
