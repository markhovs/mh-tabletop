import type { PlayerId } from '@mh-tabletop/platform';

import type { CardId, Person, ShootoutState, Step } from './types';

export function person(s: ShootoutState, id: PlayerId): Person {
  const found = s.people[id];
  if (found === undefined) throw new Error(`no player ${id}`);
  return found;
}

/** Everyone still in the game, clockwise, starting with the player after `from`. */
export function others(s: ShootoutState, from: PlayerId): PlayerId[] {
  const at = s.players.indexOf(from);
  return [...s.players.slice(at + 1), ...s.players.slice(0, at)].filter(
    (id) => !person(s, id).out,
  );
}

export const standing = (s: ShootoutState): PlayerId[] =>
  s.players.filter((id) => !person(s, id).out);

/** Three play without a sheriff, each after one of the others, all roles face up. */
export const threeWay = (s: ShootoutState): boolean => s.players.length === 3;

/** Whom each role is after in a game for three. */
export const HUNTS = {
  deputy: 'renegade',
  renegade: 'outlaw',
  outlaw: 'deputy',
} as const;

/** Takes `card` out of `from`; false if it isn't there. */
export function pull(from: CardId[], card: CardId): boolean {
  const at = from.indexOf(card);
  if (at === -1) return false;
  from.splice(at, 1);
  return true;
}

/** Adds steps that happen in the order given, before anything else. */
export function next(s: ShootoutState, ...steps: readonly Step[]): void {
  s.steps.push(...steps.toReversed());
}
