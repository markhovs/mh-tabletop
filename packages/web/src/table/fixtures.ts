import type { RoomView } from '@mh-tabletop/platform';

/** A sandbox lobby seen from `you`, with Ana hosting. */
export function lobbyView(over: Partial<RoomView<unknown>> = {}): RoomView<unknown> {
  return {
    code: 'ABCD2345',
    gameId: 'sandbox',
    phase: 'lobby',
    you: 'seat_ana',
    hostSeatId: 'seat_ana',
    seats: [
      { id: 'seat_ana', name: 'Ana', connected: true, ready: true },
      { id: 'seat_ben', name: 'Ben', connected: true, ready: false },
    ],
    settings: { turnTimerSec: 0, disconnectGraceSec: 60, seatOrder: 'joined' },
    turn: null,
    game: null,
    result: null,
    ...over,
  };
}
