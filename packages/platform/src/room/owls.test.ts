import { describe, expect, it } from 'vitest';

import type { Owl } from '../owl';
import { owlFor } from '../owl';
import { DEFAULT_SETTINGS, PROTOCOL_VERSION } from '../protocol';
import { errorTo, testTable, viewsIn } from '../testing/table';
import { createRoom, restoreRoom } from './core';

type Table = ReturnType<typeof testTable>;

const owl = (colour: number, tufts = 1, eyes = 2, extra = 3): Owl => ({
  colour,
  tufts,
  eyes,
  extra,
});

/** Someone new sits down, with the owl they chose. */
const join = (t: Table, name: string, chosen?: Owl) =>
  t.stranger(`conn-${name}`, {
    t: 'join',
    v: PROTOCOL_VERSION,
    page: `page-${name}`,
    name,
    ...(chosen === undefined ? {} : { owl: chosen }),
  });

const colours = (t: Table) =>
  t
    .state()
    .seats.filter((s) => !s.open)
    .map((s) => s.owl.colour);

describe('an owl at the table', () => {
  it('is the one each player chose, the host’s too, and everyone sees them', () => {
    const created = createRoom({
      code: 'ABCD2345',
      gameId: 'counter',
      hostName: 'Host',
      hostOwl: owl(4),
      settings: DEFAULT_SETTINGS,
      now: 0,
    });
    expect(created.hostSeat.owl).toEqual(owl(4));
    const t = testTable({ started: false, guests: [] });
    // Not the host's: that one would move on to a free colour.
    const danas = owl((t.seat('Host').owl.colour + 5) % 10, 0, 0, 5);
    const seen = join(t, 'Dana', danas);
    expect(t.seat('Dana').owl).toEqual(danas);
    expect(viewsIn(seen).Host?.seats.find((s) => s.name === 'Dana')?.owl).toEqual(danas);
  });

  it('is the seat’s own for someone who chose none', () => {
    const t = testTable({ started: false, guests: [] });
    join(t, 'Dana');
    const { id, owl: given } = t.seat('Dana');
    expect({ ...given, colour: 0 }).toEqual({ ...owlFor(id), colour: 0 });
  });

  it('never shares a colour: a taken one moves to the nearest free one, the rest as chosen', () => {
    const t = testTable({ started: false, guests: [] });
    const host = t.seat('Host').owl.colour;
    join(t, 'Ana', owl(host, 0, 1, 2));
    expect(t.seat('Ana').owl).toMatchObject({ tufts: 0, eyes: 1, extra: 2 });
    for (const name of ['Ben', 'Cy']) join(t, name, owl(host));
    expect(new Set(colours(t)).size).toBe(colours(t).length);
  });

  it('can be shuffled again by its own player in the lobby, still in a colour of its own', () => {
    const t = testTable({ started: false });
    // Seats are new each time, and so are the owls they start with.
    const free = [...Array(10).keys()].find((c) => !colours(t).includes(c)) ?? 0;
    t.from('Ana', { t: 'owl', owl: owl(free, 3, 3, 5) });
    expect(t.seat('Ana').owl).toEqual(owl(free, 3, 3, 5));
    const shuffled = t.from('Ben', { t: 'owl', owl: owl(free, 0, 0, 0) });
    expect(t.seat('Ben').owl).toMatchObject({ tufts: 0, eyes: 0, extra: 0 });
    expect(t.seat('Ben').owl.colour).not.toBe(free);
    expect(viewsIn(shuffled).Ana?.seats.find((s) => s.name === 'Ben')?.owl).toEqual(
      t.seat('Ben').owl,
    );
    expect(new Set(colours(t)).size).toBe(colours(t).length);
  });

  it('stays as it is once the game has started', () => {
    const t = testTable();
    const before = t.seat('Ana').owl;
    const refused = t.from('Ana', { t: 'owl', owl: owl(9, 3, 3, 5) });
    expect(errorTo(refused, 'conn-Ana')).toEqual({ code: 'already_started', of: 'owl' });
    expect(t.seat('Ana').owl).toEqual(before);
  });

  it('goes with a player to another device, and a newcomer in an open seat brings their own', () => {
    const t = testTable();
    const anas = t.seat('Ana').owl;
    t.away('Ana');
    t.claim('conn-tablet', t.seat('Ana').id);
    t.answer('Host', true);
    expect(t.seat('Ana').owl).toEqual(anas);

    t.from('Host', { t: 'remove', id: t.seat('Ben').id });
    const free = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].find((c) => !colours(t).includes(c)) ?? 0;
    t.stranger('conn-new', {
      t: 'claim',
      v: PROTOCOL_VERSION,
      page: 'page-new',
      seatId: t.seat('Ben').id,
      name: 'Dana',
      owl: owl(free, 2, 2, 2),
    });
    t.answer('Host', true);
    expect(t.seat('Dana').owl).toEqual(owl(free, 2, 2, 2));
  });

  it('is given to every seat of a room saved before there were owls, each colour once', () => {
    // The counter game's full table.
    const t = testTable({ guests: ['Ana', 'Ben', 'Cy'] });
    const older = {
      ...t.state(),
      seats: t.state().seats.map(({ owl: _, ...seat }) => seat),
    };
    t.load(older, restoreRoom);
    for (const seat of t.state().seats) expect(seat.owl).toBeDefined();
    expect(new Set(colours(t)).size).toBe(4);
    // And the same each time it is loaded.
    const again = restoreRoom(older);
    expect(again.seats.map((s) => s.owl)).toEqual(t.state().seats.map((s) => s.owl));
  });
});
