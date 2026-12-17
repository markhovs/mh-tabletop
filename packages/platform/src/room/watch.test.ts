import { describe, expect, it } from 'vitest';

import { DEFAULT_SETTINGS, PROTOCOL_VERSION } from '../protocol';
import { errorTo, testTable } from '../testing/table';
import { nextDeadline, restoreRoom } from './core';
import type { RoomResult } from './types';

type Table = ReturnType<typeof testTable>;

const watch = (t: Table, name: string, conn = `conn-${name}`, page = `page-${name}`) =>
  t.stranger(conn, { t: 'watch', v: PROTOCOL_VERSION, page, name });

/** The view a connection without a seat was sent. */
const viewTo = (result: RoomResult, conn: string) => {
  for (const { to, msg } of result.out) {
    if (msg.t === 'room' && typeof to === 'object' && 'conn' in to && to.conn === conn) {
      return msg.view;
    }
  }
  return null;
};
const names = (t: Table) => t.state().watchers.map((w) => w.name);

describe('watching', () => {
  it('shows the table to someone without a seat, and shows them to the table', () => {
    const t = testTable();
    const result = watch(t, 'Wim');
    const view = viewTo(result, 'conn-Wim');
    const me = { id: expect.stringMatching(/^watcher_/), name: 'Wim' };
    expect(view).toMatchObject({ you: null, phase: 'playing', watchers: [me] });
    expect(view?.watcher).toBe(view?.watchers[0]?.id);
    const ana = result.out.find(
      (o) =>
        typeof o.to === 'object' && 'seatId' in o.to && o.to.seatId === t.seat('Ana').id,
    );
    expect(ana?.msg).toMatchObject({ view: { watchers: [me], watcher: null } });
    expect(result.bind).toBeUndefined();
    // No connection or page is anyone else's business.
    expect(JSON.stringify(result.out.map((o) => o.msg))).not.toMatch(/conn-|page-/);
  });

  it('works in the lobby and after the game too', () => {
    const t = testTable({ started: false });
    watch(t, 'Wim');
    t.ready();
    t.from('Host', { t: 'start' });
    t.playOut();
    watch(t, 'Xan');
    expect(names(t)).toEqual(['Wim', 'Xan']);
  });

  it('follows every move', () => {
    const t = testTable();
    watch(t, 'Wim');
    const moved = t.from('Host', { t: 'intent', intent: { add: 2 } });
    expect(viewTo(moved, 'conn-Wim')?.game).toMatchObject({ total: 2 });
  });

  it('has eight places', () => {
    const t = testTable();
    for (let i = 0; i < 8; i++) watch(t, `W${i}`);
    expect(errorTo(watch(t, 'Late'), 'conn-Late')).toEqual({
      code: 'watchers_full',
      of: 'watch',
    });
  });

  it('takes one place per page, however often it connects', () => {
    const t = testTable();
    for (let i = 0; i < 12; i++) watch(t, 'Wim', `conn-${i}`, 'page-Wim');
    expect(names(t)).toEqual(['Wim']);
    expect(t.state().watchers[0]?.conn).toBe('conn-11');
    // The old connection closing late changes nothing.
    const before = t.state();
    t.step({ kind: 'disconnect', seatId: null, conn: 'conn-10' });
    expect(t.state()).toBe(before);
  });

  it('closes the page’s old connection', () => {
    const t = testTable();
    watch(t, 'Wim', 'conn-1', 'page-Wim');
    expect(watch(t, 'Wim', 'conn-2', 'page-Wim').drop).toEqual(['conn-1']);
  });

  it('numbers a name that is taken', () => {
    const t = testTable();
    watch(t, 'Ana');
    watch(t, 'Ana', 'conn-other', 'page-other');
    expect(names(t)).toEqual(['Ana 2', 'Ana 3']);
  });

  it('shares one set of names with the players, also those of empty seats', () => {
    const t = testTable();
    t.from('Host', { t: 'remove', id: t.seat('Ben').id });
    watch(t, 'Ben');
    watch(t, 'Wim');
    expect(names(t)).toEqual(['Ben 2', 'Wim']);
    t.stranger('conn-new', {
      t: 'claim',
      v: PROTOCOL_VERSION,
      page: 'page-new',
      seatId: t.seat('Ben').id,
      name: 'Wim',
    });
    t.answer('Host', true);
    expect(t.seat('Wim 2').connected).toBe(true);
    t.playOut();
    t.join('Ben 2');
    expect(t.seat('Ben 2 2').connected).toBe(true);
  });

  it('lets a watcher who sits down from a new connection keep their name', () => {
    const t = testTable();
    watch(t, 'Wim', 'conn-old', 'page-conn-Wim');
    t.playOut();
    t.join('Wim');
    expect(t.seat('Wim').connected).toBe(true);
    expect(names(t)).toEqual([]);
  });

  it('ends when the watcher goes away or leaves', () => {
    const t = testTable();
    watch(t, 'Wim');
    watch(t, 'Xan');
    t.step({ kind: 'disconnect', seatId: null, conn: 'conn-Wim' });
    expect(names(t)).toEqual(['Xan']);
    expect(errorTo(t.stranger('conn-Xan', { t: 'leave' }), 'conn-Xan')).toBeNull();
    expect(names(t)).toEqual([]);
  });

  it('is not for someone with a seat', () => {
    const t = testTable();
    const refused = t.from('Ana', {
      t: 'watch',
      v: PROTOCOL_VERSION,
      page: 'page-Ana',
      name: 'Ana',
    });
    expect(errorTo(refused, 'conn-Ana')?.code).toBe('bad_message');
  });
});

describe('what a watcher may do', () => {
  it('is talk, marked as a watcher’s', () => {
    const t = testTable();
    watch(t, 'Wim');
    const { out } = t.stranger('conn-Wim', { t: 'chat', text: 'nice one' });
    expect(out).toEqual([
      {
        to: 'all',
        msg: {
          t: 'chat',
          id: expect.any(String),
          from: t.state().watchers[0]?.id,
          name: 'Wim',
          watching: true,
          text: 'nice one',
          at: t.now(),
        },
      },
    ]);
  });

  it('is nothing else', () => {
    const t = testTable();
    watch(t, 'Wim');
    t.away('Ben');
    t.claim('tablet', t.seat('Ben').id);
    const before = t.state();
    const claim = before.claims[0]?.id ?? '';
    for (const msg of [
      { t: 'intent', intent: { add: 1 } },
      { t: 'ready', ready: true },
      { t: 'start' },
      { t: 'rematch' },
      { t: 'settings', settings: DEFAULT_SETTINGS },
      { t: 'remove', id: t.seat('Ana').id },
      { t: 'admit', claim, allow: true },
    ] as const) {
      expect(errorTo(t.stranger('conn-Wim', msg), 'conn-Wim')?.code, msg.t).toBe(
        'bad_message',
      );
    }
    expect(t.state()).toBe(before);
  });

  it('is sit down between games, which ends the watching', () => {
    const t = testTable();
    watch(t, 'Wim');
    expect(errorTo(t.join('Wim', 'conn-Wim'), 'conn-Wim')?.code).toBe('already_started');
    expect(names(t)).toEqual(['Wim']);
    t.playOut();
    t.join('Wim', 'conn-Wim');
    expect(t.seat('Wim').connected).toBe(true);
    expect(names(t)).toEqual([]);
  });

  it('is ask for an empty seat, which ends the watching too', () => {
    const t = testTable();
    watch(t, 'Wim');
    t.from('Host', { t: 'remove', id: t.seat('Ben').id });
    t.stranger('conn-Wim', {
      t: 'claim',
      v: PROTOCOL_VERSION,
      page: 'page-Wim',
      seatId: t.seat('Ben').id,
      name: 'Wim',
    });
    expect(names(t)).toEqual([]);
    t.answer('Host', true);
    expect(t.seat('Wim').connected).toBe(true);
  });

  it('is not be asked who may have a seat, even with the host away', () => {
    const t = testTable();
    t.away('Host');
    watch(t, 'Wim');
    const asked = t.claim('tablet', t.seat('Host').id);
    expect(viewTo(asked, 'conn-Wim')?.claims).toEqual([]);
  });
});

describe('watchers and the game', () => {
  it('don’t count as players who are here: the clock waits', () => {
    const t = testTable({ settings: { disconnectGraceSec: 60 } });
    watch(t, 'Wim');
    for (const name of ['Host', 'Ana', 'Ben']) t.away(name);
    expect(nextDeadline(t.state())).toBeNull();
    expect(t.host()).toBe('Host');
  });

  it('go when the host removes them', () => {
    const t = testTable();
    watch(t, 'Wim');
    const { id } = t.state().watchers[0] ?? { id: '' };
    expect(errorTo(t.from('Ana', { t: 'remove', id }), 'conn-Ana')?.code).toBe(
      'not_host',
    );
    const result = t.from('Host', { t: 'remove', id });
    expect(errorTo(result, 'conn-Wim')).toEqual({ code: 'removed', of: null });
    expect(result.drop).toEqual(['conn-Wim']);
    expect(names(t)).toEqual([]);
  });

  it('go when the host turns watching off, and no one new gets in', () => {
    const t = testTable({ started: false });
    watch(t, 'Wim');
    watch(t, 'Xan');
    const result = t.from('Host', {
      t: 'settings',
      settings: { ...DEFAULT_SETTINGS, watching: false },
    });
    for (const conn of ['conn-Wim', 'conn-Xan']) {
      expect(errorTo(result, conn)).toEqual({ code: 'no_watching', of: null });
    }
    expect(result.drop).toEqual(['conn-Wim', 'conn-Xan']);
    expect(names(t)).toEqual([]);
    expect(errorTo(watch(t, 'Late'), 'conn-Late')).toEqual({
      code: 'no_watching',
      of: 'watch',
    });
  });
});

it('reads a room saved before anyone could watch', () => {
  const t = testTable();
  const { watchers: _, settings, ...older } = t.state();
  const { watching: __, ...then } = settings;
  t.load({ ...older, settings: then }, restoreRoom);
  watch(t, 'Wim');
  expect(names(t)).toEqual(['Wim']);
});
