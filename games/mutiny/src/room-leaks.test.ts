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

import { mutiny } from './rules';
import { CHARACTERS, type MutinyState, type MutinyView } from './types';

const game = mutiny as GameModule<unknown, unknown, unknown>;
const NAMES = ['Ana', 'Ben', 'Cy', 'Dee', 'Eve'];

/** Checks one message against everything its recipient must not know. */
function check({ to, msg }: Outgoing, state: RoomState): void {
  const recipient = typeof to === 'object' && 'seatId' in to ? to.seatId : null;
  const own = msg.t === 'welcome' ? msg.seatId : recipient;
  const s = state.game as MutinyState | null;
  assertNoLeaks(msg, [
    ...state.seats.flatMap((seat) => (seat.id === own ? [] : [seat.secret])),
    // Whoever knows it can deal the game again.
    ...(s === null ? [] : [s.seed]),
  ]);
  if (msg.t !== 'room') {
    assertNoLeaks(msg, CHARACTERS);
    return;
  }
  if (s === null || msg.view.game === null) return;

  const { hand, drawn, cards, play, question, happened, ...open } = msg.view
    .game as MutinyView;
  expect(open.you).toBe(own);
  expect(hand).toEqual(own === null ? null : s.hands[own]);
  expect(drawn).toEqual(
    s.step.kind === 'exchange' && s.turn === own ? s.step.drawn : null,
  );
  for (const [id, seen] of Object.entries(cards))
    expect(seen).toEqual(s.hands[id]?.map((c) => (c.lost ? c.who : null)));
  // What was claimed and what was lost is all that names anyone.
  expect(play).toEqual(s.play);
  expect(happened).toEqual(s.happened);
  if ('who' in question) expect(s.step).toMatchObject({ who: question.who });
  assertNoLeaks({ ...msg.view, game: open }, CHARACTERS);
}

it('tells nobody a card or a seat secret, from the lobby to a rematch', () => {
  const seen = { rejoin: 0, timer: 0, refused: 0, taken: 0 };
  let checked = 0;
  for (let g = 0; g < 48; g++) {
    const rng = createRng(`mutiny-leak:${g}`);
    const ctx = (now: number) => ({ now, game, rng });
    let now = 0;
    const created = createRoom({
      code: 'ABCD2345',
      gameId: 'mutiny',
      hostName: 'Host',
      settings: {
        ...DEFAULT_SETTINGS,
        seatOrder: 'random',
        turnTimerSec: 30,
        options: { pick: g % 2 === 0 },
      },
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
    // Two to six players.
    for (const name of NAMES.slice(0, 1 + (g % 5))) {
      seats.push(step(null, { t: 'join', ...hello(name), name }).bind?.seatId ?? '');
    }
    for (const seat of seats) step(seat, { t: 'ready', ready: true });
    step(host, { t: 'start' });
    step(null, { t: 'watch', ...hello('Wim'), name: 'Wim' });

    for (let round = 0; round < 2; round++) {
      for (let guard = 0; state.phase === 'playing'; guard++) {
        if (guard > 5_000) throw new Error('the game did not finish');
        const s = state.game as MutinyState;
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
          const idle = seats.find((id) => mutiny.legalIntents(s, id).length === 0);
          if (idle === undefined) continue;
          const { out } = step(idle, {
            t: 'intent',
            intent: { type: 'pass', step: s.asked },
          });
          expect(out.map((o) => o.msg.t)).toEqual(['error']);
          seen.refused++;
        } else if (roll === 3 && someone !== host) {
          // The host removes a player, and a newcomer gets the seat with its crew.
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
          const movers = mutiny.activePlayers(s);
          const player = movers[rng.int(movers.length)] ?? '';
          const legal = mutiny.legalIntents(s, player);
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
