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

import { shootout } from './rules';
import { person, threeWay } from './state';
import type { LogEntry, ShootoutState, ShootoutView } from './types';

const game = shootout as GameModule<unknown, unknown, unknown>;

/** What can happen to a card in front of everyone, so that the log may name it. */
const FACE_UP: readonly LogEntry['what'][] = [
  'plays',
  'answers',
  'dodges',
  'discards',
  'drops',
  'flips',
  'shows',
  'picks',
  'takes',
  'uses',
  'trades',
  'stores',
  'guesses',
  'free',
  'locked',
  'explodes',
];

const handsOf = (s: ShootoutState) => Object.values(s.people).flatMap((p) => p.hand);

/** Checks that nothing just written in the log gives a card away. */
function checkLog(before: ShootoutState, after: ShootoutState): void {
  const held = new Set(handsOf(before));
  for (const { id, what, card } of after.log) {
    if (id <= before.logged || card === undefined) continue;
    expect(FACE_UP).toContain(what);
    // A card may only be named when it is taken from where everyone saw it.
    if (what === 'takes') expect(held.has(card), card).toBe(false);
    // Whatever else names it put it down in front of everyone, to be taken in the same move.
    held.delete(card);
  }
}

/** Checks one message against everything its recipient must not know. */
function check({ to, msg }: Outgoing, state: RoomState): void {
  const recipient = typeof to === 'object' && 'seatId' in to ? to.seatId : null;
  const own = msg.t === 'welcome' ? msg.seatId : recipient;
  assertNoLeaks(
    msg,
    state.seats.flatMap((seat) => (seat.id === own ? [] : [seat.secret])),
  );
  if (msg.t !== 'room' || msg.view.game === null) return;

  const s = state.game as ShootoutState;
  const view = msg.view.game as ShootoutView;
  // The log names cards that were played, and may be in a hand again by now.
  const { log, ...rest } = view;
  expect(log).toEqual(s.log);
  const hidden = s.players.flatMap((id) =>
    id === own ? [] : (shootout.secretsOf?.(s, id) ?? []),
  );
  // A card that has to be played was shown to everyone as it was drawn.
  const must = view.events?.must ?? null;
  if (must !== null) {
    expect(log.some(({ what, card }) => what === 'shows' && card === must)).toBe(true);
  }
  const events = view.events === null ? null : { ...view.events, must: null };
  const shown = { ...rest, events };
  assertNoLeaks({ ...msg, view: { ...msg.view, game: shown } }, [...hidden, ...s.deck]);
  expect(view.you).toBe(own);
  // Of the events only the one in force and the next are known.
  if (s.events !== null) {
    const { now, coming } = s.events;
    const {
      now: seen,
      next,
      left,
      after,
      suit,
      must: named,
      ...more
    } = view.events ?? {};
    expect([seen, next, left]).toEqual([now, coming[0] ?? null, coming.length]);
    expect(more).toEqual({});
    expect([after, suit, named]).not.toContain(undefined);
  }

  for (const [id, seenAs] of Object.entries(view.people)) {
    const { role } = person(s, id);
    // Who was out once is known, also if they came back.
    const out = s.fell.includes(id);
    const known =
      id === own || role === 'sheriff' || out || s.won !== null || threeWay(s);
    expect(seenAs.role, id).toBe(known ? role : null);
  }
  if (s.steps.at(-1)?.player !== own) expect(view.private).toEqual([]);
  const plays = own !== null && (!person(s, own).out || person(s, own).ghost === true);
  if (!plays) expect(view.moves).toEqual([]);
}

it.each([
  // The base game for four to seven, then Cowtown for three to eight.
  ['without events', 26, 'off'],
  ['with events', 14, 'both'],
] as const)(
  'tells nobody a hidden card, role or seat secret, from the lobby to a rematch, %s',
  (_, games, events) => {
    const seen = { rejoin: 0, timer: 0, refused: 0, taken: 0, optional: 0, out: 0 };
    let checked = 0;
    for (let g = 0; g < games; g++) {
      const cowtown = events === 'off' ? g >= 14 : g % 2 === 0;
      const rng = createRng(`shootout-leak:${events}:${g}`);
      const ctx = (now: number) => ({ now, game, rng });
      let now = 0;
      const created = createRoom({
        code: 'ABCD2345',
        gameId: 'shootout',
        hostName: 'Host',
        settings: {
          ...DEFAULT_SETTINGS,
          seatOrder: 'random',
          turnTimerSec: 30,
          options: { cowtown, events },
        },
        now,
      });
      let state = created.state;
      let conns = 0;
      const connOf = new Map<string, string>();
      const deliver = (result: ReturnType<typeof reduceRoom>) => {
        const before = state.game as ShootoutState | null;
        const after = result.state.game as ShootoutState | null;
        const same = state.gameNumber === result.state.gameNumber;
        if (before !== null && after !== null && same) checkLog(before, after);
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
      const guests = cowtown ? 2 + (g % 6) : 3 + (g % 4);
      for (const name of ['Ana', 'Ben', 'Cy', 'Dee', 'Eve', 'Fay', 'Gus'].slice(
        0,
        guests,
      )) {
        seats.push(step(null, { t: 'join', ...hello(name), name }).bind?.seatId ?? '');
      }
      for (const seat of seats) step(seat, { t: 'ready', ready: true });
      step(host, { t: 'start' });
      deliver(
        reduceRoom(
          state,
          {
            kind: 'msg',
            conn: 'onlooker',
            seatId: null,
            msg: { t: 'watch', ...hello('Wim'), name: 'Wim' },
          },
          ctx(++now),
        ),
      );

      for (let round = 0; round < 2; round++) {
        for (let guard = 0; state.phase === 'playing'; guard++) {
          if (guard > 20_000) throw new Error('the game did not finish');
          const s = state.game as ShootoutState;
          const roll = rng.int(40);
          const someone = seats[rng.int(seats.length)] ?? '';
          if (roll === 0) {
            // A connection drops, and comes back on a new one.
            const conn = connOf.get(someone) ?? '';
            deliver(
              reduceRoom(
                state,
                { kind: 'disconnect', seatId: someone, conn },
                ctx(++now),
              ),
            );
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
            const idle = seats.find((id) => shootout.legalIntents(s, id).length === 0);
            if (idle === undefined) continue;
            const { out } = step(idle, { t: 'intent', intent: { type: 'end' } });
            expect(out.map((o) => o.msg.t)).toEqual(['error']);
            seen.refused++;
          } else if (roll === 3 && someone !== host) {
            // The host removes a player, and a newcomer gets the seat with its cards.
            step(host, { t: 'remove', id: someone });
            connOf.delete(someone);
            const page = `page-${now}-new`;
            step(null, {
              t: 'claim',
              v: PROTOCOL_VERSION,
              page,
              seatId: someone,
              name: 'Newcomer',
            });
            const claim = state.claims[0]?.id ?? '';
            step(host, { t: 'admit', claim, allow: true });
            seen.taken++;
          } else {
            const optional = shootout.optionalPlayers?.(s) ?? [];
            const movers = [...shootout.activePlayers(s), ...optional];
            const player = movers[rng.int(movers.length)] ?? '';
            const legal = shootout.legalIntents(s, player);
            step(player, { t: 'intent', intent: legal[rng.int(legal.length)] });
            if (optional.includes(player)) seen.optional++;
          }
          if (Object.values(s.people).some((p) => p.out)) seen.out++;
        }
        expect(state.phase).toBe('finished');
        if (round === 0) step(host, { t: 'rematch' });
      }
    }
    expect(checked).toBeGreaterThan(5_000);
    for (const [what, count] of Object.entries(seen)) {
      expect(count, what).toBeGreaterThan(10);
    }
  },
);
