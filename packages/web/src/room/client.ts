import {
  type ChatLine,
  type ClientMessage,
  type Owl,
  PROTOCOL_VERSION,
  type RoomView,
  type ServerMessage,
} from '@mh-tabletop/platform';
import type { Refusal, TableSignals } from '@mh-tabletop/ui';

import type { AwaySeat, EndRefusal, RoomInfo } from './api';
import type { ChatSeen } from './chat-seen';
import type { DeployWatch } from './deploys';
import type { Page } from './page';
import { parseServerMessage } from './schemas';
import type { SeatStore } from './seats';

export type Status =
  | { kind: 'idle' }
  | { kind: 'connecting' }
  | { kind: 'open' }
  | { kind: 'reconnecting'; attempt: number }
  | { kind: 'closed'; reason: 'left' | 'elsewhere' | 'gone' | 'no_seat' | 'removed' };

export interface RoomSnapshot {
  status: Status;
  view: RoomView<unknown> | null;
  chat: readonly ChatLine[];
  /** Up to when the chat has been read here. */
  chatSeenAt: number;
  refusal: RoomRefusal | null;
  /** The intent waiting for the server's answer. */
  pending: unknown;
  /** Server clock minus this device's clock, in ms. */
  clockOffset: number;
  /** The server speaks a newer protocol, or said something this page can't read: it must reload. */
  outdated: boolean;
  /** When the connection was lost, or `null` while connected. */
  disconnectedSince: number | null;
  /** This socket has the room's current view, so moves and messages can be sent. */
  synced: boolean;
  /** A Start or Rematch waiting for the room's answer. */
  waiting: 'start' | 'rematch' | null;
  /** The seat this page asked for, until the table answers. */
  claiming: AwaySeat | null;
  /** This page watches, or is asking to, rather than playing. */
  watching: boolean;
}

/** What the server turned down, and which kind of message that was. */
export interface RoomRefusal extends Refusal {
  of?: Extract<ServerMessage, { t: 'error' }>['of'];
}

/** Who comes in, and the table's password if it has one. */
export interface Entrant {
  name: string;
  /** The owl they chose; a watcher's shows once they sit down. */
  owl?: Owl;
  password?: string;
}

export interface RoomClientDeps {
  socketUrl: string;
  seats: SeatStore;
  /** This tab, for this table. */
  page: Page;
  chatSeen: ChatSeen;
  /** The room's public description, `null` if it is gone; throws when the server can't be asked. */
  info(code: string): Promise<RoomInfo | null>;
  /** Ends the game of a table everyone has left, or says why it can't; throws when the server can't be asked. */
  end(code: string, key: { password?: string }): Promise<EndRefusal | null>;
  WebSocket: typeof WebSocket;
  now(): number;
  /** Milliseconds on a clock nobody can set, such as `performance.now()`. */
  steady(): number;
  random(): number;
  setTimeout(fn: () => void, ms: number): ReturnType<typeof setTimeout>;
  clearTimeout(id: ReturnType<typeof setTimeout>): void;
  /** Calls `listener` when the device comes back: online again, page shown or visible. */
  onWake(listener: () => void): () => void;
  /** False when the device knows it has no network. */
  online(): boolean;
  /** Calls `listener` when the device loses its network. */
  onOffline(listener: () => void): () => void;
  /** The deploy this page was made for. */
  deploys: DeployWatch;
  /** The page's code is older than the server's: reload to the new version, if that may help now. */
  updated(): void;
}

const CHAT_CAP = 100;
const PING_EVERY = 20_000;
const SILENT_AFTER = 45_000;
/** On waking, or after a long silence, an open socket must answer a ping within this long or be replaced. */
const WAKE_PROBE = 3_000;
const TICK = 5_000;
/** A socket still connecting after this long is given up on. */
const CONNECT_DEADLINE = 10_000;
/** The longest wait between attempts; also the pace while the device says it is offline. */
const RETRY_CAP = 15_000;
const CLOCK_SMOOTHING = 0.2;
/** The device's clock moved this much more or less than time did: someone set it. */
const CLOCK_STEP = 500;
/** A move, or a Start, without an answer after this long is given up on. */
const ANSWER_DEADLINE = 10_000;

const ELSEWHERE = 4000;
const TOO_SLOW = 4001;

/** True for a view of the table, readable or not. */
const isRoomMessage = (data: unknown) =>
  typeof data === 'object' && data !== null && 't' in data && data.t === 'room';

/** `min(15 s, 500 ms × 2^(attempt − 1)) × (0.8 + 0.4 × random)`. */
function backoff(attempt: number, random: number): number {
  return Math.min(RETRY_CAP, 500 * 2 ** (attempt - 1)) * (0.8 + 0.4 * random);
}

/**
 * One table's connection: joins or rejoins, keeps the seat, reconnects when
 * the network drops, keeps the socket alive, and tracks the server's clock.
 * Framework-free; React reads it through `useSyncExternalStore`.
 */
export class RoomClient {
  private snapshot: RoomSnapshot = {
    status: { kind: 'idle' },
    view: null,
    chat: [],
    chatSeenAt: 0,
    refusal: null,
    pending: null,
    clockOffset: 0,
    outdated: false,
    disconnectedSince: null,
    synced: false,
    waiting: null,
    claiming: null,
    watching: false,
  };
  private readonly listeners = new Set<() => void>();
  private readonly followers = new Set<Parameters<TableSignals['follow']>[0]>();

  /** What players point out to each other in passing: it is told, and kept nowhere. */
  readonly signals: TableSignals = {
    send: (signal) => this.snapshot.synced && this.transmit({ t: 'signal', signal }),
    follow: (what) => {
      this.followers.add(what);
      return () => this.followers.delete(what);
    },
  };
  private socket: WebSocket | null = null;
  private opened = false;
  private attempt = 0;
  /**
   * What to come in with, until there is a seat. Someone watching has none, so
   * it is kept for as long as they watch. Never stored: it may hold a password.
   */
  private entrant: Entrant | null = null;
  /** Someone watching wants a seat when the game ends; the room forgets it with the connection. */
  private next = false;
  /** The room has welcomed this client into its seat at least once. */
  private welcomed = false;
  /** Take the seat even from another connected page: "Use it here". */
  private takingOver = false;
  private leaving = false;
  /** Both clocks at the last clock sample. */
  private sampledAt: { now: number; steady: number } | null = null;
  private lastHeard = 0;
  private lastPing = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private probeTimer: ReturnType<typeof setTimeout> | null = null;
  private connectStartedAt = 0;
  private tickTimer: ReturnType<typeof setTimeout> | null = null;
  /** Counts what was asked of the server, so a deadline only ends its own request. */
  private asked = 0;
  private readonly stopWake: () => void;
  private readonly stopOffline: () => void;
  private disposed = false;
  /** A newer deploy answered: no table it sends is for this page's code. */
  private superseded = false;

  constructor(
    readonly code: string,
    private readonly deps: RoomClientDeps,
  ) {
    this.snapshot = { ...this.snapshot, chatSeenAt: deps.chatSeen.get() ?? 0 };
    this.stopWake = deps.onWake(() => this.wake());
    this.stopOffline = deps.onOffline(() => this.drop());
  }

  /** Starts the connection; pass a name to take a new seat when this browser has none. */
  connect(join?: Entrant): void {
    if (join !== undefined) {
      // Someone who watches already gave the password.
      this.entrant = { ...this.entrant, ...join };
      this.update({ refusal: null, watching: false });
    }
    this.openSocket();
  }

  /** Follows the table without a seat, and keeps doing so through lost connections. */
  watch(as: Entrant): void {
    this.entrant = as;
    this.next = false;
    this.update({ watching: true, claiming: null, refusal: null });
    this.openSocket();
  }

  /**
   * Asks the table for the seat of a player who is away: this player, on
   * another device. Or for one that nobody sits in any more, under a name of
   * one's own. Keeps asking through lost connections until it is answered.
   */
  claim(seat: AwaySeat, as: Partial<Entrant> = {}): void {
    this.entrant = { ...this.entrant, name: seat.name, ...as };
    this.update({ claiming: seat, watching: false, refusal: null });
    this.openSocket();
  }

  cancelClaim(): void {
    if (this.snapshot.claiming !== null) this.standDown(null);
  }

  /** Sends a game move. False if not connected or a move is already waiting. */
  act(intent: unknown): boolean {
    if (!this.snapshot.synced || this.snapshot.pending !== null) return false;
    if (!this.transmit({ t: 'intent', intent })) return false;
    this.update({ pending: intent, refusal: null });
    this.expectAnswer();
    return true;
  }

  /** Sends a room message such as ready, chat, start or leave. False if not connected. */
  send(
    msg: Exclude<
      ClientMessage,
      { t: 'join' | 'rejoin' | 'claim' | 'watch' | 'intent' | 'signal' }
    >,
  ): boolean {
    if (!this.snapshot.synced) return false;
    if (msg.t === 'start' || msg.t === 'rematch') {
      if (this.snapshot.waiting !== null || !this.transmit(msg)) return false;
      this.update({ waiting: msg.t });
      this.expectAnswer();
      return true;
    }
    if (msg.t === 'leave') this.leaving = true;
    if (msg.t === 'next') this.next = msg.join;
    return this.transmit(msg);
  }

  /**
   * Gives up on a move, or a Start, that the server never answers, such as one
   * dropped in a flood, so the table doesn't stay locked. It may still have
   * arrived, so the page connects again and sees the table as it is now before
   * anything can be sent twice.
   */
  private expectAnswer(): void {
    const asked = ++this.asked;
    this.deps.setTimeout(() => {
      const { pending, waiting } = this.snapshot;
      if (this.disposed || this.asked !== asked) return;
      if (pending === null && waiting === null) return;
      this.update({
        refusal: {
          code: 'no_answer',
          message: 'No answer from the table. Connecting again…',
        },
      });
      this.drop();
    }, ANSWER_DEADLINE);
  }

  /** The player has the chat in front of them, up to its last line. */
  readonly readChat = (): void => {
    const at = this.snapshot.chat.at(-1)?.at ?? 0;
    if (at <= this.snapshot.chatSeenAt) return;
    this.deps.chatSeen.set(at);
    this.update({ chatSeenAt: at });
  };

  /** After the seat was opened somewhere else: take it back here. */
  takeBack(): void {
    const { status } = this.snapshot;
    if (status.kind !== 'closed' || status.reason !== 'elsewhere') return;
    this.takingOver = true;
    this.openSocket();
  }

  /** The room's public description, or `null` if it is gone. */
  describe(): Promise<RoomInfo | null> {
    return this.deps.info(this.code);
  }

  /** Ends the game everyone has left. Resolves to why the table wouldn't, or `null` once it is over. */
  endGame(key: { password?: string }): Promise<EndRefusal | null> {
    return this.deps.end(this.code, key);
  }

  /** Milliseconds until `deadline` by the server's clock, never negative. */
  timeLeft(deadline: number): number {
    return Math.max(0, deadline - (this.deps.now() + this.snapshot.clockOffset));
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): RoomSnapshot => this.snapshot;

  dispose(): void {
    this.disposed = true;
    this.stopWake();
    this.stopOffline();
    this.clearTimers();
    this.detach()?.close(1000);
    this.listeners.clear();
    this.followers.clear();
  }

  // Connection.

  private openSocket(): void {
    if (this.disposed) return;
    this.clearTimers();
    this.detach()?.close(1000);
    this.opened = false;
    this.update({ status: { kind: 'connecting' }, synced: false, waiting: null });
    const socket = new this.deps.WebSocket(this.deps.socketUrl);
    this.socket = socket;
    this.connectStartedAt = this.deps.now();
    this.connectTimer = this.deps.setTimeout(() => {
      this.connectTimer = null;
      if (this.socket === socket && !this.opened) this.drop();
    }, CONNECT_DEADLINE);
    socket.addEventListener('open', this.onOpen);
    socket.addEventListener('message', this.onMessage);
    socket.addEventListener('close', this.onClose);
  }

  /** Stops listening to the current socket and hands it back for closing. */
  private detach(): WebSocket | null {
    const socket = this.socket;
    if (socket === null) return null;
    socket.removeEventListener('open', this.onOpen);
    socket.removeEventListener('message', this.onMessage);
    socket.removeEventListener('close', this.onClose);
    this.socket = null;
    return socket;
  }

  private readonly onOpen = (): void => {
    this.opened = true;
    this.clearConnectTimer();
    this.attempt = 0;
    this.lastHeard = this.deps.now();
    this.lastPing = this.lastHeard;
    this.update({ status: { kind: 'open' }, disconnectedSince: null });
    const { claiming, watching } = this.snapshot;
    // Another tab may have a seat here: watching in this one leaves it alone.
    const seat = watching ? null : this.deps.seats.get(this.code);
    const { entrant } = this;
    const password =
      entrant?.password === undefined ? {} : { password: entrant.password };
    if (seat !== null) {
      this.transmit({
        t: 'rejoin',
        v: PROTOCOL_VERSION,
        page: this.deps.page.id,
        seatSecret: seat.seatSecret,
        // A tab opened on the table takes the seat; one coming back by itself
        // (from the background, or after a reload) only reclaims its own.
        ...(this.takingOver || (this.deps.page.fresh && !this.welcomed)
          ? { takeover: true as const }
          : {}),
      });
    } else if (claiming !== null) {
      this.transmit({
        t: 'claim',
        v: PROTOCOL_VERSION,
        page: this.deps.page.id,
        seatId: claiming.id,
        ...(claiming.open && entrant !== null ? { name: entrant.name } : {}),
        ...(claiming.open && entrant?.owl !== undefined ? { owl: entrant.owl } : {}),
        ...password,
      });
    } else if (entrant !== null) {
      this.transmit({
        v: PROTOCOL_VERSION,
        page: this.deps.page.id,
        name: entrant.name,
        ...(entrant.owl === undefined ? {} : { owl: entrant.owl }),
        ...(watching
          ? { t: 'watch', ...(this.next ? { next: true as const } : {}) }
          : { t: 'join' }),
        ...password,
      });
    } else {
      // The seat was forgotten (in another tab, say) and there is no name to join with.
      this.finish('no_seat');
      return;
    }
    this.scheduleTick();
  };

  /**
   * This page's code is older than what the server sends: only a reload helps.
   * For good when a newer deploy answered; a table it couldn't read may yet be followed by one it can.
   */
  private outdated({ forGood = false } = {}): void {
    if (forGood) this.superseded = true;
    this.update({ outdated: true, pending: null });
    this.deps.updated();
  }

  private readonly onMessage = (event: MessageEvent): void => {
    this.lastHeard = this.deps.now();
    if (event.data === 'pong' || typeof event.data !== 'string') return;
    let data: unknown;
    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }
    const msg = parseServerMessage(data);
    if (msg === null) {
      // A newer server may say things this page can do without, but not show it
      // a table it can't read: then only a reload helps.
      if (isRoomMessage(data)) this.outdated();
      return;
    }
    switch (msg.t) {
      case 'hello':
        if (this.deps.deploys.isNew(msg.version)) this.outdated({ forGood: true });
        return;
      case 'welcome': {
        const known = this.deps.seats.get(this.code);
        const name = this.entrant?.name ?? null;
        this.deps.seats.put({
          code: this.code,
          gameId: this.snapshot.view?.gameId ?? known?.gameId ?? '',
          seatId: msg.seatId,
          seatSecret: msg.seatSecret,
          name: name ?? known?.name ?? '',
          savedAt: this.deps.now(),
        });
        if (name !== null) this.deps.seats.setLastName(name);
        if (this.entrant?.owl !== undefined) this.deps.seats.setLastOwl(this.entrant.owl);
        this.entrant = null;
        this.update({ claiming: null, watching: false });
        this.welcomed = true;
        this.takingOver = false;
        return;
      }
      case 'room': {
        if (this.superseded) return;
        const now = this.deps.now();
        const steady = this.deps.steady();
        const sample = msg.now - now;
        const last = this.sampledAt;
        this.sampledAt = { now, steady };
        // A message can only be late, never early, so a higher sample is a better
        // one. Lower ones are smoothed in, unless the device's own clock was set
        // since the last: then the old offset means nothing any more.
        const clockSet =
          last !== null && Math.abs(now - last.now - (steady - last.steady)) > CLOCK_STEP;
        const clockOffset =
          last === null || clockSet || sample > this.snapshot.clockOffset
            ? sample
            : this.snapshot.clockOffset +
              CLOCK_SMOOTHING * (sample - this.snapshot.clockOffset);
        if (this.snapshot.watching && !this.snapshot.synced && this.entrant !== null) {
          this.deps.seats.setLastName(this.entrant.name);
        }
        const seat = this.deps.seats.get(this.code);
        if (seat !== null && seat.gameId !== msg.view.gameId) {
          this.deps.seats.put({ ...seat, gameId: msg.view.gameId });
        }
        this.update({
          view: msg.view,
          clockOffset,
          pending: null,
          refusal: null,
          synced: true,
          waiting: null,
          outdated: false,
        });
        return;
      }
      case 'chat': {
        const { t: _, ...line } = msg;
        // Remembered as unread, so that a reload doesn't take it for old talk.
        if (this.deps.chatSeen.get() === null) this.deps.chatSeen.set(0);
        this.update({ chat: [...this.snapshot.chat, line].slice(-CHAT_CAP) });
        return;
      }
      case 'chat_log':
        this.update({ chat: msg.lines });
        // New here: what was said before isn't news.
        if (this.deps.chatSeen.get() === null) this.readChat();
        return;
      case 'signal':
        for (const follower of this.followers) follower(msg.from, msg.signal);
        return;
      case 'error':
        if (msg.code === 'bad_secret') {
          this.forgetSeat();
          this.finish('no_seat');
          this.update({ refusal: { code: msg.code, message: msg.message } });
        } else if (msg.code === 'removed') {
          this.forgetSeat();
          this.finish('removed');
        } else if (msg.code === 'replaced') {
          this.finish('elsewhere');
        } else if (msg.code === 'version') {
          this.outdated({ forGood: true });
        } else if (
          msg.of === 'join' ||
          msg.of === 'claim' ||
          msg.of === 'watch' ||
          msg.code === 'no_watching'
        ) {
          // The room didn't let this page in (full, already playing, the wrong
          // password), the table didn't, or the host ended the watching: stop
          // here, or the page would ask again by itself.
          this.standDown({ code: msg.code, message: msg.message });
        } else {
          // Show every refusal, but release only what this one answers: a
          // refused chat says nothing about the move still on its way.
          if (msg.of === 'leave') this.leaving = false;
          const { pending, waiting } = this.snapshot;
          this.update({
            refusal: { code: msg.code, message: msg.message, of: msg.of },
            pending: msg.of === 'intent' ? null : pending,
            waiting: msg.of === waiting ? null : waiting,
          });
        }
        return;
    }
  };

  private readonly onClose = (event: CloseEvent): void => {
    const wasOpen = this.opened;
    this.detach();
    this.clearTimers();
    if (this.disposed) return;
    if (this.leaving) {
      this.leaving = false;
      if (this.snapshot.view?.phase !== 'playing') this.forgetSeat();
      this.finish('left');
      return;
    }
    if (event.code === ELSEWHERE) {
      this.finish('elsewhere');
      return;
    }
    this.update({
      disconnectedSince: this.snapshot.disconnectedSince ?? this.deps.now(),
      pending: null,
      synced: false,
      waiting: null,
    });
    if (event.code === TOO_SLOW) {
      this.openSocket();
      return;
    }
    this.attempt++;
    this.update({ status: { kind: 'reconnecting', attempt: this.attempt } });
    // The device says it is offline: coming back online wakes us, but the
    // browser can be wrong, so keep one slow attempt going meanwhile.
    if (!this.deps.online()) {
      this.scheduleReconnect(RETRY_CAP);
      return;
    }
    if (wasOpen) {
      this.scheduleReconnect();
      return;
    }
    // It never opened: find out whether the room is still there before trying again.
    this.deps.info(this.code).then(
      (info) => {
        if (this.disposed || this.snapshot.status.kind !== 'reconnecting') return;
        if (info === null) {
          this.deps.seats.forget(this.code);
          this.finish('gone');
        } else {
          this.scheduleReconnect();
        }
      },
      () => {
        if (!this.disposed && this.snapshot.status.kind === 'reconnecting') {
          this.scheduleReconnect();
        }
      },
    );
  };

  private scheduleReconnect(delay = backoff(this.attempt, this.deps.random())): void {
    // Two overlapping room checks may both get here: keep only the newest timer.
    if (this.reconnectTimer !== null) this.deps.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = this.deps.setTimeout(() => this.openSocket(), delay);
  }

  /** The device is back: reconnect now, or replace a socket that went quiet or never opened. */
  private wake(): void {
    const { status } = this.snapshot;
    if (status.kind === 'reconnecting') {
      this.openSocket();
    } else if (
      status.kind === 'connecting' &&
      this.deps.now() - this.connectStartedAt > CONNECT_DEADLINE
    ) {
      // Its deadline could not ring while the device slept.
      this.openSocket();
    } else if (status.kind === 'open') {
      this.probe();
    }
  }

  /** Asks an open socket for a sign of life; one that stays silent is replaced. */
  private probe(): void {
    const socket = this.socket;
    if (socket === null || this.probeTimer !== null) return;
    const sentAt = this.deps.now();
    this.lastPing = sentAt;
    socket.send('ping');
    this.probeTimer = this.deps.setTimeout(() => {
      this.probeTimer = null;
      if (this.socket === socket && this.lastHeard < sentAt) this.drop();
    }, WAKE_PROBE);
  }

  /**
   * Gives up on the current socket as if the network had closed it: a silent
   * socket, or a device that went offline, is not worth waiting for.
   */
  private drop(): void {
    const socket = this.socket;
    if (socket === null) return;
    this.onClose(new CloseEvent('close', { code: 1006 }));
    socket.close();
  }

  /** Every few seconds while open: ping on schedule, and test a socket gone quiet. */
  private scheduleTick(): void {
    this.tickTimer = this.deps.setTimeout(() => {
      const socket = this.socket;
      if (socket === null || this.snapshot.status.kind !== 'open') return;
      const now = this.deps.now();
      if (now - this.lastHeard >= SILENT_AFTER) {
        // Browsers ring a hidden page's timers once a minute, so the silence may
        // only mean that nothing was asked.
        this.probe();
      } else if (now - this.lastPing >= PING_EVERY) {
        this.lastPing = now;
        socket.send('ping');
      }
      this.scheduleTick();
    }, TICK);
  }

  private transmit(msg: ClientMessage): boolean {
    const socket = this.socket;
    if (socket === null || this.snapshot.status.kind !== 'open') return false;
    socket.send(JSON.stringify(msg));
    return true;
  }

  /** Drops the seat this page held. While it watches, a seat here is another tab's. */
  private forgetSeat(): void {
    if (!this.snapshot.watching) this.deps.seats.forget(this.code);
  }

  /** Back to a page without a seat, which may ask for one. */
  private standDown(refusal: Refusal | null): void {
    this.entrant = null;
    this.clearTimers();
    this.detach()?.close(1000);
    this.update({
      status: { kind: 'idle' },
      view: null,
      claiming: null,
      watching: false,
      synced: false,
      disconnectedSince: null,
      refusal,
    });
  }

  private finish(reason: Extract<Status, { kind: 'closed' }>['reason']): void {
    this.clearTimers();
    this.detach()?.close(1000);
    this.update({
      status: { kind: 'closed', reason },
      // Without a seat the join card comes next, not the table from before.
      ...(reason === 'no_seat' ? { view: null } : {}),
      claiming: null,
      watching: false,
      pending: null,
      synced: false,
      waiting: null,
    });
  }

  private clearTimers(): void {
    if (this.reconnectTimer !== null) this.deps.clearTimeout(this.reconnectTimer);
    if (this.tickTimer !== null) this.deps.clearTimeout(this.tickTimer);
    this.reconnectTimer = null;
    this.tickTimer = null;
    if (this.probeTimer !== null) this.deps.clearTimeout(this.probeTimer);
    this.probeTimer = null;
    this.clearConnectTimer();
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) this.deps.clearTimeout(this.connectTimer);
    this.connectTimer = null;
  }

  private update(patch: Partial<RoomSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) listener();
  }
}
