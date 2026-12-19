import type { PlayerId } from '@mh-tabletop/platform';

import type { LogEntry, LogWhat, ShootoutState } from './types';

/** As many entries as a player could want to scroll back through. */
const KEPT = 60;

/** Writes down something everyone saw. Name a card only if it was face up. */
export function log(
  s: ShootoutState,
  what: LogWhat,
  player: PlayerId,
  more: Pick<LogEntry, 'target' | 'card' | 'count'> = {},
): void {
  s.logged += 1;
  s.log = [...s.log, { id: s.logged, what, player, ...more }].slice(-KEPT);
}
