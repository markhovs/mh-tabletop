import type { TableSignals } from '@mh-tabletop/ui';
import { vi } from 'vitest';

/** Signals without a server: what is sent is only noted, and `come` brings one in. */
export function fakeSignals() {
  const followers = new Set<Parameters<TableSignals['follow']>[0]>();
  return {
    send: vi.fn((_signal: unknown) => true),
    follow: (what) => {
      followers.add(what);
      return () => followers.delete(what);
    },
    come(from: string, signal: unknown) {
      for (const follower of followers) follower(from, signal);
    },
  } satisfies TableSignals & Record<string, unknown>;
}
