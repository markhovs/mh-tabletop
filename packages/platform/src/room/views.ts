import type { RoomView } from '../protocol';
import type { Outgoing, RoomCtx, RoomState } from './types';

/** Who answers claims: the host, or anyone with a seat while the host is away. */
export function mayAdmit(state: RoomState, seatId: string | null): boolean {
  if (seatId === null) return false;
  const host = state.seats.find((s) => s.id === state.hostSeatId);
  return host?.connected === true ? seatId === host.id : true;
}

/** What `seatId` (or a spectator, `null`) may see of the room. */
export function roomViewFor(
  state: RoomState,
  seatId: string | null,
  ctx: RoomCtx,
): RoomView<unknown> {
  const game = state.game;
  const inGame = seatId !== null && state.players.includes(seatId);
  return {
    code: state.code,
    gameId: state.gameId,
    phase: state.phase,
    gameNumber: state.gameNumber,
    you: seatId,
    hostSeatId: state.hostSeatId,
    seats: state.seats.map(({ id, name, connected, ready, open }) => ({
      id,
      name,
      connected,
      ready,
      open,
    })),
    players: state.players,
    settings: state.settings,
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
    claims: mayAdmit(state, seatId)
      ? state.claims.map(({ id, seatId, name }) => ({ id, seatId, name }))
      : [],
    moves: state.moves,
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
