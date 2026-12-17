import { describe, expect, it } from 'vitest';

import { errorTo, testTable, viewsIn } from '../testing/table';
import { nextDeadline, restoreRoom } from './core';

const MINUTE = 60_000;

describe('a host who goes away', () => {
  it('stays host for a minute, then the player here longest takes over', () => {
    const t = testTable({ started: false });
    t.away('Host');
    expect(t.wait(MINUTE - 1)).toEqual([]);
    expect(t.host()).toBe('Host');
    const [handed] = t.wait(1);
    expect(t.host()).toBe('Ana');
    if (handed === undefined) throw new Error('the alarm rang');
    expect(viewsIn(handed).Ben?.hostSeatId).toBe(t.seat('Ana').id);
    // Once is enough: nothing is left to ring for.
    expect(nextDeadline(t.state())).toBeNull();
  });

  it('gets the role back on return', () => {
    const t = testTable({ started: false });
    t.away('Host');
    t.wait(MINUTE);
    t.back('Host');
    expect(t.host()).toBe('Host');
    // The stand-in's press was on its way: it must not half work.
    const late = t.from('Ana', { t: 'start' });
    expect(errorTo(late, t.seat('Ana').conn ?? '')).toEqual({
      code: 'not_host',
      of: 'start',
    });
  });

  it('keeps the role through a short absence', () => {
    const t = testTable({ started: false });
    t.away('Host');
    t.wait(MINUTE - 1);
    t.back('Host');
    expect(t.wait(MINUTE)).toEqual([]);
    expect(t.host()).toBe('Host');
  });

  it('is replaced by another stand-in when the first one goes too', () => {
    const t = testTable({ started: false });
    t.away('Host');
    t.wait(MINUTE);
    t.away('Ana');
    expect(t.host()).toBe('Ben');
    // Ben has the role now; Ana coming back doesn't take it.
    t.back('Ana');
    expect(t.host()).toBe('Ben');
  });

  it('leaves a table that still works: the stand-in starts the game and the rematch', () => {
    const t = testTable({ started: false, settings: { disconnectGraceSec: 60 } });
    t.ready();
    t.away('Host');
    t.wait(MINUTE);
    t.from('Ana', { t: 'start' });
    expect(t.state().phase).toBe('playing');
    t.back('Host');
    t.playOut();
    t.away('Host');
    t.wait(MINUTE);
    t.from('Ana', { t: 'rematch' });
    expect(t.state().phase).toBe('playing');
  });

  it('waits while nobody is here, and then whoever comes back first takes over', () => {
    const t = testTable({ started: false });
    for (const name of ['Host', 'Ana', 'Ben']) t.away(name);
    expect(nextDeadline(t.state())).toBeNull();
    expect(t.wait(10 * MINUTE)).toEqual([]);
    expect(t.host()).toBe('Host');
    t.back('Ben');
    expect(t.host()).toBe('Ben');
    t.back('Host');
    expect(t.host()).toBe('Host');
  });

  it('doesn’t hold up a turn that falls due later', () => {
    const t = testTable({
      settings: { disconnectGraceSec: 180 },
      guests: ['Ana', 'Ben'],
    });
    t.away('Host');
    const handover = nextDeadline(t.state());
    expect(handover).toBe(t.now() + MINUTE);
    t.wait(MINUTE);
    expect(t.host()).toBe('Ana');
    expect(t.state().phase).toBe('playing');
  });
});

describe('a host who leaves', () => {
  it('gives the role away for good', () => {
    const t = testTable({ started: false });
    t.from('Host', { t: 'leave' });
    expect(t.host()).toBe('Ana');
    t.away('Ana');
    t.wait(MINUTE);
    expect(t.host()).toBe('Ben');
    t.back('Ana');
    expect(t.host()).toBe('Ana');
  });

  it('gives it away mid-game too, though the seat is kept', () => {
    const t = testTable();
    t.from('Host', { t: 'leave' });
    expect(t.host()).toBe('Ana');
    t.back('Host');
    expect(t.host()).toBe('Ana');
  });

  it('keeps it when nobody else is here to have it', () => {
    const t = testTable();
    t.away('Ana');
    t.away('Ben');
    t.from('Host', { t: 'leave' });
    expect(t.host()).toBe('Host');
  });

  it('hands an empty table to the next to join', () => {
    const t = testTable({ started: false, guests: [] });
    t.from('Host', { t: 'leave' });
    t.join('Cy');
    expect(t.host()).toBe('Cy');
    t.join('Dee');
    t.away('Cy');
    t.wait(MINUTE);
    t.back('Cy');
    expect(t.host()).toBe('Cy');
  });
});

it('treats the host of a room saved before as its owner', () => {
  const t = testTable({ started: false });
  const { ownerSeatId: _, hostDeadline: __, ...older } = t.state();
  t.load(older, restoreRoom);
  t.away('Host');
  t.wait(MINUTE);
  expect(t.host()).toBe('Ana');
  t.back('Host');
  expect(t.host()).toBe('Host');
});
