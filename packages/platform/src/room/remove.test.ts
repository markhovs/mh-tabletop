import { describe, expect, it } from 'vitest';

import type { GameModule } from '../game';
import { PROTOCOL_VERSION } from '../protocol';
import { type CounterState, counterGame } from '../testing/counter-game';
import { errorTo, testTable, viewsIn } from '../testing/table';
import { restoreRoom } from './core';

type Table = ReturnType<typeof testTable>;

const remove = (t: Table, by: string, name: string) =>
  t.from(by, { t: 'remove', id: t.seat(name).id });

/** A newcomer asks for a seat nobody sits in. */
const askFor = (t: Table, name: string, as?: string) =>
  t.stranger('conn-new', {
    t: 'claim',
    v: PROTOCOL_VERSION,
    page: 'page-new',
    seatId: t.seat(name).id,
    ...(as === undefined ? {} : { name: as }),
  });

const total = (t: Table) => (t.state().game as CounterState).total;

describe('removing a player', () => {
  it('takes the seat away in the lobby, and tells the one removed', () => {
    const t = testTable({ started: false });
    const { conn, secret } = t.seat('Ben');
    const result = remove(t, 'Host', 'Ben');
    expect(t.state().seats.map((s) => s.name)).toEqual(['Host', 'Ana']);
    expect(errorTo(result, conn ?? '')).toEqual({ code: 'removed', of: null });
    expect(result.drop).toEqual([conn]);
    expect(errorTo(t.rejoin('conn-back', secret), 'conn-back')?.code).toBe('bad_secret');
  });

  it('is the host’s alone, and not for the host', () => {
    const t = testTable({ started: false });
    const before = t.state();
    expect(errorTo(remove(t, 'Ana', 'Ben'), 'conn-Ana')?.code).toBe('not_host');
    expect(errorTo(remove(t, 'Host', 'Host'), 'conn-Host')?.code).toBe('illegal');
    expect(t.state()).toBe(before);
  });

  it('comes too late without harm', () => {
    const t = testTable({ started: false });
    const { id } = t.seat('Ben');
    t.from('Ben', { t: 'leave' });
    const before = t.state();
    expect(t.from('Host', { t: 'remove', id }).out).toEqual([]);
    expect(t.state()).toBe(before);
  });

  it('keeps the seat in a running game, with nobody in it', () => {
    const t = testTable();
    const { secret, id } = t.seat('Ben');
    const result = remove(t, 'Host', 'Ben');
    expect(t.seat('Ben')).toMatchObject({ id, open: true, connected: false, conn: null });
    expect(viewsIn(result).Ana?.seats.map((s) => s.open)).toEqual([false, false, true]);
    expect(errorTo(t.rejoin('conn-back', secret), 'conn-back')?.code).toBe('bad_secret');
  });

  it('shows nobody the seat’s secrets, old or new', () => {
    const t = testTable();
    const { secret } = t.seat('Ben');
    const sent = JSON.stringify(remove(t, 'Host', 'Ben').out);
    expect(sent).not.toContain(secret);
    expect(sent).not.toContain(t.seat('Ben').secret);
  });

  it('works on an owner who is away, whose role then stays with the stand-in', () => {
    const t = testTable();
    t.away('Host');
    t.wait(60_000);
    remove(t, 'Ana', 'Host');
    expect(t.state().ownerSeatId).toBe(t.seat('Ana').id);
    expect(t.host()).toBe('Ana');
  });

  it('turns away whoever was asking for that seat', () => {
    const t = testTable();
    t.away('Ben');
    t.claim('conn-tablet', t.seat('Ben').id);
    const result = remove(t, 'Host', 'Ben');
    expect(result.out).toContainEqual({
      to: { conn: 'conn-tablet' },
      msg: {
        t: 'error',
        code: 'not_away',
        message: 'That player is no longer at this table.',
        of: 'claim',
      },
    });
    expect(t.state().claims).toEqual([]);
  });
});

describe('a seat nobody sits in', () => {
  it('plays by itself two seconds into its turn, also with every timer off', () => {
    const t = testTable({ settings: { turnTimerSec: 0, disconnectGraceSec: 0 } });
    remove(t, 'Host', 'Ana');
    t.from('Host', { t: 'intent', intent: { add: 3 } });
    expect(t.wait(1_999)).toEqual([]);
    expect(total(t)).toBe(3);
    // The counter game has no automatic move: its first legal one, adding 1.
    t.wait(1);
    expect(total(t)).toBe(4);
    expect(t.state().turn?.deadline).toBeNull();
  });

  it('counts its two seconds from the removal when it was already its turn', () => {
    const t = testTable();
    t.from('Host', { t: 'intent', intent: { add: 1 } });
    t.wait(50_000);
    remove(t, 'Host', 'Ana');
    expect(t.wait(1_999)).toEqual([]);
    t.wait(1);
    expect(total(t)).toBe(2);
  });

  it('plays the game’s own automatic move when it has one', () => {
    const game = {
      ...counterGame,
      autoMove: () => ({ add: 2 }),
    } as unknown as GameModule<unknown, unknown, unknown>;
    const t = testTable({ game });
    remove(t, 'Host', 'Ana');
    t.from('Host', { t: 'intent', intent: { add: 1 } });
    t.wait(2_000);
    expect(total(t)).toBe(3);
  });

  it('takes as long as the game needs to show what led up to its move', () => {
    const game = {
      ...counterGame,
      standInPace: ({ total }: { total: number }) => total * 5_000,
    } as unknown as GameModule<unknown, unknown, unknown>;
    const t = testTable({ game });
    remove(t, 'Host', 'Ana');
    t.from('Host', { t: 'intent', intent: { add: 2 } });
    expect(t.wait(9_999)).toEqual([]);
    t.wait(1);
    expect(total(t)).toBe(3);
  });

  it('waits with the rest while nobody is here', () => {
    const t = testTable({ guests: ['Ana'] });
    remove(t, 'Host', 'Ana');
    t.from('Host', { t: 'intent', intent: { add: 1 } });
    t.away('Host');
    expect(t.wait(600_000)).toEqual([]);
    expect(total(t)).toBe(1);
  });

  it('is left out of the next game, which may then need more players', () => {
    const t = testTable();
    remove(t, 'Host', 'Ben');
    t.playOutWithTimers();
    t.from('Host', { t: 'rematch' });
    expect(t.state().phase).toBe('playing');
    expect(t.state().seats.map((s) => s.name)).toEqual(['Host', 'Ana']);
    remove(t, 'Host', 'Ana');
    t.playOutWithTimers();
    const refused = t.from('Host', { t: 'rematch' });
    expect(errorTo(refused, 'conn-Host')?.code).toBe('not_ready');
  });

  it('ends the wait for it when the next game starts without it', () => {
    const t = testTable();
    remove(t, 'Host', 'Ben');
    askFor(t, 'Ben', 'Zoe');
    t.playOutWithTimers();
    expect(t.state().claims).toHaveLength(1);
    const next = t.from('Host', { t: 'rematch' });
    expect(t.state()).toMatchObject({ phase: 'playing', claims: [] });
    expect(errorTo(next, 'conn-new')).toEqual({ code: 'not_away', of: 'claim' });
  });

  it('keeps a player’s own request across a rematch', () => {
    const t = testTable();
    t.playOut();
    t.away('Ben');
    t.claim('conn-tablet', t.seat('Ben').id);
    t.from('Host', { t: 'rematch' });
    t.answer('Host', true);
    expect(t.seat('Ben').conn).toBe('conn-tablet');
  });

  it('leaves nothing behind of a newcomer who never played', () => {
    const t = testTable();
    t.playOut();
    t.join('Dana');
    remove(t, 'Host', 'Dana');
    expect(t.state().seats.map((s) => s.name)).toEqual(['Host', 'Ana', 'Ben']);
  });

  it('keeps the name of someone removed after the game, for the result', () => {
    const t = testTable();
    t.playOut();
    remove(t, 'Host', 'Ben');
    expect(t.seat('Ben').open).toBe(true);
    t.from('Host', { t: 'rematch' });
    expect(t.state().seats.map((s) => s.name)).toEqual(['Host', 'Ana']);
  });
});

describe('leaving after the game', () => {
  it('keeps the name for the result, and leaves the seat out of the next game', () => {
    const t = testTable();
    t.playOut();
    const { secret } = t.seat('Ben');
    t.from('Ben', { t: 'leave' });
    expect(t.seat('Ben')).toMatchObject({ open: true, connected: false });
    // They gave the seat up: what they had no longer opens it.
    expect(errorTo(t.rejoin('conn-later', secret), 'conn-later')?.code).toBe(
      'bad_secret',
    );
    t.from('Host', { t: 'rematch' });
    expect(t.state().seats.map((s) => s.name)).toEqual(['Host', 'Ana']);
  });

  it('lets them come back under their own name', () => {
    const t = testTable();
    t.playOut();
    t.from('Ben', { t: 'leave' });
    t.join('Ben', 'conn-later');
    t.from('Host', { t: 'rematch' });
    expect(t.state().seats.map((s) => s.name)).toEqual(['Host', 'Ana', 'Ben']);
  });

  it('takes the seat of someone who had no part in the game away', () => {
    const t = testTable();
    t.playOut();
    t.join('Dana');
    t.from('Dana', { t: 'leave' });
    expect(t.state().seats.map((s) => s.name)).toEqual(['Host', 'Ana', 'Ben']);
  });
});

describe('taking a seat nobody sits in', () => {
  it('asks the host, by the newcomer’s name', () => {
    const t = testTable();
    remove(t, 'Host', 'Ben');
    const asked = askFor(t, 'Ben', 'Dana');
    expect(viewsIn(asked).Host?.claims).toEqual([
      { id: expect.any(String), seatId: t.seat('Ben').id, name: 'Dana' },
    ]);
    expect(viewsIn(asked).Ana?.claims).toEqual([]);
  });

  it('seats them under their own name once allowed', () => {
    const t = testTable();
    const { id } = t.seat('Ben');
    remove(t, 'Host', 'Ben');
    askFor(t, 'Ben', 'Dana');
    const result = t.answer('Host', true);
    expect(result.bind).toEqual({ conn: 'conn-new', seatId: id });
    expect(t.seat('Dana')).toMatchObject({ id, open: false, connected: true });
    // Nobody moved to another device.
    expect(t.state().moves).toEqual([]);
  });

  it('numbers a name that is taken, but not for the one who left it', () => {
    const t = testTable();
    remove(t, 'Host', 'Ben');
    askFor(t, 'Ben', 'Ana');
    t.answer('Host', true);
    expect(t.state().seats.map((s) => s.name)).toEqual(['Host', 'Ana', 'Ana 2']);
    remove(t, 'Host', 'Ana 2');
    askFor(t, 'Ana 2', 'Ana 2');
    t.answer('Host', true);
    expect(t.seat('Ana 2').open).toBe(false);
  });

  it('puts the newcomer last in line for the host role', () => {
    const t = testTable();
    remove(t, 'Host', 'Ana');
    t.stranger('conn-new', {
      t: 'claim',
      v: PROTOCOL_VERSION,
      page: 'page-new',
      seatId: t.seat('Ana').id,
      name: 'Dana',
    });
    t.wait(1_000);
    t.answer('Host', true);
    t.from('Host', { t: 'leave' });
    expect(t.host()).toBe('Ben');
  });

  it('is up to the host alone, also while the host is away for a moment', () => {
    const t = testTable();
    remove(t, 'Host', 'Ben');
    t.away('Host');
    const asked = askFor(t, 'Ben', 'Ben');
    expect(viewsIn(asked).Ana?.claims).toEqual([]);
    expect(errorTo(t.answer('Ana', true), 'conn-Ana')).toEqual({
      code: 'not_host',
      of: 'admit',
    });
    expect(t.seat('Ben').open).toBe(true);
    // Once Ana stands in, it is hers to answer.
    const [handed] = t.wait(60_000);
    if (handed === undefined) throw new Error('the alarm rang');
    expect(viewsIn(handed).Ana?.claims).toHaveLength(1);
    t.answer('Ana', true);
    expect(t.seat('Ben').open).toBe(false);
  });

  it('never seats more than the game allows', () => {
    const t = testTable({ guests: ['Ana', 'Ben', 'Cy'] });
    remove(t, 'Host', 'Cy');
    askFor(t, 'Cy', 'Dana');
    t.playOutWithTimers();
    t.join('Eve');
    const full = t.answer('Host', true);
    expect(errorTo(full, 'conn-new')).toEqual({ code: 'room_full', of: 'claim' });
    expect(full.bind).toBeUndefined();
    expect(t.state().claims).toEqual([]);
    expect(t.state().seats.filter((s) => !s.open)).toHaveLength(4);
  });

  it('needs a name', () => {
    const t = testTable();
    remove(t, 'Host', 'Ben');
    expect(errorTo(askFor(t, 'Ben'), 'conn-new')).toEqual({
      code: 'bad_message',
      of: 'claim',
    });
    expect(t.state().claims).toEqual([]);
  });
});

it('reads a room saved before seats could be empty', () => {
  const t = testTable();
  t.away('Ben');
  t.claim('conn-tablet', t.seat('Ben').id);
  const older = {
    ...t.state(),
    seats: t.state().seats.map(({ open: _, ...seat }) => seat),
    claims: t.state().claims.map(({ name: _, ...claim }) => claim),
  };
  t.load(older, restoreRoom);
  expect(t.state().seats.every((s) => s.open === false)).toBe(true);
  t.answer('Host', true);
  expect(t.seat('Ben').connected).toBe(true);
});
