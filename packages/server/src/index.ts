import {
  DEFAULT_SETTINGS,
  errorMessage,
  isRoomCode,
  newRoomCode,
  optionsAllowed,
  zName,
  zOwl,
  zPassword,
  zRoomSettings,
} from '@mh-tabletop/platform';
import { z } from 'zod';

import { gameById } from './games';
import { allowed } from './limits';

export { Room } from './room';

/** What pages post is a few dozen bytes; anything much larger is not from one. */
const MAX_BODY = 2_048;

const zCreate = z.strictObject({
  gameId: z.string().max(40),
  hostName: zName,
  hostOwl: zOwl.optional(),
  settings: zRoomSettings.optional(),
  password: zPassword.optional(),
});

/** Any text may be tried as the password; the room says whether it is right. */
const zEnd = z.strictObject({ password: z.string().optional() });

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname, origin } = new URL(request.url);

    if (pathname === '/health')
      return Response.json({ ok: true, version: env.VERSION.id });

    // The app's pages share this address, so any other origin is another site's
    // page. Browsers leave the header out of a page's own plain reads.
    const from = request.headers.get('Origin');
    if (from !== null && from !== origin) return status(403);

    if (pathname === '/rooms') {
      if (request.method !== 'POST') return status(405);
      if (!(await allowed(env.NEW_TABLES, request))) return slowDown();
      return createRoom(request, ctx);
    }

    const described = /^\/rooms\/([^/]+)$/.exec(pathname);
    if (described !== null) {
      const code = described[1] ?? '';
      if (request.method !== 'GET') return status(405);
      // Counted before anything else, so codes can't be guessed in bulk.
      if (!(await allowed(env.LOOKUPS, request))) return slowDown();
      if (!isRoomCode(code)) return status(404);
      const info = await ctx.exports.Room.getByName(code).info();
      // Browsers forget their seat on a 404, so only a room that is gone gets one.
      if (info === null) return status(404);
      if (info === 'unavailable') return status(503);
      return Response.json(info);
    }

    const match = /^\/rooms\/([^/]+)\/ws$/.exec(pathname);
    if (match !== null) {
      const code = match[1] ?? '';
      if (!(await allowed(env.CONNECTIONS, request))) return slowDown();
      if (!isRoomCode(code)) return status(404);
      // Browsers always say where a socket comes from. One from any other page
      // could act as the player whose browser opened it.
      if (from === null) return status(403);
      if (request.headers.get('Upgrade') !== 'websocket') return status(426);
      return ctx.exports.Room.getByName(code).fetch(request);
    }

    const ended = /^\/rooms\/([^/]+)\/end$/.exec(pathname);
    if (ended !== null) {
      if (request.method !== 'POST') return status(405);
      if (!(await allowed(env.CONNECTIONS, request))) return slowDown();
      return endGame(request, ended[1] ?? '', ctx);
    }

    // Browsers that say they are opening a page never get here. Older ones, those
    // on a plain http address and link previews don't say, and get the app too.
    const page = !pathname.startsWith('/rooms/') && !/\.[^/]*$/.test(pathname);
    if (page && (request.method === 'GET' || request.method === 'HEAD')) {
      const app = await env.ASSETS.fetch(request);
      return pathname === '/' ? app : withoutPreview(app);
    }

    return status(404);
  },
} satisfies ExportedHandler<Env>;

/** The page without what chat apps make a preview of: only the home page has one. */
function withoutPreview(page: Response): Response {
  const drop = { element: (element: Element) => void element.remove() };
  return new HTMLRewriter()
    .on('meta[property^="og:"]', drop)
    .on('meta[name^="twitter:"]', drop)
    .on('meta[name="description"]', drop)
    .transform(page);
}

async function createRoom(request: Request, ctx: ExecutionContext): Promise<Response> {
  const asked = await readBody(request, zCreate);
  if (asked instanceof Response) return asked;
  const { gameId, hostName, hostOwl, password } = asked;
  const game = gameById(gameId);
  if (game === undefined) return status(400);
  const settings = asked.settings ?? { ...DEFAULT_SETTINGS, ...game.defaults };
  if (settings.turnTimerSec > 0 && game.autoMove === undefined) return status(400);
  if (!optionsAllowed(game.options ?? [], settings.options)) return status(400);

  // Codes are random over 32^8, so a clash is rare; so is a room that fails to
  // start, which Cloudflare's own faults can cause. Another code gets past both,
  // and what may be left of the first is cleared away like any idle room.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newRoomCode();
    try {
      const created = await ctx.exports.Room.getByName(code).create({
        code,
        gameId,
        hostName,
        hostOwl,
        settings,
        password,
      });
      if (created !== null) return Response.json({ code, ...created }, { status: 201 });
    } catch (error) {
      console.error(
        JSON.stringify({
          event: 'create_failed',
          error: error instanceof Error ? error.message : 'unknown',
        }),
      );
    }
  }
  return status(503);
}

/** Ends the game of a table that everyone has left, or says why not. */
async function endGame(
  request: Request,
  code: string,
  ctx: ExecutionContext,
): Promise<Response> {
  const asked = await readBody(request, zEnd);
  if (asked instanceof Response) return asked;
  if (!isRoomCode(code)) return status(404);
  const refusal = await ctx.exports.Room.getByName(code).end(asked.password);
  if (refusal === null) return status(204);
  if (refusal === 'gone') return status(404);
  if (refusal === 'unavailable') return status(503);
  return refusal === 'not_away'
    ? Response.json(
        { code: refusal, message: 'Someone was at the table just now.' },
        { status: 409 },
      )
    : Response.json({ code: refusal, message: errorMessage(refusal) }, { status: 403 });
}

/** The body as `schema` has it, or the answer to one that isn't. */
async function readBody<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<T | Response> {
  const text = await readText(request, MAX_BODY);
  if (text === null) return status(413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return status(400);
  }
  const parsed = schema.safeParse(body);
  return parsed.success ? parsed.data : status(400);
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

/** Turned away for a minute: every limit counts per minute. */
function slowDown(): Response {
  return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
}

function status(code: number): Response {
  return new Response(null, { status: code });
}
