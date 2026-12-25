import type { PlayerId } from '@mh-tabletop/platform';

import { NOBODY, PIECES, RATES, ROUTE_FROM } from './content';
import { cornerOf, edgeOf, hexOf, landOf } from './land';
import type { Good, Goods, Island, Piece } from './types';

/*
 * What can be read off the island by anyone who sees it: the rules and the
 * table both ask here.
 */

type Built = Pick<Island, 'board' | 'bridges' | 'homes'>;

export const homesOf = (
  { homes }: Pick<Island, 'homes'>,
  p: PlayerId,
  windmill: boolean,
): number[] =>
  Object.entries(homes).flatMap(([at, home]) =>
    home.by === p && home.windmill === windmill ? [Number(at)] : [],
  );

export const bridgesOf = ({ bridges }: Pick<Island, 'bridges'>, p: PlayerId): number[] =>
  Object.entries(bridges).flatMap(([at, by]) => (by === p ? [Number(at)] : []));

/** How many of a piece a player still has to build with. */
export const piecesLeft = (
  s: Pick<Island, 'bridges' | 'homes'>,
  p: PlayerId,
  what: Piece,
): number =>
  PIECES[what] -
  (what === 'bridge' ? bridgesOf(s, p) : homesOf(s, p, what === 'windmill')).length;

/** Nobody lives there, nor one bridge away. */
export const isFree = ({ board, homes }: Built, corner: number): boolean =>
  homes[corner] === undefined &&
  cornerOf(landOf(board), corner).next.every((next) => homes[next] === undefined);

/** Where a first cottage may stand. */
export const freeCorners = (s: Built): number[] =>
  [...landOf(s.board).corners.keys()].filter((corner) => isFree(s, corner));

/** Where a bridge from this corner may lie. */
export const freeEdgesAt = ({ board, bridges }: Built, corner: number): number[] =>
  cornerOf(landOf(board), corner).edges.filter((edge) => bridges[edge] === undefined);

/** Where a player may build a piece now, whatever it costs. */
export function placesFor(s: Built, p: PlayerId, what: Piece): number[] {
  if (piecesLeft(s, p, what) <= 0) return [];
  if (what === 'windmill') return homesOf(s, p, false);
  const land = landOf(s.board);
  const reaches = (corner: number) =>
    cornerOf(land, corner).edges.some((edge) => s.bridges[edge] === p);
  if (what === 'cottage') return freeCorners(s).filter(reaches);
  return [...land.edges.keys()].filter(
    (edge) =>
      s.bridges[edge] === undefined &&
      edgeOf(land, edge).ends.some((corner) => {
        const home = s.homes[corner];
        return home === undefined ? reaches(corner) : home.by === p;
      }),
  );
}

/** A player's longest route, bridge by bridge; someone else's home breaks it. */
export function longestRoute(s: Built, p: PlayerId): number[] {
  const land = landOf(s.board);
  const own = bridgesOf(s, p);
  let best: number[] = [];
  const used = new Set<number>();
  const walk = (corner: number) => {
    if (used.size > best.length) best = [...used];
    const home = s.homes[corner];
    if (used.size > 0 && home !== undefined && home.by !== p) return;
    for (const edge of cornerOf(land, corner).edges) {
      if (s.bridges[edge] !== p || used.has(edge)) continue;
      const [a, b] = edgeOf(land, edge).ends;
      used.add(edge);
      walk(a === corner ? b : a);
      used.delete(edge);
    }
  };
  for (const corner of new Set(own.flatMap((edge) => edgeOf(land, edge).ends)))
    walk(corner);
  return best;
}

/**
 * Who has the longest route. Whoever had it keeps it while nobody's is longer;
 * without them it goes to the one longest, or to nobody when several tie.
 */
export function routeHolder(
  s: Built,
  players: readonly PlayerId[],
  before: PlayerId | null,
): PlayerId | null {
  const lengths = players.map((p) => longestRoute(s, p).length);
  const top = Math.max(...lengths);
  if (top < ROUTE_FROM) return null;
  const longest = players.filter((_, i) => lengths[i] === top);
  if (before !== null && longest.includes(before)) return before;
  return longest.length === 1 ? (longest[0] ?? null) : null;
}

/** Who lives around a garden, of those who play. */
export const neighbours = ({ board, homes }: Built, hex: number): PlayerId[] => [
  ...new Set(
    hexOf(landOf(board), hex).corners.flatMap((corner) => {
      const home = homes[corner];
      return home === undefined || home.by === NOBODY ? [] : [home.by];
    }),
  ),
];

/** How many of each good the supply wants from a player for one of another. */
export function ratesOf(s: Pick<Island, 'board' | 'homes'>, p: PlayerId): Goods {
  const rates: Goods = [0, 0, 0, 0, 0];
  const harbours = s.board.harbours.filter(({ edge }) =>
    edgeOf(landOf(s.board), edge).ends.some((corner) => s.homes[corner]?.by === p),
  );
  const base = harbours.some(({ good }) => good === null)
    ? RATES.anyHarbour
    : RATES.supply;
  for (const good of [0, 1, 2, 3, 4] as const)
    rates[good] = harbours.some((h) => h.good === good) ? RATES.ownHarbour : base;
  return rates;
}

/** What the gardens around a corner grow. */
export const growsAt = ({ board }: Pick<Island, 'board'>, corner: number): Good[] =>
  cornerOf(landOf(board), corner).hexes.flatMap((hex) => {
    const good = board.gardens[hex]?.good ?? null;
    return good === null ? [] : [good];
  });
