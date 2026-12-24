import type { RoomView } from '../protocol';
import type { Claim, Outgoing, RoomCtx, RoomState } from './types';

/**
 * Who answers a claim. A player coming back on another device can be let in by
 * the host, or by anyone with a seat while the host is away. Giving an open
 * seat to someone new is for the host alone, who emptied it.
 */
export function mayAdmit(
  state: RoomState,
  seatId: string | null,
  { seatId: wanted }: Claim,
): boolean {
  if (seatId === null) return false;
  if (seatId === state.hostSeatId) return true;
  const find = (id: string) => state.seats.find((s) => s.id === id);
  return find(wanted)?.open !== true && find(state.hostSeatId)?.connected !== true;
}

/** The table's clock for the game's current step, in seconds; 0 without a clock. */
export function stepSeconds(
  { game, settings: { turnTimerSec } }: RoomState,
  ctx: RoomCtx,
): number {
  return turnTimerSec === 0
    ? 0
    : (ctx.game.stepSeconds?.(game, turnTimerSec) ?? turnTimerSec);
}

/** What `seatId` may see of the room, or with `null`, someone without a seat: `watcher`. */
export function roomViewFor(
  state: RoomState,
  seatId: string | null,
  ctx: RoomCtx,
  watcher: string | null = null,
): RoomView<unknown> {
  const game = state.game;
  const inGame = seatId !== null && state.players.includes(seatId);
  return {
    code: state.code,
    gameId: state.gameId,
    phase: state.phase,
    gameNumber: state.gameNumber,
    endedBy: state.endedBy,
    you: seatId,
    watcher,
    hostSeatId: state.hostSeatId,
    seats: state.seats.map(({ id, name, owl, connected, ready, open }) => ({
      id,
      name,
      owl,
      connected,
      ready,
      open,
    })),
    watchers: state.watchers.map(({ id, name, next }) => ({ id, name, next })),
    players: state.players,
    settings: state.settings,
    password: state.password !== null,
    turn:
      state.phase === 'playing' && game !== null && state.turn !== null
        ? {
            activeSeatIds: [...ctx.game.activePlayers(game)],
            deadline: state.turn.deadline,
            // Without a clock, only a disconnected player's grace runs out.
            seconds:
              state.turn.deadline === null
                ? null
                : stepSeconds(state, ctx) || state.settings.disconnectGraceSec,
          }
        : null,
    // The game only knows its own players; anyone else looks on.
    game: game === null ? null : ctx.game.viewFor(game, inGame ? seatId : null),
    result: game === null ? null : ctx.game.result(game),
    scores: state.phase === 'playing' ? [] : state.scores,
    claims: state.claims
      .filter((claim) => mayAdmit(state, seatId, claim))
      .map(({ id, seatId, name }) => ({ id, seatId, name })),
    moves: state.moves,
  };
}

/** One `room` message per connected seat and watcher, each with their own view. */
export function viewsForAll(state: RoomState, ctx: RoomCtx): Outgoing[] {
  const { now } = ctx;
  return [
    ...state.seats
      .filter((seat) => seat.connected)
      .map(
        ({ id }): Outgoing => ({
          to: { seatId: id },
          msg: { t: 'room', view: roomViewFor(state, id, ctx), now },
        }),
      ),
    ...state.watchers.map(
      ({ id, conn }): Outgoing => ({
        to: { conn },
        msg: { t: 'room', view: roomViewFor(state, null, ctx, id), now },
      }),
    ),
  ];
}
