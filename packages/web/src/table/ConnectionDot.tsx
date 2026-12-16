import { useSyncExternalStore } from 'react';

import type { Status } from '../room/client';

const subscribe = (onChange: () => void) => {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
};

const LOOKS = {
  Connected: 'bg-[#7fd89a]',
  // Told apart by shape as well as colour: a ring while it is trying, a hollow one while offline.
  Reconnecting: 'border-2 border-accent motion-safe:animate-pulse',
  Offline: 'border-2 border-[#ff9d8a]',
} as const;

/** A small, always visible sign of how the connection is doing. */
export function ConnectionDot({ status }: { status: Status }) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  const state =
    status.kind === 'open' ? 'Connected' : online ? 'Reconnecting' : 'Offline';
  return (
    <span
      role="img"
      aria-label={state}
      title={state}
      className={`size-2.5 shrink-0 rounded-full ${LOOKS[state]}`}
    />
  );
}
