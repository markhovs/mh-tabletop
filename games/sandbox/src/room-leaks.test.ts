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

import { sandboxGame } from './index';
import type { SandboxState } from './types';

const game = sandboxGame as GameModule<unknown, unknown, unknown>;

/** Checks one outgoing message against what its recipient may know. */
function check(out: Outgoing, state: RoomState) {
  const hands = (seatId: string) =>
    state.game === null
      ? []
      : (sandboxGame.secretsOf?.(state.game as SandboxState, seatId) ?? []);
  const recipient =
    typeof out.to === 'object' && 'seatId' in out.to ? out.to.seatId : null;
  const forbidden = state.seats.flatMap((seat) =>
    seat.id === recipient ? [] : [seat.secret, ...hands(seat.id)],
  );
  if (out.msg.t === 'welcome') {
    // A welcome goes to a not-yet-seated connection with only its own seat's secret.
    const own = out.msg.seatId;
    const others = state.seats.filter((seat) => seat.id !== own);
    assertNoLeaks(
      out.msg,
      others.flatMap((seat) => [seat.secret, ...hands(seat.id)]),
    );
    return;
  }
  assertNoLeaks(out.msg, forbidden);
}

it('sends nobody another player’s hand or any seat secret, from lobby to rematch', () => {
  let checked = 0;
  const seen = { rejoin: 0, timer: 0, refused: 0, leave: 0, watch: 0, taken: 0 };
  for (let g = 0; g < 50; g++) {
    const rng = createRng(`room-leak:${g}`);
    const ctx = (now: number) => ({ now, game, rng });
    let now = 0;
    const created = createRoom({
      code: 'ABCD2345',
      gameId: 'sandbox',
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
    const secretOf = (seatId: string) =>
      state.seats.find((s) => s.id === seatId)?.secret ?? '';
    /** A random seat's connection drops, and it comes back on a new one. */
    const reconnect = (seatId: string) => {
      const conn = connOf.get(seatId) ?? '';
      deliver(reduceRoom(state, { kind: 'disconnect', seatId, conn }, ctx(++now)));
      connOf.delete(seatId);
      step(null, {
        t: 'rejoin',
        v: PROTOCOL_VERSION,
        page: 'test-page',
        seatSecret: secretOf(seatId),
      });
      seen.rejoin++;
    };

    const seats = [created.hostSeat.id];
    step(null, {
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      seatSecret: created.hostSeat.secret,
    });
    for (const name of ['Ana', 'Ben', 'Cy'])
      seats.push(
        step(null, { t: 'join', v: PROTOCOL_VERSION, page: `page-of-${name}`, name }).bind
          ?.seatId ?? '',
      );
    if (rng.int(2) === 0) {
      // Someone leaves the lobby and another player takes the free seat.
      step(seats.pop() ?? '', { t: 'leave' });
      seats.push(
        step(null, { t: 'join', v: PROTOCOL_VERSION, page: 'page-of-Dee', name: 'Dee' })
          .bind?.seatId ?? '',
      );
      seen.leave++;
    }
    for (const seat of seats) step(seat, { t: 'ready', ready: true });
    step(seats[0] ?? '', { t: 'start' });
    /** Someone without a seat follows it all. */
    const onlooker = (msg: RoomMessage) =>
      deliver(
        reduceRoom(
          state,
          { kind: 'msg', conn: 'onlooker', seatId: null, msg },
          ctx(++now),
        ),
      );
    onlooker({ t: 'watch', v: PROTOCOL_VERSION, page: 'onlooker-page', name: 'Wim' });
    /** The host removes a player, and a newcomer gets the seat with its hand. */
    const replace = (seatId: string) => {
      step(seats[0] ?? '', { t: 'remove', id: seatId });
      connOf.delete(seatId);
      step(null, {
        t: 'claim',
        v: PROTOCOL_VERSION,
        page: `page-${now}-new`,
        seatId,
        name: 'Newcomer',
      });
      step(seats[0] ?? '', {
        t: 'admit',
        claim: state.claims[0]?.id ?? '',
        allow: true,
      });
      seen.taken++;
    };

    for (let round = 0; round < 2; round++) {
      for (let guard = 0; state.phase === 'playing'; guard++) {
        if (guard > 500) throw new Error('the room game did not finish');
        const roll = rng.int(10);
        if (roll === 0) {
          reconnect(seats[rng.int(seats.length)] ?? '');
        } else if (roll === 1 && state.turn?.deadline != null) {
          // The turn timer runs out.
          now = state.turn.deadline;
          deliver(
            reduceRoom(state, { kind: 'timer', turnKey: state.turn.key }, ctx(now)),
          );
          seen.timer++;
        } else if (roll === 3) {
          replace(seats[1 + rng.int(seats.length - 1)] ?? '');
          onlooker({ t: 'chat', text: 'well played' });
          seen.watch++;
        } else if (roll === 2) {
          // A seat that is not active tries to move.
          const active = new Set(game.activePlayers(state.game));
          const idle = seats.find((s) => !active.has(s));
          if (idle !== undefined) {
            const refused = step(idle, { t: 'intent', intent: { type: 'pass' } });
            expect(refused.out.map((o) => o.msg.t)).toEqual(['error']);
            seen.refused++;
          }
        } else {
          const player = game.activePlayers(state.game)[0] ?? '';
          const legal = game.legalIntents(state.game, player);
          step(player, { t: 'intent', intent: legal[rng.int(legal.length)] });
          if (rng.int(5) === 0) step(player, { t: 'chat', text: 'nice' });
        }
      }
      expect(state.phase).toBe('finished');
      if (round === 0) step(seats[0] ?? '', { t: 'rematch' });
    }
  }
  expect(checked).toBeGreaterThan(5_000);
  for (const count of Object.values(seen)) expect(count).toBeGreaterThan(10);
});
