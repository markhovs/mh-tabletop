import type { PlayerId } from '@mh-tabletop/platform';

import { mustangsOf, scopesOf } from './abilities';
import { cards } from './content/cards';
import { kindOf } from './deck';
import { others, person } from './state';
import type { ShootoutState } from './types';

/** How far `to` is for `from`: places around the table, the shorter way, and at least one. */
export function distance(s: ShootoutState, from: PlayerId, to: PlayerId): number {
  const around = others(s, from);
  const clockwise = around.indexOf(to) + 1;
  const places = Math.min(clockwise, around.length + 1 - clockwise);
  return Math.max(1, places - scopesOf(s, from) + mustangsOf(s, to));
}

/** How far their weapon reaches: one place without any. */
export function reach(s: ShootoutState, id: PlayerId): number {
  const ranges = person(s, id).table.map((card) => cards[kindOf(card)].range ?? 1);
  return Math.max(1, ...ranges);
}

/** Whether a shot by `from` can hit `to`. */
export const inReach = (s: ShootoutState, from: PlayerId, to: PlayerId) =>
  distance(s, from, to) <= reach(s, from);
