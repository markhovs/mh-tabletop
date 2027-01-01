import { describe, expect, it } from 'vitest';

import type { GameModule } from '../game';
import { PROTOCOL_VERSION } from '../protocol';
import { tallyOf } from '../score';
import { type CounterState, counterGame } from '../testing/counter-game';
import { testTable, viewsIn } from '../testing/table';
import { MAX_SCORES, restoreRoom } from './core';
import type { SavedRoom } from './types';

type AnyGame = GameModule<unknown, unknown, unknown>;
type Table = ReturnType<typeof testTable>;

/** The counter game, remembering how far each game counted. */
const remembering = {
  ...counterGame,
  summarize: (state: CounterState) => ({ total: state.total }),
} as unknown as AnyGame;

const id = (t: Table, name: string) => t.seat(name).id;

describe('the score at a table', () => {
  it('keeps every finished game: who played, under which name, and who won', () => {
    const t = testTable();
    t.playOut();
    const winner = t.state().seats.find((s) => s.id === t.state().scores[0]?.winners[0]);
    expect(t.state().scores).toEqual([
      {
        number: 1,
        players: [
          { id: id(t, 'Host'), name: 'Host' },
          { id: id(t, 'Ana'), name: 'Ana' },
          { id: id(t, 'Ben'), name: 'Ben' },
        ],
        winners: [winner?.id],
        summary: null,
      },
    ]);
    t.from('Host', { t: 'rematch' });
    t.playOut();
    expect(t.state().scores.map((g) => g.number)).toEqual([1, 2]);
  });

  it('keeps what the game wants remembered of each one', () => {
    const t = testTable({ game: remembering });
    t.playOut();
    expect(t.state().scores[0]?.summary).toEqual({ total: 10 });
  });

  it('stays with whoever played, not with the seat someone new takes', () => {
    const summing = {
      ...counterGame,
      summarize: () => ({ best: anas }),
    } as unknown as AnyGame;
    const t = testTable({ game: summing });
    const anas = id(t, 'Ana');
    t.playOut();
    t.from('Host', { t: 'rematch' });
    t.from('Host', { t: 'remove', id: anas });
    t.stranger('conn-Dana', {
      t: 'claim',
      v: PROTOCOL_VERSION,
      page: 'page-Dana',
      seatId: anas,
      name: 'Dana',
    });
    t.answer('Host', true);
    t.playOut();
    const [first, second] = t.state().scores;
    const gone = first?.players.find(({ name }) => name === 'Ana')?.id;
    expect(gone).not.toBe(anas);
    expect(first?.summary).toEqual({ best: gone });
    expect(second?.players).toContainEqual({ id: anas, name: 'Dana' });
    const rows = tallyOf(t.state().scores, t.state().seats);
    expect(rows.find(({ name }) => name === 'Dana')).toMatchObject({ played: 1 });
    expect(rows.find(({ name }) => name === 'Ana')).toMatchObject({
      played: 1,
      here: false,
    });
  });

  it('counts a game the clock finished like any other', () => {
    const timed = { ...counterGame, autoMove: () => ({ add: 3 }) } as unknown as AnyGame;
    const t = testTable({ game: timed, settings: { turnTimerSec: 30 } });
    t.wait(3_600_000);
    expect(t.state().phase).toBe('finished');
    expect(t.state().scores).toHaveLength(1);
  });

  it('leaves out a game an update ended', () => {
    const t = testTable({ game: { ...counterGame, version: 1 } as unknown as AnyGame });
    t.from('Host', { t: 'intent', intent: { add: 1 } });
    t.update({ ...counterGame, version: 2 } as unknown as AnyGame);
    t.from('Host', { t: 'ready', ready: true });
    expect(t.state()).toMatchObject({ phase: 'finished', endedBy: 'update' });
    expect(t.state().scores).toEqual([]);
  });

  it('is shown between games, to players and watchers, but not sent during one', () => {
    const t = testTable();
    t.playOut();
    t.from('Host', { t: 'rematch' });
    const mover = t
      .state()
      .seats.find(
        (s) => s.id === counterGame.activePlayers(t.state().game as CounterState)[0],
      );
    const during = viewsIn(
      t.from(mover?.name ?? '', { t: 'intent', intent: { add: 1 } }),
    );
    expect(during.Host?.scores).toEqual([]);
    t.playOut();
    const after = viewsIn(
      t.stranger('conn-Zoe', {
        t: 'watch',
        v: PROTOCOL_VERSION,
        page: 'page-Zoe',
        name: 'Zoe',
      }),
    );
    expect(after.Ana?.scores).toHaveLength(2);
    expect(after['']?.scores).toHaveLength(2);
  });

  it('keeps the last hundred games', () => {
    const t = testTable({ started: false });
    const game = (number: number) => ({
      number,
      players: [],
      winners: [],
      summary: null,
    });
    t.load(
      {
        ...t.state(),
        scores: Array.from({ length: MAX_SCORES }, (_, i) => game(i + 1)),
      },
      restoreRoom,
    );
    t.ready();
    t.from('Host', { t: 'start' });
    t.playOut();
    const numbers = t.state().scores.map((g) => g.number);
    expect(numbers).toHaveLength(MAX_SCORES);
    expect(numbers[0]).toBe(2);
    expect(numbers.at(-1)).toBe(t.state().gameNumber);
  });

  it('starts empty in a room saved before there were scores', () => {
    const t = testTable({ started: false });
    const { scores: _, ...older } = t.state();
    t.load(older as SavedRoom, restoreRoom);
    expect(t.state().scores).toEqual([]);
  });
});
