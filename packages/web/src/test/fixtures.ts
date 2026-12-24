import {
  type ChatMessage,
  DEFAULT_SETTINGS,
  owlFor,
  type RoomView,
} from '@mh-tabletop/platform';

import type { RoomInfo } from '../room/api';

/** What the server says about a sandbox table with room for more. */
export function roomInfo(over: Partial<RoomInfo> = {}): RoomInfo {
  return {
    gameId: 'sandbox',
    phase: 'lobby',
    seats: 1,
    maxPlayers: 8,
    away: [],
    watching: true,
    password: false,
    deserted: null,
    ...over,
  };
}

let said = 0;

/** Something Ben said, unless told otherwise. */
export function chatMessage(over: Partial<ChatMessage> = {}): ChatMessage {
  return {
    t: 'chat',
    id: `chat_${++said}`,
    from: 'seat_ben',
    name: 'Ben',
    watching: false,
    text: 'hi',
    at: said,
    ...over,
  };
}

/** A sandbox lobby seen from `you`, with Ana hosting. */
export function lobbyView(over: Partial<RoomView<unknown>> = {}): RoomView<unknown> {
  return {
    code: 'ABCD2345',
    gameId: 'sandbox',
    phase: 'lobby',
    you: 'seat_ana',
    watcher: null,
    watchers: [],
    hostSeatId: 'seat_ana',
    seats: [
      {
        id: 'seat_ana',
        name: 'Ana',
        owl: owlFor('seat_ana'),
        connected: true,
        ready: true,
        open: false,
      },
      {
        id: 'seat_ben',
        name: 'Ben',
        owl: owlFor('seat_ben'),
        connected: true,
        ready: false,
        open: false,
      },
    ],
    settings: DEFAULT_SETTINGS,
    password: false,
    turn: null,
    game: null,
    result: null,
    scores: [],
    gameNumber: 0,
    endedBy: null,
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
      {
        id: 'seat_ana',
        name: 'Ana',
        owl: owlFor('seat_ana'),
        connected: true,
        ready: true,
        open: false,
      },
      {
        id: 'seat_ben',
        name: 'Ben',
        owl: owlFor('seat_ben'),
        connected: true,
        ready: true,
        open: false,
      },
    ],
    turn: { activeSeatIds: ['seat_ana'], deadline: null, seconds: null },
    game: { n: 1 },
    ...over,
  });
}
