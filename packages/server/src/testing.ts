import { exports } from 'cloudflare:workers';
import type { ClientMessage, ServerMessage } from '@mh-tabletop/platform';
import { PROTOCOL_VERSION } from '@mh-tabletop/platform';

export const BASE = 'https://rooms.test';

let visitors = 0;
/**
 * A request to the server from a visitor of its own, as from a different
 * address each time, so the per-visitor limits stay out of tests about
 * anything else.
 */
export function serve(url: string, init: RequestInit = {}): Promise<Response> {
  visitors++;
  const ip = `198.51.${Math.floor(visitors / 250) % 250}.${visitors % 250}`;
  const headers = new Headers(init.headers);
  if (!headers.has('CF-Connecting-IP')) headers.set('CF-Connecting-IP', ip);
  return exports.default.fetch(url, { ...init, headers });
}
/** The app's own pages, which come from the same address as its rooms. */
export const ORIGIN = BASE;

export async function createRoom(
  body: unknown = { gameId: 'sandbox', hostName: 'Host' },
  origin: string | null = ORIGIN,
) {
  return serve(`${BASE}/rooms`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(origin === null ? {} : { Origin: origin }),
    },
    body: JSON.stringify(body),
  });
}

export async function newRoom() {
  const response = await createRoom();
  return (await response.json()) as { code: string; seatId: string; seatSecret: string };
}

export function upgrade(code: string, origin: string | null = ORIGIN) {
  return serve(`${BASE}/rooms/${code}/ws`, {
    headers: { Upgrade: 'websocket', ...(origin === null ? {} : { Origin: origin }) },
  });
}

/** A test client: every message it receives, plus a way to wait for the next one. */
export interface Client {
  ws: WebSocket;
  /** What the room said first, before anything was asked of it. */
  hello: ServerMessage;
  received: ServerMessage[];
  send(msg: ClientMessage | string | ArrayBuffer): void;
  next(): Promise<ServerMessage>;
  closed: Promise<{ code: number; reason: string }>;
}

export async function connect(code: string): Promise<Client> {
  const response = await upgrade(code);
  const ws = response.webSocket;
  if (ws === null) throw new Error(`no socket: ${response.status}`);
  ws.accept();
  const received: ServerMessage[] = [];
  const waiting: Array<(msg: ServerMessage) => void> = [];
  let read = 0;
  let greet: ((msg: ServerMessage) => void) | null = null;
  const greeted = new Promise<ServerMessage>((resolve) => {
    greet = resolve;
  });
  ws.addEventListener('message', (event) => {
    if (event.data === 'pong') return;
    const msg = JSON.parse(String(event.data)) as ServerMessage;
    // The greeting is kept apart: what a test reads begins after it.
    if (greet !== null) {
      greet(msg);
      greet = null;
      return;
    }
    received.push(msg);
    waiting.shift()?.(msg);
  });
  const closed = new Promise<{ code: number; reason: string }>((resolve) =>
    ws.addEventListener('close', (event) =>
      resolve({ code: event.code, reason: event.reason }),
    ),
  );
  const hello = await greeted;
  if (hello.t !== 'hello') throw new Error(`the room spoke first with ${hello.t}`);
  return {
    ws,
    hello,
    received,
    closed,
    send(msg) {
      ws.send(
        typeof msg === 'object' && !(msg instanceof ArrayBuffer)
          ? JSON.stringify(msg)
          : msg,
      );
    },
    next() {
      const msg = received[read];
      if (msg !== undefined) {
        read++;
        return Promise.resolve(msg);
      }
      return new Promise((resolve) =>
        waiting.push((m) => {
          read++;
          resolve(m);
        }),
      );
    },
  };
}

/** Collects the next `n` messages. */
export const take = async (client: Client, n: number) => {
  const out = [];
  for (let i = 0; i < n; i++) out.push(await client.next());
  return out;
};

/** A room with a seated, connected host and `guests` joined players. */
export async function table(guests: number, settings?: object, gameId = 'sandbox') {
  const response = await createRoom({ gameId, hostName: 'Host', settings });
  const { code, seatSecret } = (await response.json()) as Record<string, string>;
  const host = await connect(code ?? '');
  host.send({
    t: 'rejoin',
    v: PROTOCOL_VERSION,
    page: 'test-page',
    seatSecret: seatSecret ?? '',
  });
  await take(host, 2);
  const players = [host];
  for (let i = 0; i < guests; i++) {
    const guest = await connect(code ?? '');
    guest.send({ t: 'join', v: PROTOCOL_VERSION, page: `page-of-P${i}`, name: `P${i}` });
    await take(guest, 2);
    for (const p of players) await p.next();
    players.push(guest);
  }
  return { code: code ?? '', seatSecret: seatSecret ?? '', players };
}

/** Readies everyone and starts; returns once every player has seen the game begin. */
export async function start(players: Client[]) {
  for (const p of players) {
    p.send({ t: 'ready', ready: true });
    for (const q of players) await q.next();
  }
  players[0]?.send({ t: 'start' });
  for (const p of players) await p.next();
}
