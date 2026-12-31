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

import { skyfolk } from './rules';
import type { SkyfolkState } from './types';

const game = skyfolk as GameModule<unknown, unknown, unknown>;

/** Checks one message against everything its recipient must not know. */
function check({ to, msg }: Outgoing, state: RoomState): void {
  const recipient = typeof to === 'object' && 'seatId' in to ? to.seatId : null;
  const own = msg.t === 'welcome' ? msg.seatId : recipient;
  const s = state.game as SkyfolkState | null;
  assertNoLeaks(msg, [
    ...state.seats.flatMap((seat) => (seat.id === own ? [] : [seat.secret])),
    // Whoever knows it can throw the dice before they fall.
    ...(s === null ? [] : [s.seed]),
  ]);
  if (msg.t !== 'room' || s === null || msg.view.game === null) return;
  for (const secret of ['hidden', 'picks'])
    expect(msg.view.game).not.toHaveProperty(secret);
  expect(msg.view.game).toEqual(skyfolk.viewFor(s, own));
}

it.each([
  ['three or four', [3, 4], 0, 'none'],
  ['three or four again', [3, 4], 2, 'none'],
  ['five or six', [5, 6], 0, 'none'],
  // What the clouds hide, and what others chose at a golden garden.
  ['the cloud islands', [4], 4, 'fog'],
  ['the unknown sky', [4], 5, 'world'],
  // The cards that lie at the small islands.
  ['the lost lanterns', [4], 6, 'lanterns'],
  ['the kitemakers', [3], 7, 'kites'],
])(
  'tells nobody a hand, a card or a seat secret, from the lobby to a rematch: %s',
  (_, tables, first, map) => {
    const seen = { rejoin: 0, timer: 0, refused: 0, taken: 0, meanwhile: 0 };
    let checked = 0;
    for (const [i, players] of tables.entries()) {
      const g = first + i;
      const rng = createRng(`skyfolk-leak:${g}`);
      const ctx = (now: number) => ({ now, game, rng });
      let now = 0;
      const created = createRoom({
        code: 'ABCD2345',
        gameId: 'skyfolk',
        hostName: 'Host',
        settings: {
          ...DEFAULT_SETTINGS,
          seatOrder: 'random',
          turnTimerSec: 60,
          options: { board: g % 2 === 0 ? 'balanced' : 'first', map },
        },
        now,
      });
      let state = created.state;
      let conns = 0;
      const connOf = new Map<string, string>();
      const deliver = (result: ReturnType<typeof reduceRoom>) => {
        state = result.state;
        if (result.bind) connOf.set(result.bind.seatId, result.bind.conn);
        // Every message of a long game would only repeat the check.
        if (checked < 3_000 || now % 4 === 0)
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
      for (const name of ['Ana', 'Ben', 'Cy', 'Dee', 'Eli'].slice(0, players - 1))
        seats.push(step(null, { t: 'join', ...hello(name), name }).bind?.seatId ?? '');
      for (const seat of seats) step(seat, { t: 'ready', ready: true });
      step(host, { t: 'start' });
      step(null, { t: 'watch', ...hello('Wim'), name: 'Wim' });
      expect((state.game as SkyfolkState).host).toBe(host);

      for (let round = 0; round < 2; round++) {
        for (let guard = 0; state.phase === 'playing'; guard++) {
          if (guard > 10_000) throw new Error('the game did not finish');
          const s = state.game as SkyfolkState;
          const chance = rng.int(40);
          const someone = seats[rng.int(seats.length)] ?? '';
          if (chance === 0) {
            // A connection drops, and comes back on a new one.
            const conn = connOf.get(someone) ?? '';
            const gone = { kind: 'disconnect', seatId: someone, conn } as const;
            deliver(reduceRoom(state, gone, ctx(++now)));
            connOf.delete(someone);
            const seatSecret = state.seats.find((x) => x.id === someone)?.secret ?? '';
            step(null, { t: 'rejoin', ...hello(someone), seatSecret });
            seen.rejoin++;
          } else if (chance === 1 && state.turn?.deadline != null) {
            now = state.turn.deadline;
            const { key } = state.turn;
            deliver(reduceRoom(state, { kind: 'timer', turnKey: key }, ctx(now)));
            seen.timer++;
          } else if (chance === 2) {
            const idle = seats.find((id) => !skyfolk.activePlayers(s).includes(id));
            if (idle === undefined) continue;
            const { out } = step(idle, { t: 'intent', intent: { type: 'roll' } });
            expect(out.map((o) => o.msg.t)).toEqual(['error']);
            seen.refused++;
          } else if (chance === 3 && someone !== host) {
            // The host removes a player, and a newcomer gets the seat with all it holds.
            step(host, { t: 'remove', id: someone });
            connOf.delete(someone);
            step(null, {
              t: 'claim',
              ...hello(`${now}-new`),
              seatId: someone,
              name: 'Newcomer',
            });
            step(host, { t: 'admit', claim: state.claims[0]?.id ?? '', allow: true });
            seen.taken++;
          } else {
            const others = chance < 10 ? (skyfolk.optionalPlayers?.(s) ?? []) : [];
            const movers = others.length > 0 ? others : skyfolk.activePlayers(s);
            const player = movers[rng.int(movers.length)] ?? '';
            const legal = skyfolk.legalIntents(s, player);
            if (legal.length === 0) continue;
            step(player, { t: 'intent', intent: legal[rng.int(legal.length)] });
            if (others.length > 0) seen.meanwhile++;
          }
        }
        expect(state.phase).toBe('finished');
        if (round === 0) step(host, { t: 'rematch' });
      }
    }
    expect(checked).toBeGreaterThan(5_000);
    for (const [what, count] of Object.entries(seen))
      expect(count, what).toBeGreaterThan(10);
  },
);
