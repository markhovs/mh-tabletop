import { DEFAULT_SETTINGS, type RoomView } from '@mh-tabletop/platform';

/** A sandbox lobby seen from `you`, with Ana hosting. */
export function lobbyView(over: Partial<RoomView<unknown>> = {}): RoomView<unknown> {
  return {
    code: 'ABCD2345',
    gameId: 'sandbox',
    phase: 'lobby',
    you: 'seat_ana',
    hostSeatId: 'seat_ana',
    seats: [
      { id: 'seat_ana', name: 'Ana', connected: true, ready: true, open: false },
      { id: 'seat_ben', name: 'Ben', connected: true, ready: false, open: false },
    ],
    settings: DEFAULT_SETTINGS,
    turn: null,
    game: null,
    result: null,
    gameNumber: 0,
    claims: [],
    moves: [],
    players: [],
    ...over,
  };
}

/** The same table mid-game: Ana to play, no turn timer. */
export function playingView(over: Partial<RoomView<unknown>> = {}): RoomView<unknown> {
  return lobbyView({
    phase: 'playing',
    gameNumber: 1,
    players: ['seat_ana', 'seat_ben'],
    seats: [
      { id: 'seat_ana', name: 'Ana', connected: true, ready: true, open: false },
      { id: 'seat_ben', name: 'Ben', connected: true, ready: true, open: false },
    ],
    turn: { activeSeatIds: ['seat_ana'], deadline: null },
    game: { n: 1 },
    ...over,
  });
}
