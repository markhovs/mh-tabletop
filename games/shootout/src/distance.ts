import type { PlayerId } from '@mh-tabletop/platform';

import { mustangsOf, quiet, scopesOf } from './abilities';
import { cards } from './content/cards';
import { weapon } from './content/weapon';
import { kindOf } from './deck';
import { rules } from './events';
import { others, person } from './state';
import type { ShootoutState } from './types';

/** How far `to` is for `from`: places around the table, the shorter way, and at least one. */
export function distance(s: ShootoutState, from: PlayerId, to: PlayerId): number {
  const around = others(s, from);
  const clockwise = around.indexOf(to) + 1;
  const places = rules(s, 'close-quarters')
    ? 1
    : Math.min(clockwise, around.length + 1 - clockwise);
  return Math.max(1, places - scopesOf(s, from) + mustangsOf(s, to));
}

/** How far their weapon reaches: the one everyone carries, or a better one on the table. */
export function reach(s: ShootoutState, id: PlayerId): number {
  if (quiet(s, id)) return weapon.range;
  const ranges = person(s, id).table.map((card) => cards[kindOf(card)].range ?? 0);
  return Math.max(weapon.range, ...ranges);
}

/** Whether a shot by `from` can hit `to`. */
export const inReach = (s: ShootoutState, from: PlayerId, to: PlayerId) =>
  distance(s, from, to) <= reach(s, from);
