import type { Owl, Phase, RoomSettings } from '@mh-tabletop/platform';
import type * as z from 'zod/mini';

import { zCreatedRoom, zEndRefusal, zRoomInfo } from './schemas';

export interface AwaySeat {
  id: string;
  name: string;
  owl: Owl;
  /** Nobody's any more, so a newcomer can ask for it; otherwise its player can, from another device. */
  open: boolean;
}

/** What the server tells anyone holding a room's code. */
export interface RoomInfo {
  gameId: string;
  phase: Phase;
  seats: number;
  maxPlayers: number;
  /** Seats that can be asked for. */
  away: AwaySeat[];
  /** There is a place to watch from. */
  watching: boolean;
  /** Newcomers need the table's password. */
  password: boolean;
  /** For how long everyone has been away from a game that can be ended for it, in ms. */
  deserted: number | null;
}

/** Why the table didn't end its game. */
export interface EndRefusal {
  code: 'not_away' | 'needs_password' | 'wrong_password' | 'too_many_guesses';
  message: string;
}

export interface CreatedRoom {
  code: string;
  seatId: string;
  seatSecret: string;
}

/** A request without an answer after this long has failed, in ms. */
const PATIENCE = 10_000;

/** The server answered, but not with what was asked for. */
export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`The room server answered ${status}.`);
    this.name = 'ApiError';
  }
}

export async function createRoom(body: {
  gameId: string;
  hostName: string;
  hostOwl?: Owl;
  settings?: RoomSettings;
  password?: string;
}): Promise<CreatedRoom> {
  const response = await fetch('/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(PATIENCE),
  });
  if (response.status !== 201) throw new ApiError(response.status);
  return read(response, zCreatedRoom);
}

/** The room's public description, or `null` if there is no such room. */
export async function roomInfo(code: string): Promise<RoomInfo | null> {
  const response = await fetch(`/rooms/${code}`, {
    signal: AbortSignal.timeout(PATIENCE),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new ApiError(response.status);
  return read(response, zRoomInfo);
}

/** Ends the game of a table everyone has left. Says why the table wouldn't, or `null` once it is over. */
export async function endGame(
  code: string,
  key: { password?: string },
): Promise<EndRefusal | null> {
  const response = await fetch(`/rooms/${code}/end`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(key),
    signal: AbortSignal.timeout(PATIENCE),
  });
  if (response.ok) return null;
  return read(response, zEndRefusal);
}

/** The response's JSON if it has the expected shape; otherwise an `ApiError`. */
async function read<T>(response: Response, schema: z.ZodMiniType<T>): Promise<T> {
  const parsed = schema.safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) throw new ApiError(response.status);
  return parsed.data;
}

/** Sockets need a whole address: this page's, and as secure. */
export function socketUrl(code: string, origin = location.origin): string {
  return `${origin.replace(/^http/, 'ws')}/rooms/${code}/ws`;
}
