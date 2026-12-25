import { DISCONNECT_GRACE, type ServerMessage, TURN_TIMERS } from '@mh-tabletop/platform';
import * as z from 'zod/mini';

import type { CreatedRoom, EndRefusal, RoomInfo } from './api';

const zPhase = z.enum(['lobby', 'playing', 'finished']);

/** Drawn as it comes: the server only ever sends owls there are. */
const zOwl = z.object({
  colour: z.number(),
  tufts: z.number(),
  eyes: z.number(),
  extra: z.number(),
});

const zRoomView = z.object({
  code: z.string(),
  gameId: z.string(),
  phase: zPhase,
  gameNumber: z.number(),
  endedBy: z.nullable(z.enum(['update', 'absence'])),
  you: z.nullable(z.string()),
  watcher: z.nullable(z.string()),
  hostSeatId: z.string(),
  seats: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      owl: zOwl,
      connected: z.boolean(),
      ready: z.boolean(),
      open: z.boolean(),
    }),
  ),
  watchers: z.array(z.object({ id: z.string(), name: z.string(), next: z.boolean() })),
  players: z.array(z.string()),
  settings: z.object({
    turnTimerSec: z.literal(TURN_TIMERS),
    disconnectGraceSec: z.literal(DISCONNECT_GRACE),
    seatOrder: z.enum(['joined', 'random']),
    watching: z.boolean(),
    options: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  }),
  password: z.boolean(),
  turn: z.nullable(
    z.object({
      activeSeatIds: z.array(z.string()),
      deadline: z.nullable(z.number()),
      seconds: z.nullable(z.number()),
    }),
  ),
  // Each game reads its own view.
  game: z.unknown(),
  result: z.nullable(z.object({ winners: z.array(z.string()) })),
  scores: z.array(
    z.object({
      number: z.number(),
      players: z.array(z.object({ id: z.string(), name: z.string() })),
      winners: z.array(z.string()),
      // The game reads its own: the platform only carries it.
      summary: z.unknown(),
    }),
  ),
  claims: z.array(
    z.object({ id: z.string(), seatId: z.string(), name: z.nullable(z.string()) }),
  ),
  moves: z.array(z.object({ id: z.string(), name: z.string(), by: z.string() })),
});

const zChatLine = z.object({
  id: z.string(),
  from: z.string(),
  name: z.string(),
  watching: z.boolean(),
  text: z.string(),
  at: z.number(),
});

/** Every message a room sends; its type must match the protocol's `ServerMessage` exactly. */
export const zServerMessage = z.discriminatedUnion('t', [
  z.object({ t: z.literal('hello'), version: z.string() }),
  z.object({
    t: z.literal('welcome'),
    seatId: z.string(),
    seatSecret: z.string(),
  }),
  z.object({ t: z.literal('room'), view: zRoomView, now: z.number() }),
  z.extend(zChatLine, { t: z.literal('chat') }),
  z.object({ t: z.literal('chat_log'), lines: z.array(zChatLine) }),
  z.object({ t: z.literal('signal'), from: z.string(), signal: z.unknown() }),
  z.object({
    t: z.literal('error'),
    code: z.enum([
      'bad_message',
      'version',
      'room_full',
      'already_started',
      'bad_secret',
      'not_host',
      'not_ready',
      'not_your_turn',
      'illegal',
      'rate_limited',
      'replaced',
      'not_away',
      'not_admitted',
      'removed',
      'no_watching',
      'watchers_full',
      'needs_password',
      'wrong_password',
      'too_many_guesses',
    ]),
    message: z.string(),
    of: z.nullable(
      z.enum([
        'join',
        'rejoin',
        'claim',
        'watch',
        'next',
        'admit',
        'remove',
        'ready',
        'owl',
        'settings',
        'password',
        'start',
        'intent',
        'chat',
        'signal',
        'rematch',
        'leave',
      ]),
    ),
  }),
]);

/** A server message, or `null` for anything that is not one. */
export function parseServerMessage(data: unknown): ServerMessage | null {
  const parsed = zServerMessage.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export const zRoomInfo = z.object({
  gameId: z.string(),
  phase: zPhase,
  seats: z.number(),
  maxPlayers: z.number(),
  away: z.array(
    z.object({ id: z.string(), name: z.string(), owl: zOwl, open: z.boolean() }),
  ),
  watching: z.boolean(),
  password: z.boolean(),
  deserted: z.nullable(z.number()),
}) satisfies z.ZodMiniType<RoomInfo>;

export const zEndRefusal = z.object({
  code: z.enum(['not_away', 'needs_password', 'wrong_password', 'too_many_guesses']),
  message: z.string(),
}) satisfies z.ZodMiniType<EndRefusal>;

export const zCreatedRoom = z.object({
  code: z.string(),
  seatId: z.string(),
  seatSecret: z.string(),
}) satisfies z.ZodMiniType<CreatedRoom>;
