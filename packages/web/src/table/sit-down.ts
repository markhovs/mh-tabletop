import { playerRange, type RoomView } from '@mh-tabletop/platform';

import type { GameEntry } from '../games';
import type { Entrant } from '../room/client';

/** The name someone watches under, if they do. */
export const watcherName = (view: RoomView<unknown>): string | undefined =>
  view.watchers.find((watcher) => watcher.id === view.watcher)?.name;

type Entry = Pick<GameEntry, 'minPlayers' | 'maxPlayers' | 'players'>;

/** Seats nobody has yet. */
const freeSeats = (view: RoomView<unknown>, entry: Entry): number =>
  playerRange(entry, view.settings.options).max -
  view.seats.filter((seat) => !seat.open).length;

/**
 * Where a watcher stands with the next game, while one runs: in it, waiting in
 * case a seat comes free, free to join, or `null` when there is nothing to say.
 */
export function nextGame(
  view: RoomView<unknown>,
  entry: Entry,
): 'in' | 'waiting' | 'open' | null {
  if (view.phase !== 'playing' || view.watcher === null) return null;
  const queue = view.watchers.filter((w) => w.next).map((w) => w.id);
  const place = queue.indexOf(view.watcher);
  const free = freeSeats(view, entry);
  if (place >= 0) return place < free ? 'in' : 'waiting';
  return queue.length < free ? 'open' : null;
}

/** How a watcher takes a seat under their own name, or `null` while there is none to take. */
export function sitDown(
  view: RoomView<unknown>,
  entry: Entry,
  client: { connect(as: Entrant): void },
): (() => void) | null {
  const name = watcherName(view);
  if (name === undefined || view.phase === 'playing' || freeSeats(view, entry) <= 0) {
    return null;
  }
  return () => client.connect({ name });
}
