import {
  type ClientMessage,
  createRng,
  createRoom,
  DEFAULT_SETTINGS,
  type GameModule,
  type Outgoing,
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

it('sends no player another player’s hand or any seat secret, from lobby to rematch', () => {
  let checked = 0;
  for (let g = 0; g < 50; g++) {
    const rng = createRng(`room-leak:${g}`);
    const ctx = (now: number) => ({ now, game, rng });
    let now = 0;
    const created = createRoom({
      code: 'ABCD2345',
      gameId: 'sandbox',
      hostName: 'Host',
      settings: { ...DEFAULT_SETTINGS, seatOrder: 'random' },
      now,
    });
    let state = created.state;
    const step = (seatId: string | null, msg: ClientMessage) => {
      const result = reduceRoom(
        state,
        { kind: 'msg', conn: `conn-${seatId}`, seatId, msg },
        ctx(++now),
      );
      state = result.state;
      for (const out of result.out) check(out, state);
      checked += result.out.length;
      return result;
    };

    const seats = [created.hostSeat.id];
    step(null, { t: 'rejoin', v: 1, seatSecret: created.hostSeat.secret });
    for (const name of ['Ana', 'Ben', 'Cy'])
      seats.push(step(null, { t: 'join', v: 1, name }).bind?.seatId ?? '');
    for (const seat of seats) step(seat, { t: 'ready', ready: true });
    step(seats[0] ?? '', { t: 'start' });

    for (let round = 0; round < 2; round++) {
      for (let guard = 0; state.phase === 'playing'; guard++) {
        if (guard > 500) throw new Error('the room game did not finish');
        const player = game.activePlayers(state.game)[0] ?? '';
        const legal = game.legalIntents(state.game, player);
        step(player, { t: 'intent', intent: legal[rng.int(legal.length)] });
        if (rng.int(5) === 0) step(player, { t: 'chat', text: 'nice' });
      }
      expect(state.phase).toBe('finished');
      if (round === 0) step(seats[0] ?? '', { t: 'rematch' });
    }
  }
  expect(checked).toBeGreaterThan(5_000);
});
