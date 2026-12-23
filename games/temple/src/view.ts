import type { PlayerId } from '@mh-tabletop/platform';

import { isLooking } from './state';
import type { Counts, Door, TempleState, TempleView } from './types';

function closed(doors: readonly Door[]): Counts {
  const counts: Counts = { gold: 0, fire: 0, empty: 0 };
  for (const door of doors) if (!door.open) counts[door.holds] += 1;
  return counts;
}

/**
 * What someone may see. Closed chambers are mixed once they were looked at, so
 * nobody is told what is behind which door, not even whose door it is.
 */
export function viewFor(s: TempleState, viewer: PlayerId | null): TempleView {
  const own = viewer === null ? undefined : s.doors[viewer];
  return {
    you: viewer,
    role: viewer === null ? null : (s.roles[viewer] ?? null),
    face: viewer === null ? null : (s.faces[viewer] ?? null),
    holds: own === undefined ? null : closed(own),
    doors: Object.fromEntries(
      s.players.map((p) => [
        p,
        (s.doors[p] ?? []).map((door) => (door.open ? door.holds : null)),
      ]),
    ),
    round: s.round,
    phase: s.over !== null ? 'over' : isLooking(s) ? 'looking' : 'opening',
    ready: [...s.ready],
    key: s.key,
    left: s.left,
    total: { ...s.total },
    found: { ...s.found },
    opened: s.opened.map((opening) => ({ ...opening })),
    over:
      s.over === null
        ? null
        : { ...s.over, roles: { ...s.roles }, faces: { ...s.faces } },
  };
}
