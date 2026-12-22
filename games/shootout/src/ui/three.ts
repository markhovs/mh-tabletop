import type { PlayerId } from '@mh-tabletop/platform';

import { HUNTS } from '../state';
import type { ShootoutView } from '../types';

/** Whether the game is the one for three, without a sheriff. */
export const isThreeWay = (view: ShootoutView) => Object.keys(view.people).length === 3;

/** With three at the table, whom a player is after, while they both are in the game. */
export function huntOf(view: ShootoutView, id: PlayerId | null): PlayerId | null {
  const role = view.people[id ?? '']?.role;
  if (!isThreeWay(view) || role === undefined || role === null || role === 'sheriff')
    return null;
  const wanted = HUNTS[role];
  const found = Object.entries(view.people).find(([, p]) => p.role === wanted && !p.out);
  return found?.[0] ?? null;
}

/** With three at the table, the one you are after. */
export const huntedBy = (view: ShootoutView): PlayerId | null => huntOf(view, view.you);
