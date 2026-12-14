import type { ClientMessage, ServerMessage } from '@mh-tabletop/platform';
import { exports } from 'cloudflare:workers';

export const ORIGIN = 'http://localhost:5173';
export const BASE = 'https://rooms.test';

export async function createRoom(
  body: unknown = { gameId: 'sandbox', hostName: 'Host' },
  origin: string | null = ORIGIN,
) {
  return exports.default.fetch(`${BASE}/rooms`, {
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
  return exports.default.fetch(`${BASE}/rooms/${code}/ws`, {
    headers: { Upgrade: 'websocket', ...(origin === null ? {} : { Origin: origin }) },
  });
}

/** A test client: every message it receives, plus a way to wait for the next one. */
export interface Client {
  ws: WebSocket;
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
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data)) as ServerMessage;
    received.push(msg);
    waiting.shift()?.(msg);
  });
  const closed = new Promise<{ code: number; reason: string }>((resolve) =>
    ws.addEventListener('close', (event) =>
      resolve({ code: event.code, reason: event.reason }),
    ),
  );
  return {
    ws,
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
