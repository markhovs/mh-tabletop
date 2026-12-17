import {
  DEFAULT_SETTINGS,
  isRoomCode,
  newRoomCode,
  optionsAllowed,
  zName,
  zPassword,
  zRoomSettings,
} from '@mh-tabletop/platform';
import { z } from 'zod';

import { gameById } from './games';

export { Room } from './room';

/** A create request is a few dozen bytes; anything much larger is not one. */
const MAX_CREATE_BODY = 2_048;

const zCreate = z.strictObject({
  gameId: z.string().max(40),
  hostName: zName,
  settings: zRoomSettings.optional(),
  password: zPassword.optional(),
});

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url);
    const origins = env.ALLOWED_ORIGINS.split(',');
    const origin = request.headers.get('Origin');
    const cors: Record<string, string> =
      origin !== null && origins.includes(origin)
        ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
        : {};

    if (pathname === '/health') return Response.json({ ok: true });

    if (pathname === '/rooms') {
      // Browsers always send an Origin here; only ours may create rooms.
      if (origin !== null && !origins.includes(origin)) return status(403);
      if (request.method === 'OPTIONS') return preflight(cors, 'POST');
      if (request.method !== 'POST') return status(405, cors);
      return createRoom(request, ctx, cors);
    }

    const described = /^\/rooms\/([^/]+)$/.exec(pathname);
    if (described !== null) {
      const code = described[1] ?? '';
      if (origin !== null && !origins.includes(origin)) return status(403);
      if (request.method === 'OPTIONS') return preflight(cors, 'GET');
      if (request.method !== 'GET') return status(405, cors);
      if (!isRoomCode(code)) return status(404, cors);
      const info = await ctx.exports.Room.getByName(code).info();
      // Browsers forget their seat on a 404, so only a room that is gone gets one.
      if (info === null) return status(404, cors);
      if (info === 'unavailable') return status(503, cors);
      return Response.json(info, { headers: cors });
    }

    const match = /^\/rooms\/([^/]+)\/ws$/.exec(pathname);
    if (match !== null) {
      const code = match[1] ?? '';
      if (!isRoomCode(code)) return status(404);
      // A socket from any other page could act as the player whose browser opened it.
      if (origin === null || !origins.includes(origin)) return status(403);
      if (request.headers.get('Upgrade') !== 'websocket') return status(426);
      return ctx.exports.Room.getByName(code).fetch(request);
    }

    return status(404);
  },
} satisfies ExportedHandler<Env>;

async function createRoom(
  request: Request,
  ctx: ExecutionContext,
  cors: Record<string, string>,
): Promise<Response> {
  const text = await readText(request, MAX_CREATE_BODY);
  if (text === null) return status(413, cors);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return status(400, cors);
  }
  const parsed = zCreate.safeParse(body);
  if (!parsed.success) return status(400, cors);
  const { gameId, hostName, settings = DEFAULT_SETTINGS, password } = parsed.data;
  const game = gameById(gameId);
  if (game === undefined) return status(400, cors);
  if (settings.turnTimerSec > 0 && game.autoMove === undefined) return status(400, cors);
  if (!optionsAllowed(game.options ?? [], settings.options)) return status(400, cors);

  // Codes are random over 32^8; a clash is rare, so a few tries always suffice.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newRoomCode();
    const created = await ctx.exports.Room.getByName(code).create({
      code,
      gameId,
      hostName,
      settings,
      password,
    });
    if (created !== null) {
      return Response.json({ code, ...created }, { status: 201, headers: cors });
    }
  }
  return status(503, cors);
}

/** Reads a body as text, giving up with `null` as soon as it passes `max` bytes. */
async function readText(request: Request, max: number): Promise<string | null> {
  if (Number(request.headers.get('Content-Length') ?? 0) > max) return null;
  if (request.body === null) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function preflight(cors: Record<string, string>, method: string): Response {
  return new Response(null, {
    status: 204,
    headers: {
      ...cors,
      'Access-Control-Allow-Methods': method,
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    },
  });
}

function status(code: number, headers: Record<string, string> = {}): Response {
  return new Response(null, { status: code, headers });
}
