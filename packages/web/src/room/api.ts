import type { Phase, RoomSettings } from '@mh-tabletop/platform';
import type * as z from 'zod/mini';

import { zCreatedRoom, zRoomInfo } from './schemas';

export interface AwaySeat {
  id: string;
  name: string;
}

/** What the server tells anyone holding a room's code. */
export interface RoomInfo {
  gameId: string;
  phase: Phase;
  seats: number;
  maxPlayers: number;
  /** Seats whose player is away, which they can ask for from another device. */
  away: AwaySeat[];
}

export interface CreatedRoom {
  code: string;
  seatId: string;
  seatSecret: string;
}

/** The server answered, but not with what was asked for. */
export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`The room server answered ${status}.`);
    this.name = 'ApiError';
  }
}

export async function createRoom(
  base: string,
  body: { gameId: string; hostName: string; settings?: RoomSettings },
): Promise<CreatedRoom> {
  const response = await fetch(`${base}/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.status !== 201) throw new ApiError(response.status);
  return read(response, zCreatedRoom);
}

/** The room's public description, or `null` if there is no such room. */
export async function roomInfo(base: string, code: string): Promise<RoomInfo | null> {
  const response = await fetch(`${base}/rooms/${code}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new ApiError(response.status);
  return read(response, zRoomInfo);
}

/** The response's JSON if it has the expected shape; otherwise an `ApiError`. */
async function read<T>(response: Response, schema: z.ZodMiniType<T>): Promise<T> {
  const parsed = schema.safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) throw new ApiError(response.status);
  return parsed.data;
}

export function socketUrl(base: string, code: string): string {
  return `${base.replace(/^http/, 'ws')}/rooms/${code}/ws`;
}
