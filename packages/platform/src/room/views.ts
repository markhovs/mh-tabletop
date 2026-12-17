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
    endedByUpdate: state.endedByUpdate,
    you: seatId,
    watcher,
    hostSeatId: state.hostSeatId,
    seats: state.seats.map(({ id, name, connected, ready, open }) => ({
      id,
      name,
      connected,
      ready,
      open,
    })),
    watchers: state.watchers.map(({ id, name }) => ({ id, name })),
    players: state.players,
    settings: state.settings,
    password: state.password !== null,
    turn:
      state.phase === 'playing' && game !== null && state.turn !== null
        ? {
            activeSeatIds: [...ctx.game.activePlayers(game)],
            deadline: state.turn.deadline,
          }
        : null,
    // The game only knows its own players; anyone else looks on.
    game: game === null ? null : ctx.game.viewFor(game, inGame ? seatId : null),
    result: game === null ? null : ctx.game.result(game),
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
