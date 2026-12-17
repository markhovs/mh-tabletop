import { describe, expect, it } from 'vitest';

import type { GameModule } from '../game';
import {
  type ClientMessage,
  DEFAULT_SETTINGS,
  PROTOCOL_VERSION,
  type RoomView,
} from '../protocol';
import { createRng } from '../rng';
import { counterGame } from '../testing/counter-game';
import { createRoom, reduceRoom } from './core';
import type { RoomInput, RoomResult, RoomState } from './types';

/** A running game: Host, Ana and Ben, each on a page and connection of their own. */
function table({ started = true } = {}) {
  const game = counterGame as GameModule<unknown, unknown, unknown>;
  const created = createRoom({
    code: 'ABCD2345',
    gameId: game.id,
    hostName: 'Host',
    settings: DEFAULT_SETTINGS,
    now: 0,
  });
  let state = created.state;
  const step = (input: RoomInput): RoomResult => {
    const result = reduceRoom(state, input, { now: 1_000, game, rng: createRng('c') });
    state = result.state;
    return result;
  };
  const seat = (name: string) => {
    const found = state.seats.find((s) => s.name === name);
    if (found === undefined) throw new Error(`${name} has a seat`);
    return found;
  };
  /** A message from a connection that has no seat. */
  const stranger = (conn: string, msg: ClientMessage) =>
    step({ kind: 'msg', conn, seatId: null, msg });
  const from = (name: string, msg: ClientMessage) =>
    step({ kind: 'msg', conn: seat(name).conn ?? '', seatId: seat(name).id, msg });
  const rejoin = (conn: string, seatSecret: string) =>
    stranger(conn, {
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: `page-${conn}`,
      seatSecret,
    });
  const join = (name: string) =>
    stranger(`conn-${name}`, {
      t: 'join',
      v: PROTOCOL_VERSION,
      page: `page-${name}`,
      name,
    });
  const away = (name: string) =>
    step({ kind: 'disconnect', seatId: seat(name).id, conn: seat(name).conn ?? '' });
  const claim = (conn: string, seatId: string, page = `page-${conn}`) =>
    stranger(conn, { t: 'claim', v: PROTOCOL_VERSION, page, seatId });
  const answer = (name: string, allow: boolean, id = state.claims[0]?.id ?? 'none') =>
    from(name, { t: 'admit', claim: id, allow });

  rejoin('conn-Host', created.hostSeat.secret);
  join('Ana');
  join('Ben');
  for (const name of ['Host', 'Ana', 'Ben']) from(name, { t: 'ready', ready: true });
  if (started) from('Host', { t: 'start' });
  return {
    state: (): RoomState => state,
    seat,
    step,
    from,
    rejoin,
    join,
    away,
    claim,
    answer,
  };
}

/** The claims each connected seat was shown in `result`, by name. */
function shown(result: RoomResult) {
  const claims: Record<string, RoomView<unknown>['claims']> = {};
  for (const { msg } of result.out) {
    if (msg.t !== 'room') continue;
    const you = msg.view.seats.find((s) => s.id === msg.view.you);
    claims[you?.name ?? ''] = msg.view.claims;
  }
  return claims;
}

const errorTo = (result: RoomResult, conn: string) => {
  const sent = result.out.find(
    (o) =>
      typeof o.to === 'object' &&
      'conn' in o.to &&
      o.to.conn === conn &&
      o.msg.t === 'error',
  );
  return sent?.msg.t === 'error' ? { code: sent.msg.code, of: sent.msg.of } : null;
};

describe('asking for a seat back', () => {
  it('asks the host, and nobody else', () => {
    const t = table();
    t.away('Ana');
    const asked = t.claim('tablet', t.seat('Ana').id);
    const [claim] = t.state().claims;
    expect(shown(asked)).toEqual({
      Host: [{ id: claim?.id, seatId: t.seat('Ana').id }],
      Ben: [],
    });
    expect(t.seat('Ana').connected).toBe(false);
  });

  it('asks everyone who is here while the host is away, such as for the host’s own seat', () => {
    const t = table();
    t.away('Host');
    const asked = t.claim('tablet', t.seat('Host').id);
    expect(Object.keys(shown(asked))).toEqual(['Ana', 'Ben']);
    for (const claims of Object.values(shown(asked))) expect(claims).toHaveLength(1);
    expect(t.answer('Ben', true).bind?.seatId).toBe(t.seat('Host').id);
  });

  it('shows an open request to whoever comes back first', () => {
    const t = table();
    const secret = t.seat('Ben').secret;
    for (const name of ['Host', 'Ana', 'Ben']) t.away(name);
    t.claim('tablet', t.seat('Ana').id);
    expect(shown(t.rejoin('back', secret)).Ben).toHaveLength(1);
  });

  it('is only for seats whose player is away', () => {
    const t = table();
    const before = t.state();
    expect(errorTo(t.claim('tablet', t.seat('Ana').id), 'tablet')).toEqual({
      code: 'not_away',
      of: 'claim',
    });
    expect(errorTo(t.claim('tablet', 'seat_nobody'), 'tablet')?.code).toBe('not_away');
    expect(t.state()).toBe(before);
  });

  it('is not for someone who has a seat', () => {
    const t = table();
    t.away('Ana');
    const result = t.from('Ben', {
      t: 'claim',
      v: PROTOCOL_VERSION,
      page: 'page-Ben',
      seatId: t.seat('Ana').id,
    });
    expect(errorTo(result, 'conn-Ben')?.code).toBe('bad_message');
  });

  it('replaces the same page’s earlier request, and limits how many are open', () => {
    const t = table();
    t.away('Ana');
    t.away('Ben');
    t.claim('tablet', t.seat('Ana').id);
    t.claim('tablet', t.seat('Ben').id);
    expect(t.state().claims.map((c) => c.seatId)).toEqual([t.seat('Ben').id]);
    // Also when the page comes back on a new connection.
    t.claim('tablet-again', t.seat('Ben').id, 'page-tablet');
    expect(t.state().claims.map((c) => c.conn)).toEqual(['tablet-again']);
    for (const conn of ['two', 'three', 'four']) t.claim(conn, t.seat('Ana').id);
    expect(errorTo(t.claim('five', t.seat('Ana').id), 'five')?.code).toBe('rate_limited');
    expect(t.state().claims).toHaveLength(4);
  });

  it('ends when the one asking goes away', () => {
    const t = table();
    t.away('Ana');
    t.claim('tablet', t.seat('Ana').id);
    const gone = t.step({ kind: 'disconnect', seatId: null, conn: 'tablet' });
    expect(shown(gone).Host).toEqual([]);
    expect(t.state().claims).toEqual([]);
    // Nothing to do for a stranger who asked for nothing.
    const before = t.state();
    expect(t.step({ kind: 'disconnect', seatId: null, conn: 'passer-by' }).state).toBe(
      before,
    );
  });

  it('ends when the one asking sits down some other way', () => {
    const t = table({ started: false });
    const ben = t.seat('Ben');
    t.away('Ana');
    t.away('Ben');
    // One connection must never speak for two seats.
    t.claim('conn-Eve', t.seat('Ana').id);
    t.join('Eve');
    expect(t.state().claims).toEqual([]);
    t.claim('laptop', t.seat('Ana').id);
    t.rejoin('laptop', ben.secret);
    expect(t.state().claims).toEqual([]);
  });

  it('ends when the player comes back by themselves', () => {
    const t = table();
    const secret = t.seat('Ana').secret;
    t.away('Ana');
    t.claim('tablet', t.seat('Ana').id);
    const back = t.rejoin('phone', secret);
    expect(back.bind).toEqual({ conn: 'phone', seatId: t.seat('Ana').id });
    expect(errorTo(back, 'tablet')).toEqual({ code: 'not_away', of: 'claim' });
    expect(t.state().claims).toEqual([]);
  });
});

describe('answering', () => {
  it('moves the seat to the one who asked, and shuts the old device out', () => {
    const t = table();
    const old = t.seat('Ana');
    const game = t.state().game;
    t.away('Ana');
    t.claim('tablet', old.id);
    const allowed = t.answer('Host', true);
    expect(allowed.bind).toEqual({ conn: 'tablet', seatId: old.id });
    const now = t.seat('Ana');
    expect(now).toMatchObject({
      id: old.id,
      connected: true,
      conn: 'tablet',
      holder: 'page-tablet',
      disconnectedAt: null,
    });
    expect(now.secret).not.toBe(old.secret);
    expect(allowed.out[0]).toEqual({
      to: { conn: 'tablet' },
      msg: { t: 'welcome', seatId: old.id, seatSecret: now.secret },
    });
    expect(t.state().game).toEqual(game);
    expect(t.state().claims).toEqual([]);
    expect(errorTo(t.rejoin('phone', old.secret), 'phone')?.code).toBe('bad_secret');
  });

  it('lets the new device ask again without waiting when the first answer never reached it', () => {
    const t = table();
    t.away('Ana');
    t.claim('tablet', t.seat('Ana').id);
    t.answer('Host', true);
    const { id, secret } = t.seat('Ana');
    // Its connection died with the answer on the way; the room still thinks it is there.
    const again = t.claim('tablet-again', id, 'page-tablet');
    expect(again.bind).toEqual({ conn: 'tablet-again', seatId: id });
    expect(again.drop).toEqual(['tablet']);
    expect(again.out[0]?.msg).toEqual({ t: 'welcome', seatId: id, seatSecret: secret });
    // Also once the room has noticed.
    t.away('Ana');
    expect(t.claim('third-time', id, 'page-tablet').bind?.seatId).toBe(id);
    expect(t.state().claims).toEqual([]);
  });

  it('turns down everyone else who asked for the same seat', () => {
    const t = table();
    t.away('Ana');
    t.claim('tablet', t.seat('Ana').id);
    t.claim('laptop', t.seat('Ana').id);
    expect(errorTo(t.answer('Host', true), 'laptop')).toEqual({
      code: 'not_away',
      of: 'claim',
    });
    expect(t.state().claims).toEqual([]);
  });

  it('can be no, which changes nothing about the seat', () => {
    const t = table();
    t.away('Ana');
    t.claim('tablet', t.seat('Ana').id);
    const before = t.seat('Ana');
    const refused = t.answer('Host', false);
    expect(errorTo(refused, 'tablet')).toEqual({ code: 'not_admitted', of: 'claim' });
    expect(refused.bind).toBeUndefined();
    expect(t.seat('Ana')).toEqual(before);
    expect(t.state().claims).toEqual([]);
  });

  it('is the host’s alone while the host is here', () => {
    const t = table();
    t.away('Ana');
    t.claim('tablet', t.seat('Ana').id);
    expect(errorTo(t.answer('Ben', true), 'conn-Ben')).toEqual({
      code: 'not_host',
      of: 'admit',
    });
    expect(t.seat('Ana').connected).toBe(false);
  });

  it('comes too late without harm', () => {
    const t = table();
    const before = t.state();
    expect(t.answer('Host', true, 'claim_gone')).toEqual({ state: before, out: [] });
  });
});

describe('what everyone learns', () => {
  const movesSeenBy = (result: RoomResult) =>
    result.out.flatMap(({ msg }) =>
      msg.t === 'room' ? [msg.view.moves.map(({ name, by }) => ({ name, by }))] : [],
    );

  it('tells the whole table that a seat moved, and who allowed it', () => {
    const t = table();
    t.away('Ana');
    t.claim('tablet', t.seat('Ana').id);
    const move = { name: 'Ana', by: 'Host' };
    expect(movesSeenBy(t.answer('Host', true))).toEqual([[move], [move], [move]]);
    // Still there for someone who was offline, or looks again later.
    const { secret } = t.seat('Ben');
    t.away('Ben');
    expect(movesSeenBy(t.rejoin('back', secret))[0]).toEqual([move]);
  });

  it('counts only moves: not a no, nor a player coming back by themselves', () => {
    const t = table();
    t.away('Ana');
    t.claim('tablet', t.seat('Ana').id);
    t.answer('Host', false);
    t.rejoin('phone', t.seat('Ana').secret);
    expect(t.state().moves).toEqual([]);
  });

  it('tells each move apart, and keeps the last ten', () => {
    const t = table();
    for (let n = 0; n < 12; n++) {
      t.away('Ana');
      t.claim(`device-${n}`, t.seat('Ana').id);
      t.answer('Host', true);
    }
    const ids = t.state().moves.map((m) => m.id);
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(10);
  });
});

it('never shows a request’s page or connection, or any secret', () => {
  const t = table();
  t.away('Ana');
  const asked = JSON.stringify(t.claim('tablet', t.seat('Ana').id).out);
  expect(asked).not.toContain('tablet');
  for (const { secret } of t.state().seats) expect(asked).not.toContain(secret);
});
