import type { RoomView } from '../protocol';
import type { Outgoing, RoomCtx, RoomState } from './types';

/** What `seatId` (or a spectator, `null`) may see of the room. */
export function roomViewFor(
  state: RoomState,
  seatId: string | null,
  ctx: RoomCtx,
): RoomView<unknown> {
  const game = state.game;
  return {
    code: state.code,
    gameId: state.gameId,
    phase: state.phase,
    gameNumber: state.gameNumber,
    you: seatId,
    hostSeatId: state.hostSeatId,
    seats: state.seats.map(({ id, name, connected, ready }) => ({
      id,
      name,
      connected,
      ready,
    })),
    settings: state.settings,
    turn:
      state.phase === 'playing' && game !== null && state.turn !== null
        ? {
            activeSeatIds: [...ctx.game.activePlayers(game)],
            deadline: state.turn.deadline,
          }
        : null,
    game: game === null ? null : ctx.game.viewFor(game, seatId),
    result: game === null ? null : ctx.game.result(game),
  };
}

/** One `room` message per connected seat, each with that seat's own view. */
export function viewsForAll(state: RoomState, ctx: RoomCtx): Outgoing[] {
  return state.seats
    .filter((seat) => seat.connected)
    .map((seat) => ({
      to: { seatId: seat.id },
      msg: { t: 'room', view: roomViewFor(state, seat.id, ctx), now: ctx.now },
    }));
}
