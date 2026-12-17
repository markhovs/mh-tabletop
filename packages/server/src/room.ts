import { DurableObject } from 'cloudflare:workers';
import {
  type ClientMessage,
  createRoom,
  type ErrorCode,
  errorMessage,
  MAX_WATCHERS,
  nextDeadline,
  type Outgoing,
  parseClientMessage,
  type RoomInput,
  type RoomSettings,
  type RoomState,
  reduceRoom,
  restoreRoom,
  type SavedRoom,
  type ServerMessage,
} from '@mh-tabletop/platform';

import { gameById } from './games';

/** What a socket remembers about itself across hibernation. */
interface Attachment {
  conn: string;
  seatId: string | null;
  openedAt: number;
}

/** Sockets a room accepts beyond everyone who may play or watch, for retries. */
const SOCKET_SLACK = 8;

/** Closes a socket whose place moved to a newer connection, or was taken away. */
const REPLACED = 4000;

/** Closes a socket that took a place in a full room without joining. */
const TOO_SLOW = 4001;

/** How long a new socket may take to join or rejoin before a newcomer can take its place. */
const JOIN_WINDOW_MS = 10_000;

const ROOM_KEY = 'room';

const PING = 'ping';
const PONG = 'pong';

/** A room nobody has touched for this long is deleted. */
export const ROOM_TTL_MS = 14 * 86_400_000;

/** Each connection may send this many messages per window; the rest are dropped. */
const RATE = { messages: 20, windowMs: 10_000 };

/**
 * One game room. It keeps the room's state in storage and runs every input
 * through `reduceRoom`; it only binds sockets to seats and delivers what the
 * reducer says to send. No game rules live here.
 */
export class Room extends DurableObject<Env> {
  /**
   * Message counts per connection. Kept in memory: the object only hibernates
   * after a quiet spell longer than the window, so nothing is lost with it.
   */
  private readonly rates = new Map<string, { start: number; count: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Keepalive pings are answered by the runtime, without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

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
    this.arm(state);
    return { seatId: hostSeat.id, seatSecret: hostSeat.secret };
  }

  /**
   * What anyone with the code may know: the game, the phase, how full the
   * table is, and which seats can be asked for: those whose player is away, and
   * in a running game those nobody sits in any more. `watching` says whether there
   * is a place to watch from.
   * `'unavailable'` is a room whose game this server doesn't have, such as
   * after a rollback: it still exists, and its seats are still held.
   */
  info():
    | 'unavailable'
    | {
        gameId: string;
        phase: RoomState['phase'];
        seats: number;
        maxPlayers: number;
        away: Array<{ id: string; name: string; open: boolean }>;
        watching: boolean;
      }
    | null {
    const state = this.load();
    if (state === undefined) return null;
    const game = gameById(state.gameId);
    if (game === undefined) return 'unavailable';
    return {
      gameId: state.gameId,
      phase: state.phase,
      seats: state.seats.filter((seat) => !seat.open).length,
      maxPlayers: game.maxPlayers,
      away: state.seats
        .filter((seat) => !seat.connected && (!seat.open || state.phase === 'playing'))
        .map(({ id, name, open }) => ({ id, name, open })),
      watching: state.settings.watching && state.watchers.length < MAX_WATCHERS,
    };
  }

  override fetch(_request: Request): Response {
    const state = this.load();
    if (state === undefined) return new Response('Not found', { status: 404 });
    const game = gameById(state.gameId);
    if (game === undefined) return new Response('Unavailable', { status: 503 });
    if (!this.makeRoom(game.maxPlayers + MAX_WATCHERS + SOCKET_SLACK, state)) {
      return new Response('Room is busy', { status: 429 });
    }
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    const conn = crypto.randomUUID();
    this.ctx.acceptWebSocket(server, [conn]);
    server.serializeAttachment({
      conn,
      seatId: null,
      openedAt: Date.now(),
    } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    // Pings normally never get here; one that does is still not a message.
    if (message === PING) return;
    const { conn, seatId } = attachment(ws);
    if (this.limited(ws, conn, message)) return;
    const parsed =
      typeof message === 'string'
        ? parseClientMessage(message)
        : ({ ok: false, code: 'bad_message', of: null } as const);
    if (!parsed.ok) {
      reply(ws, parsed.code, parsed.of);
      return;
    }
    if (parsed.msg.t === 'admit') this.checkAsker(parsed.msg.claim);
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

  /** Lets the room act on what fell due, or deletes it once it has sat idle too long. */
  override async alarm(): Promise<void> {
    const state = this.load();
    if (state === undefined) return;
    if (Date.now() >= state.updatedAt + ROOM_TTL_MS) {
      for (const ws of this.ctx.getWebSockets()) ws.close(1000, 'This room has closed.');
      await this.ctx.storage.deleteAll();
      return;
    }
    this.step({ kind: 'timer', turnKey: state.turn?.key ?? null });
  }

  private gone(ws: WebSocket): void {
    const { conn, seatId } = attachment(ws);
    this.rates.delete(conn);
    this.step({ kind: 'disconnect', seatId, conn });
  }

  /** A seat must not move to a device that vanished while the table was deciding. */
  private checkAsker(id: string): void {
    const conn = this.load()?.claims.find((c) => c.id === id)?.conn;
    if (conn !== undefined && this.ctx.getWebSockets(conn).length === 0) {
      this.step({ kind: 'disconnect', seatId: null, conn });
    }
  }

  /** Counts a message against its connection; tells the sender once when it is over. */
  private limited(ws: WebSocket, conn: string, message: string | ArrayBuffer): boolean {
    const now = Date.now();
    const rate = this.rates.get(conn);
    if (rate === undefined || now - rate.start >= RATE.windowMs) {
      this.rates.set(conn, { start: now, count: 1 });
      return false;
    }
    rate.count++;
    if (rate.count === RATE.messages + 1) {
      // Read only the one message answered, so the page knows what was turned down.
      const parsed = typeof message === 'string' ? parseClientMessage(message) : null;
      const of = parsed === null ? null : parsed.ok ? parsed.msg.t : parsed.of;
      reply(ws, 'rate_limited', of);
    }
    return rate.count > RATE.messages;
  }

  /**
   * True when a new socket fits under `cap`. A full room first closes sockets
   * that never joined within the join window, oldest first, so idle sockets
   * cannot keep players out. Watchers have no seat either, but are here.
   */
  private makeRoom(cap: number, state: RoomState): boolean {
    const sockets = this.ctx.getWebSockets();
    let open = sockets.length;
    if (open < cap) return true;
    const cutoff = Date.now() - JOIN_WINDOW_MS;
    const watching = new Set(state.watchers.map((w) => w.conn));
    const stale = sockets
      .map((ws) => ({ ws, at: attachment(ws) }))
      .filter(
        ({ at }) => at.seatId === null && !watching.has(at.conn) && at.openedAt <= cutoff,
      )
      .sort((a, b) => a.at.openedAt - b.at.openedAt);
    for (const { ws } of stale) {
      if (open < cap) break;
      ws.close(TOO_SLOW, 'Join the room to stay connected.');
      open--;
    }
    return open < cap;
  }

  /** One alarm serves everything that falls due, and the room's expiry. */
  private arm(state: RoomState): void {
    const deadline = nextDeadline(state);
    const expiry = state.updatedAt + ROOM_TTL_MS;
    void this.ctx.storage.setAlarm(
      deadline === null ? expiry : Math.min(deadline, expiry),
    );
  }

  private armExpiry(state: RoomState): void {
    void this.ctx.storage.setAlarm(state.updatedAt + ROOM_TTL_MS);
  }

  /** Runs one input through the reducer, then saves, binds, drops, and delivers. */
  private step(input: RoomInput, from?: WebSocket, msg?: ClientMessage): void {
    const state = this.load();
    if (state === undefined) {
      from?.close(1000, 'This room has closed.');
      return;
    }
    const game = gameById(state.gameId);
    if (game === undefined) {
      // A game no longer offered: keep only the expiry so the room still goes away.
      from?.close(1000, 'This game is no longer available.');
      this.armExpiry(state);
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
      if (from !== undefined) reply(from, 'illegal', msg?.t ?? null);
      // The alarm that brought a timer here is spent; re-arming its passed
      // deadline would ring forever, so keep only the expiry.
      if (input.kind === 'timer') this.armExpiry(state);
      return;
    }
    if (result.state !== state) this.save(result.state);
    // Each alarm write is billed; set it only when its time may have moved,
    // or to replace the alarm a timer just spent.
    if (result.state !== state || input.kind === 'timer') this.arm(result.state);
    if (result.bind !== undefined) {
      const { conn, seatId } = result.bind;
      for (const ws of this.ctx.getWebSockets(conn)) {
        ws.serializeAttachment({ ...attachment(ws), seatId } satisfies Attachment);
      }
    }
    // Deliver first: a refused page must read why before its socket closes.
    this.deliver(result.state, result.out);
    for (const conn of result.drop ?? []) {
      for (const ws of this.ctx.getWebSockets(conn)) {
        ws.close(REPLACED, 'This page no longer has its place.');
      }
    }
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
          ? [...state.seats, ...state.watchers].map((p) => p.conn)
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
    const saved = this.ctx.storage.kv.get<SavedRoom>(ROOM_KEY);
    return saved === undefined ? undefined : restoreRoom(saved);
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

function reply(ws: WebSocket, code: ErrorCode, of: ClientMessage['t'] | null): void {
  send(ws, { t: 'error', code, message: errorMessage(code), of });
}
