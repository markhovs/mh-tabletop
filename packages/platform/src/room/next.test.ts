import { describe, expect, it } from 'vitest';

import { PROTOCOL_VERSION } from '../protocol';
import { counterGame } from '../testing/counter-game';
import { errorTo, testTable, viewsIn } from '../testing/table';
import { restoreRoom } from './core';
import type { RoomResult } from './types';

type Table = ReturnType<typeof testTable>;

const watch = (t: Table, name: string, next = false, conn = `conn-${name}`) =>
  t.stranger(conn, {
    t: 'watch',
    v: PROTOCOL_VERSION,
    page: `page-${name}`,
    name,
    ...(next ? { next: true as const } : {}),
  });
const wish = (t: Table, name: string, join = true) =>
  t.stranger(`conn-${name}`, { t: 'next', join });
const seats = (t: Table) => t.state().seats.flatMap((s) => (s.open ? [] : [s.name]));
const watchers = (t: Table) => t.state().watchers.map((w) => w.name);

/** Plays all but the last move, then the last one, for what it brings. */
function lastMove(t: Table): RoomResult {
  for (;;) {
    const before = t.state();
    const id = counterGame.activePlayers(before.game as never)[0] ?? '';
    const name = before.seats.find((s) => s.id === id)?.name ?? '';
    const [intent] = counterGame.legalIntents(before.game as never, id);
    const result = t.from(name, { t: 'intent', intent });
    if (t.state().phase === 'finished') return result;
  }
}

describe('a watcher who wants to play the next game', () => {
  it('gets a seat with the owl they brought', () => {
    const t = testTable();
    const taken = t.state().seats.map(({ owl }) => owl.colour);
    const colour = [0, 1, 2, 3].find((c) => !taken.includes(c)) ?? 0;
    const owl = { ...t.seat('Ana').owl, colour };
    t.stranger('conn-Cy', {
      t: 'watch',
      v: PROTOCOL_VERSION,
      page: 'page-Cy',
      name: 'Cy',
      owl,
      next: true,
    });
    t.playOut();
    expect(t.seat('Cy').owl).toEqual(owl);
  });

  it('says so to everyone, and can think again', () => {
    const t = testTable();
    watch(t, 'Cy');
    expect(viewsIn(wish(t, 'Cy')).Ana?.watchers).toMatchObject([
      { name: 'Cy', next: true },
    ]);
    expect(viewsIn(wish(t, 'Cy', false)).Ana?.watchers).toMatchObject([
      { name: 'Cy', next: false },
    ]);
    t.playOut();
    expect(seats(t)).toEqual(['Host', 'Ana', 'Ben']);
    expect(watchers(t)).toEqual(['Cy']);
  });

  it('has a seat the moment the game ends, before any rematch', () => {
    const t = testTable();
    watch(t, 'Wim');
    watch(t, 'Cy');
    wish(t, 'Cy');
    const result = lastMove(t);
    const cy = t.seat('Cy');
    expect(result.seated).toEqual([{ conn: 'conn-Cy', seatId: cy.id }]);
    // The seat's secret goes to its own connection, before the first view of it.
    expect(result.out[0]).toEqual({
      to: { conn: 'conn-Cy' },
      msg: { t: 'welcome', seatId: cy.id, seatSecret: cy.secret },
    });
    expect(JSON.stringify(result.out.slice(1))).not.toContain(cy.secret);
    expect(viewsIn(result).Cy).toMatchObject({ phase: 'finished', you: cy.id });
    expect(watchers(t)).toEqual(['Wim']);
    t.from('Host', { t: 'rematch' });
    expect(t.state().players).toContain(cy.id);
  });

  it('gets no seat at a full table, and keeps waiting for one', () => {
    const four = { ...counterGame, maxPlayers: 4 } as never;
    const t = testTable({ game: four });
    for (const name of ['Cy', 'Dee']) {
      watch(t, name);
      wish(t, name);
    }
    t.playOut();
    // Whoever watched first comes first.
    expect(seats(t)).toEqual(['Host', 'Ana', 'Ben', 'Cy']);
    expect(watchers(t)).toEqual(['Dee']);
    t.from('Ben', { t: 'leave' });
    expect(seats(t)).toEqual(['Host', 'Ana', 'Cy', 'Dee']);
    expect(watchers(t)).toEqual([]);
  });

  it('also gets a seat when the game is cut short', () => {
    const t = testTable();
    watch(t, 'Cy');
    wish(t, 'Cy');
    for (const name of ['Host', 'Ana', 'Ben']) t.away(name);
    t.wait(10 * 60_000);
    t.step({ kind: 'abandon' });
    expect(seats(t)).toContain('Cy');
    expect(t.host()).toBe('Cy');
  });

  it('runs the table when everyone else leaves as they get their seat', () => {
    const t = testTable({ game: { ...counterGame, maxPlayers: 3 } as never });
    watch(t, 'Cy');
    wish(t, 'Cy');
    t.playOut();
    for (const name of ['Ana', 'Ben', 'Host']) t.from(name, { t: 'leave' });
    expect(seats(t)).toEqual(['Cy']);
    expect(t.host()).toBe('Cy');
    expect(t.state().ownerSeatId).toBe(t.seat('Cy').id);
  });

  it('keeps the wish through a lost connection', () => {
    const t = testTable();
    watch(t, 'Cy');
    wish(t, 'Cy');
    t.step({ kind: 'disconnect', seatId: null, conn: 'conn-Cy' });
    watch(t, 'Cy', true, 'conn-Cy-again');
    expect(t.state().watchers).toMatchObject([{ name: 'Cy', next: true }]);
    // Away as the game ended: seated on coming back.
    t.step({ kind: 'disconnect', seatId: null, conn: 'conn-Cy-again' });
    t.playOut();
    expect(seats(t)).not.toContain('Cy');
    const back = watch(t, 'Cy', true, 'conn-Cy-3');
    expect(back.seated).toEqual([{ conn: 'conn-Cy-3', seatId: t.seat('Cy').id }]);
    expect(watchers(t)).toEqual([]);
  });

  it('is away when their connection was lost before the seat reached them', () => {
    const t = testTable();
    watch(t, 'Cy');
    wish(t, 'Cy');
    t.playOut();
    // The room only hears of it as someone without a seat.
    t.step({ kind: 'disconnect', seatId: null, conn: 'conn-Cy' });
    expect(t.seat('Cy')).toMatchObject({ connected: false, conn: null });
  });

  it('comes back to the seat they were given, not to a second one', () => {
    const t = testTable();
    watch(t, 'Cy');
    wish(t, 'Cy');
    t.playOut();
    t.step({ kind: 'disconnect', seatId: null, conn: 'conn-Cy' });
    const { id } = t.seat('Cy');
    t.from('Host', { t: 'rematch' });
    const back = watch(t, 'Cy', true, 'conn-Cy-again');
    expect(back.bind).toEqual({ conn: 'conn-Cy-again', seatId: id });
    expect(seats(t)).toEqual(['Host', 'Ana', 'Ben', 'Cy']);
    expect(watchers(t)).toEqual([]);
  });

  it('has to be watching to ask', () => {
    const t = testTable();
    expect(errorTo(wish(t, 'Cy'), 'conn-Cy')?.code).toBe('bad_message');
    const before = t.state();
    expect(errorTo(t.from('Ana', { t: 'next', join: true }), 'conn-Ana')?.code).toBe(
      'bad_message',
    );
    expect(t.state()).toBe(before);
  });

  it('has not asked at tables saved before one could', () => {
    const t = testTable();
    watch(t, 'Cy');
    const saved = t.state();
    t.load(
      { ...saved, watchers: saved.watchers.map(({ next: _, ...w }) => w) },
      restoreRoom,
    );
    expect(t.state().watchers).toMatchObject([{ name: 'Cy', next: false }]);
  });
});
