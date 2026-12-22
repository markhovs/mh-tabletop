import { playerRange, type RoomView } from '@mh-tabletop/platform';

import type { GameEntry } from '../games';
import type { Entrant } from '../room/client';

/** The name someone watches under, if they do. */
export const watcherName = (view: RoomView<unknown>): string | undefined =>
  view.watchers.find((watcher) => watcher.id === view.watcher)?.name;

/** How a watcher takes a seat under their own name, or `null` while there is none to take. */
export function sitDown(
  view: RoomView<unknown>,
  entry: Pick<GameEntry, 'minPlayers' | 'maxPlayers' | 'players'>,
  client: { connect(as: Entrant): void },
): (() => void) | null {
  const name = watcherName(view);
  const taken = view.seats.filter((seat) => !seat.open).length;
  const full = taken >= playerRange(entry, view.settings.options).max;
  if (name === undefined || view.phase === 'playing' || full) return null;
  return () => client.connect({ name });
}
