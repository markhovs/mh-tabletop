import {
  createRng,
  createRoom,
  DEFAULT_SETTINGS,
  type GameModule,
  type Outgoing,
  PROTOCOL_VERSION,
  type RoomMessage,
  type RoomState,
  reduceRoom,
} from '@mh-tabletop/platform';
import { assertNoLeaks } from '@mh-tabletop/platform/testing';
import { expect, it } from 'vitest';

import { temple } from './rules';
import type { TempleState, TempleView } from './types';

const game = temple as GameModule<unknown, unknown, unknown>;
const NAMES = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy'];
const ROLES = ['adventurer', 'guardian'];

/** Checks one message against everything its recipient must not know. */
function check({ to, msg }: Outgoing, state: RoomState): void {
  const recipient = typeof to === 'object' && 'seatId' in to ? to.seatId : null;
  const own = msg.t === 'welcome' ? msg.seatId : recipient;
  const s = state.game as TempleState | null;
  assertNoLeaks(msg, [
    ...state.seats.flatMap((seat) => (seat.id === own ? [] : [seat.secret])),
    // Whoever knows it can deal the game again.
    ...(s === null ? [] : [s.seed]),
  ]);
  if (msg.t !== 'room') {
    assertNoLeaks(msg, ROLES);
    return;
  }
  if (s === null || msg.view.game === null) return;

  const { scores, ...room } = msg.view;
  const { role, face, holds, doors, over, ...open } = msg.view.game as TempleView;
  expect(open.you).toBe(own);
  expect(role).toBe(own === null ? null : s.roles[own]);
  expect(face).toBe(own === null ? null : s.faces[own]);
  // Only how many of each, and only of their own.
  const closed = own === null ? [] : (s.doors[own] ?? []).filter((door) => !door.open);
  const count = (what: string) => closed.filter((door) => door.holds === what).length;
  expect(holds).toEqual(
    own === null
      ? null
      : { gold: count('gold'), fire: count('fire'), empty: count('empty') },
  );
  for (const [id, seen] of Object.entries(doors)) {
    expect(seen).toEqual(s.doors[id]?.map((door) => (door.open ? door.holds : null)));
  }
  expect(open.opened).toEqual(s.opened);
  if (s.over !== null) {
    expect(over?.roles).toEqual(s.roles);
    return;
  }
  expect(over).toBeNull();
  // Beyond their own, no role is named anywhere: scores are of games that are over.
  assertNoLeaks({ ...room, game: open }, ROLES);
  for (const { number } of scores) expect(number).toBeLessThan(state.gameNumber);
}

it('tells nobody a role, a chamber or a seat secret, from the lobby to a rematch', () => {
  const seen = { rejoin: 0, timer: 0, refused: 0, taken: 0 };
  let checked = 0;
  for (let g = 0; g < 48; g++) {
    const rng = createRng(`temple-leak:${g}`);
    const ctx = (now: number) => ({ now, game, rng });
    let now = 0;
    const created = createRoom({
      code: 'ABCD2345',
      gameId: 'temple',
      hostName: 'Host',
      settings: { ...DEFAULT_SETTINGS, seatOrder: 'random', turnTimerSec: 30 },
      now,
    });
    let state = created.state;
    let conns = 0;
    const connOf = new Map<string, string>();
    const deliver = (result: ReturnType<typeof reduceRoom>) => {
      state = result.state;
      if (result.bind) connOf.set(result.bind.seatId, result.bind.conn);
      for (const out of result.out) check(out, state);
      checked += result.out.length;
      return result;
    };
    const step = (seatId: string | null, msg: RoomMessage) => {
      const conn = (seatId && connOf.get(seatId)) ?? `conn-${++conns}`;
      return deliver(reduceRoom(state, { kind: 'msg', conn, seatId, msg }, ctx(++now)));
    };
    const hello = (name: string) => ({ v: PROTOCOL_VERSION, page: `page-of-${name}` });
    const host = created.hostSeat.id;
    step(null, { t: 'rejoin', ...hello('Host'), seatSecret: created.hostSeat.secret });
    const seats = [host];
    // Three to ten players.
    for (const name of NAMES.slice(0, 2 + (g % 8))) {
      seats.push(step(null, { t: 'join', ...hello(name), name }).bind?.seatId ?? '');
    }
    for (const seat of seats) step(seat, { t: 'ready', ready: true });
    step(host, { t: 'start' });
    step(null, { t: 'watch', ...hello('Wim'), name: 'Wim' });

    for (let round = 0; round < 2; round++) {
      for (let guard = 0; state.phase === 'playing'; guard++) {
        if (guard > 5_000) throw new Error('the game did not finish');
        const s = state.game as TempleState;
        const roll = rng.int(24);
        const someone = seats[rng.int(seats.length)] ?? '';
        if (roll === 0) {
          // A connection drops, and comes back on a new one.
          const conn = connOf.get(someone) ?? '';
          const gone = { kind: 'disconnect', seatId: someone, conn } as const;
          deliver(reduceRoom(state, gone, ctx(++now)));
          connOf.delete(someone);
          const seatSecret = state.seats.find((x) => x.id === someone)?.secret ?? '';
          step(null, { t: 'rejoin', ...hello(someone), seatSecret });
          seen.rejoin++;
        } else if (roll === 1 && state.turn?.deadline != null) {
          now = state.turn.deadline;
          deliver(
            reduceRoom(state, { kind: 'timer', turnKey: state.turn.key }, ctx(now)),
          );
          seen.timer++;
        } else if (roll === 2) {
          const idle = seats.find((id) => temple.legalIntents(s, id).length === 0);
          if (idle === undefined) continue;
          const { out } = step(idle, { t: 'intent', intent: { type: 'ready' } });
          expect(out.map((o) => o.msg.t)).toEqual(['error']);
          seen.refused++;
        } else if (roll === 3 && someone !== host) {
          // The host removes a player, and a newcomer gets the seat with its role.
          step(host, { t: 'remove', id: someone });
          connOf.delete(someone);
          step(null, {
            t: 'claim',
            v: PROTOCOL_VERSION,
            page: `page-${now}-new`,
            seatId: someone,
            name: 'Newcomer',
          });
          step(host, { t: 'admit', claim: state.claims[0]?.id ?? '', allow: true });
          seen.taken++;
        } else {
          const movers = temple.activePlayers(s);
          const player = movers[rng.int(movers.length)] ?? '';
          const legal = temple.legalIntents(s, player);
          step(player, { t: 'intent', intent: legal[rng.int(legal.length)] });
        }
      }
      expect(state.phase).toBe('finished');
      if (round === 0) step(host, { t: 'rematch' });
    }
  }
  expect(checked).toBeGreaterThan(5_000);
  for (const [what, count] of Object.entries(seen)) {
    expect(count, what).toBeGreaterThan(10);
  }
});
