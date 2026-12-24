import { useEffect, useState, useSyncExternalStore } from 'react';
import { browserReloader, reloadForUpdate } from '../stale-build';
import { endGame, roomInfo, socketUrl } from './api';
import { chatSeen } from './chat-seen';
import { RoomClient, type RoomClientDeps, type RoomSnapshot } from './client';
import { deployWatch } from './deploys';
import { type PageStore, pageStore } from './page';
import { localSeatStore } from './seats';

/** The deploy this page was made for, the same for every table it opens. */
const deploys = deployWatch();

/** One page store for the life of the page; made on first use. */
let store: PageStore | undefined;
function pages(): PageStore {
  if (store !== undefined) return store;
  const made = pageStore(sessionStorage);
  const follow = () =>
    document.visibilityState === 'visible' ? made.use() : made.rest();
  follow();
  document.addEventListener('visibilitychange', follow);
  window.addEventListener('pageshow', follow);
  window.addEventListener('pagehide', made.rest);
  store = made;
  return made;
}

/** The real browser: this page's storage, sockets, clock, and wake-up events. */
export function browserDeps(code: string): RoomClientDeps {
  return {
    socketUrl: socketUrl(code),
    seats: localSeatStore(localStorage),
    page: pages().pageFor(code),
    chatSeen: chatSeen(sessionStorage, code),
    info: roomInfo,
    end: endGame,
    WebSocket,
    now: () => Date.now(),
    steady: () => performance.now(),
    random: () => Math.random(),
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
    online: () => navigator.onLine,
    onOffline(listener) {
      window.addEventListener('offline', listener);
      return () => window.removeEventListener('offline', listener);
    },
    deploys,
    updated: () => {
      reloadForUpdate(browserReloader);
    },
    onWake(listener) {
      const onVisible = () => {
        if (document.visibilityState === 'visible') listener();
      };
      window.addEventListener('online', listener);
      window.addEventListener('pageshow', listener);
      document.addEventListener('visibilitychange', onVisible);
      return () => {
        window.removeEventListener('online', listener);
        window.removeEventListener('pageshow', listener);
        document.removeEventListener('visibilitychange', onVisible);
      };
    },
  };
}

const IDLE: RoomSnapshot = {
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
const idle = () => IDLE;
const nothing = () => () => {};

/**
 * The connection to one table. A browser that already holds a seat connects
 * at once; otherwise the client waits for `client.connect({ name })`.
 */
export function useRoom(
  code: string,
  makeDeps: (code: string) => RoomClientDeps = browserDeps,
): { client: RoomClient | null; snapshot: RoomSnapshot } {
  const [client, setClient] = useState<RoomClient | null>(null);
  useEffect(() => {
    const deps = makeDeps(code);
    const next = new RoomClient(code, deps);
    setClient(next);
    if (deps.seats.get(code) !== null) next.connect();
    return () => next.dispose();
  }, [code, makeDeps]);
  const snapshot = useSyncExternalStore(
    client?.subscribe ?? nothing,
    client?.getSnapshot ?? idle,
    idle,
  );
  return { client, snapshot };
}
