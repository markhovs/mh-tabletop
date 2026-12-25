import { DurableObject } from 'cloudflare:workers';
import {
  type ChatLine,
  type ClientMessage,
  createRoom,
  desertedFor,
  type ErrorCode,
  errorMessage,
  MAX_WATCHERS,
  nextDeadline,
  type Outgoing,
  type Owl,
  parseClientMessage,
  playerRange,
  type RoomInput,
  type RoomSettings,
  type RoomState,
  reduceRoom,
  restoreRoom,
  type SavedRoom,
  type ServerMessage,
  underTheseRules,
  zPassword,
} from '@mh-tabletop/platform';

import { gameById } from './games';
import { hashPassword, passwordMatches } from './password';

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
/** The latest talk, apart from the room, so that talking never rewrites a game. */
const CHAT_KEY = 'chat';
const CHAT_KEPT = 100;
/** Wrong passwords lately, kept so that a room's sleep doesn't forget them. */
const GUESSES_KEY = 'guesses';

const PING = 'ping';
const PONG = 'pong';

/** A room nobody has touched for this long is deleted. */
export const ROOM_TTL_MS = 14 * 86_400_000;

/** Wrong passwords a table takes, from everyone together, before it stops listening for a while. */
const GUESSES = { tries: 10, windowMs: 10 * 60_000 };

/** What newcomers come in with, which may need the table's password. */
type Entry = Extract<ClientMessage, { t: 'join' | 'watch' | 'claim' }>;

/** Each connection may send this many messages per window; the rest are dropped. */
const RATE = { messages: 20, windowMs: 10_000 };

/** How long after a player's signal the next one is passed on. */
const SIGNAL_GAP_MS = 2_000;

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

  /** When each seat last signalled something, in memory for the same reason. */
  private readonly signalled = new Map<string, number>();

  /** The end of the line of work that waits for passwords. */
  private turns: Promise<void> = Promise.resolve();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Keepalive pings are answered by the runtime, without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    this.missTheLost();
  }

  /** Creates the room, unless this code is already taken. */
  async create({
    password,
    ...p
  }: {
    code: string;
    gameId: string;
    hostName: string;
    hostOwl?: Owl | undefined;
    settings: RoomSettings;
    password?: string | undefined;
  }): Promise<{ seatId: string; seatSecret: string } | null> {
    const hash = password === undefined ? null : await hashPassword(password);
    if (this.load() !== undefined) return null;
    const { state, hostSeat } = createRoom({ ...p, password: hash, now: Date.now() });
    this.save(state);
    this.arm(state);
    return { seatId: hostSeat.id, seatSecret: hostSeat.secret };
  }

  /**
   * What anyone with the code may know: the game, the phase, how full the
   * table is, and which seats can be asked for: those whose player is away, and
   * in a running game those nobody sits in any more. `watching` says whether there
   * is a place to watch from, and `deserted` for how long nobody has been at a
   * table whose game can be ended for that, in ms.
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
        away: Array<{ id: string; name: string; owl: Owl; open: boolean }>;
        watching: boolean;
        password: boolean;
        deserted: number | null;
      }
    | null {
    const saved = this.load();
    if (saved === undefined) return null;
    const game = gameById(saved.gameId);
    if (game === undefined) return 'unavailable';
    const state = underTheseRules(saved, game);
    return {
      gameId: state.gameId,
      phase: state.phase,
      seats: state.seats.filter((seat) => !seat.open).length,
      maxPlayers: playerRange(game, state.settings.options).max,
      away: state.seats
        .filter((seat) => !seat.connected && (!seat.open || state.phase === 'playing'))
        .map(({ id, name, owl, open }) => ({ id, name, owl, open })),
      watching: state.settings.watching && state.watchers.length < MAX_WATCHERS,
      password: state.password !== null,
      deserted: desertedFor(state, Date.now()),
    };
  }

  /**
   * Ends the game of a table everyone has left, for someone who knows its
   * password if it has one. Says why not, or `null` once no game runs there.
   */
  async end(
    password: string | undefined,
  ): Promise<ErrorCode | 'gone' | 'unavailable' | null> {
    let answer: ErrorCode | 'gone' | 'unavailable' | null = 'unavailable';
    await this.inTurn(async () => {
      const wrong = await this.passwordProblem(password);
      if (wrong === null) this.step({ kind: 'abandon' });
      const state = this.load();
      if (state === undefined) answer = 'gone';
      else if (gameById(state.gameId) === undefined) answer = 'unavailable';
      else answer = wrong ?? (state.phase === 'playing' ? 'not_away' : null);
    });
    return answer;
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
    send(server, { t: 'hello', version: this.env.VERSION.id });
    return new Response(null, { status: 101, webSocket: client });
  }

  override webSocketMessage(
    ws: WebSocket,
    message: string | ArrayBuffer,
  ): void | Promise<void> {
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
    const { msg } = parsed;
    if (msg.t === 'password') {
      return this.inTurn(async () => {
        const before = this.load();
        // Only the host's is worth the work; the room turns anyone else's down.
        const password =
          msg.password !== null && seatId !== null && seatId === before?.hostSeatId
            ? await hashPassword(msg.password)
            : null;
        this.step({ kind: 'password', conn, seatId, password }, ws, msg);
        // Guesses at the old password say nothing about the new one.
        if (this.load()?.password?.hash !== before?.password?.hash) {
          this.ctx.storage.kv.delete(GUESSES_KEY);
        }
      });
    }
    if (this.guarded(msg)) {
      return this.inTurn(async () => {
        if (!(await this.knowsPassword(ws, msg))) return;
        // Nobody to seat if they went away meanwhile.
        if (this.ctx.getWebSockets(conn).length === 0) return;
        this.step({ kind: 'msg', conn, seatId: attachment(ws).seatId, msg }, ws, msg);
      });
    }
    if (msg.t === 'signal' && this.tooSoon(seatId)) return;
    if (msg.t === 'admit') this.checkAsker(msg.claim);
    this.step({ kind: 'msg', conn, seatId, msg }, ws, msg);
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

  /**
   * Runs what has to wait for a password to be hashed, one after the other, so
   * a later word is never overtaken by an earlier one.
   */
  private inTurn(task: () => Promise<void>): Promise<void> {
    this.turns = this.turns.then(task).catch((error) => {
      console.error(
        JSON.stringify({
          event: 'password_failed',
          error: error instanceof Error ? error.name : 'unknown',
        }),
      );
    });
    return this.turns;
  }

  /** True for a newcomer's message at a table with a password. */
  private guarded(msg: ClientMessage): msg is Entry {
    if (msg.t !== 'join' && msg.t !== 'watch' && msg.t !== 'claim') return false;
    const state = this.load();
    if (state === undefined || state.password === null) return false;
    // A page that was let in already, and only missed the answer.
    return !state.seats.some(
      (s) =>
        s.holder === msg.page &&
        (msg.t === 'join' || (msg.t === 'claim' && s.id === msg.seatId)),
    );
  }

  /** Checks a newcomer's password, and tells them when it isn't right. */
  private async knowsPassword(ws: WebSocket, msg: Entry): Promise<boolean> {
    const problem = await this.passwordProblem(msg.password);
    if (problem !== null) reply(ws, problem, msg.t);
    return problem === null;
  }

  /** What is wrong with `password` for this table, if anything. Wrong ones are counted. */
  private async passwordProblem(password: string | undefined): Promise<ErrorCode | null> {
    const stored = this.load()?.password ?? null;
    if (stored === null) return null;
    if (password === undefined) return 'needs_password';
    const now = Date.now();
    const saved = this.ctx.storage.kv.get<{ since: number; count: number }>(GUESSES_KEY);
    const wrong =
      saved !== undefined && now - saved.since < GUESSES.windowMs
        ? saved
        : { since: now, count: 0 };
    if (wrong.count >= GUESSES.tries) return 'too_many_guesses';
    const given = zPassword.safeParse(password);
    if (given.success && (await passwordMatches(given.data, stored))) return null;
    this.ctx.storage.kv.put(GUESSES_KEY, { ...wrong, count: wrong.count + 1 });
    return 'wrong_password';
  }

  /**
   * A restart, such as for an update, ends every connection without a word.
   * So on waking, whoever is said to be here but has no connection is away.
   */
  private missTheLost(): void {
    const state = this.load();
    if (state === undefined) return;
    const live = new Set(this.ctx.getWebSockets().map((ws) => attachment(ws).conn));
    const present = [
      ...state.seats.map(({ id, conn }) => ({ seatId: id, conn })),
      ...[...state.watchers, ...state.claims].map(({ conn }) => ({ seatId: null, conn })),
    ];
    for (const { seatId, conn } of present) {
      if (conn !== null && !live.has(conn)) {
        this.step({ kind: 'disconnect', seatId, conn });
      }
    }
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

  /**
   * Counts a message against its connection. Over the limit it tells the sender
   * once, and for every line of chat, so that the page can give the words back.
   */
  private limited(ws: WebSocket, conn: string, message: string | ArrayBuffer): boolean {
    const now = Date.now();
    const rate = this.rates.get(conn);
    if (rate === undefined || now - rate.start >= RATE.windowMs) {
      this.rates.set(conn, { start: now, count: 1 });
      return false;
    }
    rate.count++;
    if (rate.count <= RATE.messages) return false;
    const parsed = typeof message === 'string' ? parseClientMessage(message) : null;
    const of = parsed === null ? null : parsed.ok ? parsed.msg.t : parsed.of;
    if (rate.count === RATE.messages + 1 || of === 'chat') reply(ws, 'rate_limited', of);
    return true;
  }

  /** Whether a seat has only just signalled something, on whichever connection. */
  private tooSoon(seatId: string | null): boolean {
    if (seatId === null) return false;
    const now = Date.now();
    if (now - (this.signalled.get(seatId) ?? 0) < SIGNAL_GAP_MS) return true;
    this.signalled.set(seatId, now);
    return false;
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
    const binds = [
      ...(result.bind === undefined ? [] : [result.bind]),
      ...(result.seated ?? []),
    ];
    for (const { conn, seatId } of binds) {
      for (const ws of this.ctx.getWebSockets(conn)) {
        ws.serializeAttachment({ ...attachment(ws), seatId } satisfies Attachment);
      }
    }
    // Deliver first: a refused page must read why before its socket closes.
    this.deliver(result.state, result.out);
    this.remember(result.out);
    const came =
      result.bind?.conn ??
      (msg?.t === 'watch' ? placeOf(result.state, input) : undefined);
    if (came !== undefined) this.recall(came);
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

  /** Keeps what was said, for those who come later or come back. */
  private remember(out: readonly Outgoing[]): void {
    const said = out.flatMap(({ msg }) => {
      if (msg.t !== 'chat') return [];
      const { t: _, ...line } = msg;
      return [line];
    });
    if (said.length === 0) return;
    const lines = [...this.talk(), ...said].slice(-CHAT_KEPT);
    this.ctx.storage.kv.put(CHAT_KEY, lines);
  }

  /** Tells a connection that just got its place what was said before. */
  private recall(conn: string): void {
    const lines = this.talk();
    if (lines.length === 0) return;
    for (const ws of this.ctx.getWebSockets(conn)) send(ws, { t: 'chat_log', lines });
  }

  private talk(): ChatLine[] {
    return this.ctx.storage.kv.get<ChatLine[]>(CHAT_KEY) ?? [];
  }

  private load(): RoomState | undefined {
    const saved = this.ctx.storage.kv.get<SavedRoom>(ROOM_KEY);
    return saved === undefined ? undefined : restoreRoom(saved);
  }

  private save(state: RoomState): void {
    this.ctx.storage.kv.put(ROOM_KEY, state);
  }
}

/** The input's connection, if it has a place now: among the watchers, or a seat it waited for. */
const placeOf = ({ watchers, seats }: RoomState, input: RoomInput) =>
  [...watchers, ...seats].find((p) => 'conn' in input && p.conn === input.conn)?.conn ??
  undefined;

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
