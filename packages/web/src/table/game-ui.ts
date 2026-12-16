import type { GameUi } from '@mh-tabletop/ui';

import type { GameEntry } from '../games';

const loaded = new WeakMap<GameEntry, Promise<GameUi<unknown, unknown>>>();

/**
 * A game's table view, loaded once per entry and shared by every render
 * (`use` needs the same promise each time).
 */
export function loadUi(entry: GameEntry): Promise<GameUi<unknown, unknown>> {
  let promise = loaded.get(entry);
  if (promise === undefined) {
    promise = entry.load().then((module) => module.default);
    loaded.set(entry, promise);
  }
  return promise;
}

/** Forgets a load that failed, so the next `loadUi` fetches the game afresh. */
export function forgetUi(entry: GameEntry): void {
  loaded.delete(entry);
}
