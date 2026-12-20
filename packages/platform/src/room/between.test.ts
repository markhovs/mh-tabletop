import { describe, expect, it } from 'vitest';

import type { GameModule } from '../game';
import { DEFAULT_SETTINGS, type RoomSettings } from '../protocol';
import { type CounterState, counterGame } from '../testing/counter-game';
import { errorTo, testTable, viewsIn } from '../testing/table';
import { restoreRoom } from './core';

type AnyGame = GameModule<unknown, unknown, unknown>;

/** The counter game, telling each player who they are, and knowing only its own players. */
const strict = {
  ...counterGame,
  options: [
    {
      key: 'target',
      label: 'Target',
      kind: 'choice',
      choices: [
        { value: 10, label: '10' },
        { value: 20, label: '20' },
      ],
      default: 10,
    },
  ],
  create: (players: readonly string[], _seed: string, options: object) => ({
    ...counterGame.create(players, '', {}),
    options,
  }),
  viewFor(state: CounterState, viewer: string | null) {
    if (viewer !== null && !state.players.includes(viewer)) {
      throw new Error(`${viewer} is not in this game`);
    }
    return { viewer };
  },
} as unknown as AnyGame;

const settings = (t: ReturnType<typeof testTable>, by: string, to: RoomSettings) =>
  t.from(by, { t: 'settings', settings: to });

describe('between games', () => {
  it('seats a newcomer, who sees the last game as an onlooker and plays the next', () => {
    const t = testTable({ game: strict });
    t.playOut();
    const players = t.state().players;
    const joined = t.join('Dana');
    const dana = t.seat('Dana').id;
    const views = viewsIn(joined);
    expect(views.Dana).toMatchObject({ you: dana, players, game: { viewer: null } });
    expect(views.Ana?.game).toEqual({ viewer: t.seat('Ana').id });

    const next = t.from('Host', { t: 'rematch' });
    expect(t.state().players).toEqual(t.state().seats.map((s) => s.id));
    expect(t.state().players).toContain(dana);
    expect(viewsIn(next).Dana?.game).toEqual({ viewer: dana });
  });

  it('keeps newcomers out while a game runs', () => {
    const t = testTable();
    expect(errorTo(t.join('Dana'), 'conn-Dana')?.code).toBe('already_started');
  });

  it('fills up to the game’s maximum, not counting seats nobody sits in', () => {
    const t = testTable({ guests: ['Ana', 'Ben', 'Cy'] });
    t.playOut();
    expect(errorTo(t.join('Dana'), 'conn-Dana')?.code).toBe('room_full');
    t.from('Host', { t: 'remove', id: t.seat('Cy').id });
    expect(errorTo(t.join('Dana'), 'conn-Dana')).toBeNull();
    expect(errorTo(t.join('Eve'), 'conn-Eve')?.code).toBe('room_full');
  });

  it('lets the host change the settings for the next game, and nobody else', () => {
    const t = testTable({ game: strict });
    const longer = { ...DEFAULT_SETTINGS, options: { target: 20 } };
    expect(errorTo(settings(t, 'Host', longer), 'conn-Host')?.code).toBe(
      'already_started',
    );
    t.playOut();
    expect(errorTo(settings(t, 'Ana', longer), 'conn-Ana')?.code).toBe('not_host');
    settings(t, 'Host', longer);
    expect(t.state().settings).toEqual(longer);
    t.from('Host', { t: 'rematch' });
    expect(t.state().game).toMatchObject({ options: { target: 20 } });
  });

  it('hands a game what the ones before it passed on, across an update of the rules', () => {
    /** Counts how many games were finished, and is told by the next. */
    const counting = {
      ...counterGame,
      create: (
        players: readonly string[],
        _seed: string,
        _options: object,
        carried?: number | null,
      ) => ({ ...counterGame.create(players, '', {}), carried }),
      carryOver: (_: CounterState, before: number | null) => (before ?? 0) + 1,
    } as unknown as AnyGame;
    const t = testTable({ game: counting });
    const carried = () => (t.state().game as { carried: unknown }).carried;
    expect(carried()).toBeNull();
    t.playOut();
    t.from('Host', { t: 'rematch' });
    expect(carried()).toBe(1);
    t.playOut();
    t.from('Host', { t: 'rematch' });
    expect(carried()).toBe(2);
    // A game that an update ended passes nothing on; what was there before stays.
    t.update({ ...counting, version: 2 });
    t.from('Host', { t: 'rematch' });
    expect(carried()).toBe(2);
  });

  it('keeps the seat order for a rematch, with newcomers last', () => {
    const t = testTable();
    t.playOut();
    t.join('Dana');
    t.from('Host', { t: 'rematch' });
    expect(t.state().seats.map((s) => s.name)).toEqual(['Host', 'Ana', 'Ben', 'Dana']);
  });

  it('shuffles the seats at every start when the host wants them shuffled', () => {
    const t = testTable({
      settings: { seatOrder: 'random' },
      guests: ['Ana', 'Ben', 'Cy'],
    });
    const orders = new Set<string>();
    for (let game = 0; game < 10; game++) {
      orders.add(
        t
          .state()
          .seats.map((s) => s.name)
          .join(),
      );
      t.playOut();
      t.from('Host', { t: 'rematch' });
    }
    expect(orders.size).toBeGreaterThan(2);
  });
});

describe('the table’s password', () => {
  const hash = { salt: 'SALT', hash: 'HASH' };
  const set = (
    t: ReturnType<typeof testTable>,
    by: string,
    password: typeof hash | null,
  ) =>
    t.step({
      kind: 'password',
      conn: t.seat(by).conn ?? '',
      seatId: t.seat(by).id,
      password,
    });

  it('is the host’s to set before and between games, never during one', () => {
    const t = testTable({ started: false });
    const views = viewsIn(set(t, 'Host', hash));
    expect(views.Ana?.password).toBe(true);
    expect(JSON.stringify(views)).not.toMatch(/SALT|HASH/);
    expect(errorTo(set(t, 'Ana', null), 'conn-Ana')).toEqual({
      code: 'not_host',
      of: 'password',
    });
    t.ready();
    t.from('Host', { t: 'start' });
    expect(errorTo(set(t, 'Host', null), 'conn-Host')?.code).toBe('already_started');
    t.playOut();
    expect(viewsIn(set(t, 'Host', null)).Ana?.password).toBe(false);
  });

  it('is not for someone without a seat', () => {
    const t = testTable();
    const refused = t.step({ kind: 'password', conn: 'x', seatId: null, password: null });
    expect(errorTo(refused, 'x')?.code).toBe('bad_message');
  });

  it('is off in a room saved before there was one', () => {
    const t = testTable();
    const { password: _, ...older } = t.state();
    t.load(older, restoreRoom);
    expect(t.state().password).toBeNull();
  });
});

it('goes on with a game saved before newcomers could join between games', () => {
  const t = testTable({ game: strict });
  const { players: _, ...older } = t.state();
  t.load(older, restoreRoom);
  expect(t.state().players).toEqual(t.state().seats.map((s) => s.id));
  t.playOut();
  t.from('Host', { t: 'rematch' });
  expect(t.state().phase).toBe('playing');

  const lobby = testTable({ started: false });
  const { players: __, ...young } = lobby.state();
  lobby.load(young, restoreRoom);
  expect(lobby.state().players).toEqual([]);
});
