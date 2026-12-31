/** What someone's points are for, and how the end of the game counts them. */
import type { PlayerId } from '@mh-tabletop/platform';

import { isLandmark, KITES, POINTS } from '../content';
import { ending, names } from '../content/words';
import { homesOf } from '../island';
import type { Landmark, Part, SkyfolkView, Source } from '../types';

/** All that brings someone points; the hidden landmarks once the game is over. */
export function partsOf(view: SkyfolkView, id: PlayerId): Part[] {
  const some = (
    source: Source,
    count: number,
    each: number,
    landmark: Landmark | null = null,
  ): Part[] => (count === 0 ? [] : [{ source, count, points: count * each, landmark }]);
  const shores = Object.entries(view.prizes ?? {}).flatMap(([corner, points]) =>
    view.homes[Number(corner)]?.by === id ? [points] : [],
  );
  const shore: Part = {
    source: 'shore',
    count: shores.length,
    points: shores.reduce((sum, points) => sum + points, 0),
    landmark: null,
  };
  const kites = view.kites?.[id] ?? 0;
  const kite: Part = {
    source: 'kite',
    count: kites,
    points: Math.floor(kites / KITES.point),
    landmark: null,
  };
  return [
    ...some('cottage', homesOf(view, id, false).length, POINTS.cottage),
    ...some('windmill', homesOf(view, id, true).length, POINTS.windmill),
    ...(shore.count > 0 ? [shore] : []),
    ...some('lantern', view.lanterns?.[id] ?? 0, POINTS.lantern),
    ...(kite.points > 0 ? [kite] : []),
    ...some('route', Number(view.route === id), POINTS.route),
    ...some('circle', Number(view.circle === id), POINTS.circle),
    ...(view.landmarks?.[id] ?? [])
      .filter(isLandmark)
      .flatMap((kind) => some('landmark', 1, POINTS.landmark, kind)),
  ];
}

/** Who won, you among them or not. */
export function winText(
  winners: readonly PlayerId[],
  you: PlayerId | null,
  nameOf: (id: PlayerId) => string,
): string {
  const [first = ''] = winners;
  if (winners.length < 2) return first === you ? ending.you : ending.wins(nameOf(first));
  const others = winners.filter((id) => id !== you).map(nameOf);
  return ending.win(names(others.length < winners.length ? ['You', ...others] : others));
}

export interface Finale {
  /** Each part of the winner's points, from when it is counted, and how many there are with it. */
  parts: readonly (Part & { at: number; sum: number })[];
  /** When the winner is named. */
  won: number;
  /** When the flag leaves the sky to all that rises there. */
  clear: number;
  /** When the result comes. */
  ends: number;
}

/** In ms: before the first part, for one, for a card that is turned over, and after the last. */
const COUNT = { first: 900, one: 850, card: 1_000, last: 250 };
const PARTY = { clear: 1_900, ends: 6_300 };

/** How the end is played, in ms from its start. */
export function finaleOf(view: SkyfolkView): Finale {
  const { step } = view;
  let at = COUNT.first;
  let sum = 0;
  const parts = (step.kind === 'over' ? partsOf(view, step.winner) : []).map((part) => {
    sum += part.points;
    const counted = { ...part, at, sum };
    at += part.source === 'landmark' ? COUNT.card : COUNT.one;
    return counted;
  });
  const won = at + COUNT.last;
  return { parts, won, clear: won + PARTY.clear, ends: won + PARTY.ends };
}

/** How the end of the game takes the stage, in ms, before the result does. */
export const endingTime = (view: SkyfolkView): number => finaleOf(view).ends;

/** From how many points on everyone is told that someone is close to the goal. */
export const nearTo = (goal: number): number => goal - 2;
/** How much of the evening has come, by the most points that anyone shows. */
export const twilightAt = (points: number, goal: number): number =>
  points < nearTo(goal) ? 0 : points === nearTo(goal) ? 0.3 : 0.55;
