import { useEffect, useState, useSyncExternalStore } from 'react';

import { roomsUrl } from '../config';
import { roomInfo, socketUrl } from './api';
import { RoomClient, type RoomClientDeps, type RoomSnapshot } from './client';
import { pageStore } from './page';
import { localSeatStore } from './seats';

/** The real browser: this page's storage, sockets, clock, and wake-up events. */
/** One page store for the life of the page; made on first use. */
let store: ReturnType<typeof pageStore> | undefined;
const pages = () => {
  store ??= pageStore(sessionStorage);
  return store;
};

export function browserDeps(code: string): RoomClientDeps {
  const base = roomsUrl();
  return {
    socketUrl: socketUrl(base, code),
    seats: localSeatStore(localStorage),
    page: pages().pageFor(code),
    info: (c) => roomInfo(base, c),
    WebSocket,
    now: () => Date.now(),
    random: () => Math.random(),
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
    online: () => navigator.onLine,
    onOffline(listener) {
      window.addEventListener('offline', listener);
      return () => window.removeEventListener('offline', listener);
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
  refusal: null,
  pending: null,
  clockOffset: 0,
  outdated: false,
  disconnectedSince: null,
  synced: false,
  waiting: null,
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
