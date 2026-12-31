import type { PlayerId } from '@mh-tabletop/platform';

import { ROUTE_FROM } from './content';
import { homesOf, longestRoute } from './island';
import { edgeOf } from './land';
import { cornerAt, landOf, planOf } from './maps';
import { type Goods, type Island, WONDERS, type Wonder } from './types';

/** What each step of a wonder costs, in the order of `GOODS`. */
export const STEP_COST: Record<Wonder, Goods> = {
  theatre: [1, 1, 3, 0, 0],
  wall: [1, 3, 0, 1, 0],
  bridge: [3, 0, 1, 1, 0],
  owl: [0, 0, 0, 3, 2],
  palace: [0, 1, 0, 1, 3],
  lighthouse: [3, 0, 1, 1, 0],
  library: [1, 1, 3, 0, 0],
};
/** How many steps finish a wonder. */
export const STEPS = 4;
/** The points it takes for the palace. */
export const PALACE_FROM = 6;

type Sky = Pick<Island, 'board' | 'homes' | 'bridges' | 'airships' | 'wonders'>;

export const wonderOf = (
  { wonders = {} }: Pick<Island, 'wonders'>,
  p: PlayerId,
): Wonder | null => WONDERS.find((wonder) => wonders[wonder]?.by === p) ?? null;

export const levelOf = (s: Pick<Island, 'wonders'>, p: PlayerId): number => {
  const wonder = wonderOf(s, p);
  return wonder === null ? 0 : (s.wonders?.[wonder]?.level ?? 0);
};

/** Whether someone has what it takes to begin a wonder, with so many points. */
export function isReadyFor(s: Sky, p: PlayerId, wonder: Wonder, points: number): boolean {
  const { map } = s.board;
  const windmills = homesOf(s, p, true);
  switch (wonder) {
    case 'theatre':
    case 'library':
      return windmills.length >= 2;
    case 'palace':
      return windmills.length > 0 && points >= PALACE_FROM;
    case 'owl':
      return (
        s.board.harbours.some(({ edge }) =>
          edgeOf(landOf(s.board), edge).ends.some((corner) => windmills.includes(corner)),
        ) && longestRoute(s, p).length >= ROUTE_FROM
      );
    default:
      return (
        map !== undefined &&
        (planOf(map)?.wonders?.stones[wonder] ?? []).some(
          (side) => s.homes[cornerAt(map, side)]?.by === p,
        )
      );
  }
}

/** The wonders that someone may claim now: one alone, that nobody else has. */
export const claimable = (s: Sky, p: PlayerId, points: number): Wonder[] =>
  s.wonders === undefined || wonderOf(s, p) !== null
    ? []
    : WONDERS.filter(
        (wonder) => s.wonders?.[wonder]?.by === null && isReadyFor(s, p, wonder, points),
      );
