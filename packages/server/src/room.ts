import {
  type ClientMessage,
  createRoom,
  type ErrorCode,
  errorMessage,
  type Outgoing,
  parseClientMessage,
  type RoomInput,
  type RoomSettings,
  type RoomState,
  reduceRoom,
  type ServerMessage,
} from '@mh-tabletop/platform';
import { DurableObject } from 'cloudflare:workers';

import { GAMES } from './games';

/** What a socket remembers about itself across hibernation. */
interface Attachment {
  conn: string;
  seatId: string | null;
}

/** Sockets a room accepts beyond its largest possible table, for spectators and retries. */
const SOCKET_SLACK = 8;

/** Closes a socket whose seat moved to a newer connection. */
const REPLACED = 4000;

const ROOM_KEY = 'room';

/**
 * One game room. It keeps the room's state in storage and runs every input
 * through `reduceRoom`; it only binds sockets to seats and delivers what the
 * reducer says to send. No game rules live here.
 */
export class Room extends DurableObject<Env> {
  /** Creates the room, unless this code is already taken. */
  create(p: {
    code: string;
    gameId: string;
    hostName: string;
    settings: RoomSettings;
  }): { seatId: string; seatSecret: string } | null {
    if (this.load() !== undefined) return null;
    const { state, hostSeat } = createRoom({ ...p, now: Date.now() });
    this.save(state);
    return { seatId: hostSeat.id, seatSecret: hostSeat.secret };
  }

  override fetch(_request: Request): Response {
    const state = this.load();
    const game = state && GAMES[state.gameId];
    if (state === undefined || game === undefined) {
      return new Response('Not found', { status: 404 });
    }
    if (this.ctx.getWebSockets().length >= game.maxPlayers + SOCKET_SLACK) {
      return new Response('Room is busy', { status: 429 });
    }
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    const conn = crypto.randomUUID();
    this.ctx.acceptWebSocket(server, [conn]);
    server.serializeAttachment({ conn, seatId: null } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    const { conn, seatId } = attachment(ws);
    const parsed =
      typeof message === 'string'
        ? parseClientMessage(message)
        : ({ ok: false, code: 'bad_message' } as const);
    if (!parsed.ok) {
      reply(ws, parsed.code);
      return;
    }
    this.step({ kind: 'msg', conn, seatId, msg: parsed.msg }, ws, parsed.msg);
  }

  override webSocketClose(ws: WebSocket, code: number, reason: string): void {
    // Complete the closing handshake.
    if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) {
      ws.close(code, reason);
    } else {
      ws.close();
    }
    this.gone(ws);
  }

  override webSocketError(ws: WebSocket): void {
    this.gone(ws);
  }

  private gone(ws: WebSocket): void {
    const { conn, seatId } = attachment(ws);
    if (seatId !== null) this.step({ kind: 'disconnect', seatId, conn });
  }

  /** Runs one input through the reducer, then saves, binds, drops, and delivers. */
  private step(input: RoomInput, from?: WebSocket, msg?: ClientMessage): void {
    const state = this.load();
    const game = state && GAMES[state.gameId];
    if (state === undefined || game === undefined) {
      from?.close(1000, 'This room has closed.');
      return;
    }
    let result: ReturnType<typeof reduceRoom>;
    try {
      result = reduceRoom(state, input, { now: Date.now(), game });
    } catch (error) {
      console.error(
        JSON.stringify({
          event: 'reduce_failed',
          room: state.code,
          input: input.kind === 'msg' ? input.msg.t : input.kind,
          error: error instanceof Error ? error.name : 'unknown',
        }),
      );
      if (from !== undefined) reply(from, 'illegal');
      return;
    }
    if (result.state !== state) this.save(result.state);
    if (result.bind !== undefined) {
      const { conn, seatId } = result.bind;
      for (const ws of this.ctx.getWebSockets(conn)) {
        ws.serializeAttachment({ conn, seatId } satisfies Attachment);
      }
    }
    for (const conn of result.drop ?? []) {
      for (const ws of this.ctx.getWebSockets(conn)) {
        ws.close(REPLACED, 'Opened somewhere else.');
      }
    }
    this.deliver(result.state, result.out);
    const refused = result.out.some(
      (o) => typeof o.to === 'object' && 'conn' in o.to && o.msg.t === 'error',
    );
    if (from !== undefined && msg?.t === 'leave' && !refused) from.close(1000, 'Left.');
  }

  private deliver(state: RoomState, out: readonly Outgoing[]): void {
    const connOf = (seatId: string) => state.seats.find((s) => s.id === seatId)?.conn;
    for (const { to, msg } of out) {
      const conns =
        to === 'all'
          ? state.seats.map((s) => s.conn)
          : 'conn' in to
            ? [to.conn]
            : [connOf(to.seatId)];
      for (const conn of conns) {
        if (conn == null) continue;
        for (const ws of this.ctx.getWebSockets(conn)) send(ws, msg);
      }
    }
  }

  private load(): RoomState | undefined {
    return this.ctx.storage.kv.get<RoomState>(ROOM_KEY);
  }

  private save(state: RoomState): void {
    this.ctx.storage.kv.put(ROOM_KEY, state);
  }
}

function attachment(ws: WebSocket): Attachment {
  return ws.deserializeAttachment() as Attachment;
}

/** Sends one message; a socket that is already closing simply misses it. */
function send(ws: WebSocket, msg: ServerMessage): void {
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // The close event that follows takes care of the seat.
  }
}

function reply(ws: WebSocket, code: ErrorCode): void {
  send(ws, { t: 'error', code, message: errorMessage(code) });
}
