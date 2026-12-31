import type { PlayerId } from '@mh-tabletop/platform';

import { NOBODY, PIECES, RATES, ROUTE_FROM } from './content';
import { cornerOf, edgeOf, hexOf } from './land';
import { isAshore, isKeptFree, isOpen, isTheirs, nextOnLine } from './lines';
import { chartOf, isGround, isLived, landOf, planOf, regionsOf } from './maps';
import type { Board, Good, Goods, Island, Piece } from './types';

/*
 * What can be read off the island by anyone who sees it: the rules and the
 * table both ask here.
 */

type Built = Pick<
  Island,
  'board' | 'bridges' | 'homes' | 'airships' | 'raider' | 'villages' | 'roosts'
>;

/** Whether someone may send the raider: where there is one, and with villages once they know one. */
export const canRaid = (
  { board, villages }: Pick<Island, 'board' | 'villages'>,
  p: PlayerId,
): boolean =>
  (planOf(board.map)?.raider ?? null) !== null &&
  (villages === undefined || Object.values(villages).some((v) => v.with.includes(p)));

export const isSky = ({ gardens }: Board, hex: number): boolean =>
  gardens[hex]?.kind === 'sky';

/** Whether a bridge can lie there: it takes ground on one side. */
const carries = (board: Board, edge: number): boolean =>
  edgeOf(landOf(board), edge).hexes.some((hex) => isGround(board, hex));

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

export const airshipsOf = (
  { airships = {} }: Pick<Island, 'airships'>,
  p: PlayerId,
): number[] =>
  Object.entries(airships).flatMap(([at, by]) => (by === p ? [Number(at)] : []));

/** How many of a piece a player still has to build with. */
export const piecesLeft = (
  s: Pick<Island, 'bridges' | 'homes' | 'airships' | 'roosts'>,
  p: PlayerId,
  what: Piece,
): number => {
  // The home that raiders hold is one of their cottages.
  const taken = what === 'cottage' && (s.roosts?.[p]?.lairs ?? 0) > 0 ? 1 : 0;
  const built =
    what === 'bridge'
      ? bridgesOf(s, p)
      : what === 'airship'
        ? airshipsOf(s, p)
        : homesOf(s, p, what === 'windmill');
  return PIECES[what] - built.length - taken;
};

/** Nobody lives there, nor one bridge away. */
export const isFree = ({ board, homes }: Built, corner: number): boolean =>
  homes[corner] === undefined &&
  cornerOf(landOf(board), corner).next.every((next) => homes[next] === undefined);

/** Where a cottage could stand, whoever it is for. */
export const freeCorners = (s: Built): number[] =>
  landOf(s.board).corners.flatMap(({ hexes }, corner) =>
    isFree(s, corner) && hexes.some((hex) => isLived(s.board, hex)) ? [corner] : [],
  );

/** The islands that a corner touches, on a map that tells them apart. */
export const islandsAt = ({ board }: Pick<Island, 'board'>, corner: number): string[] => {
  if (board.map === undefined) return [];
  const regions = regionsOf(board);
  return [
    ...new Set(
      cornerOf(landOf(board), corner).hexes.flatMap((hex) => regions[hex] ?? []),
    ),
  ];
};

/** Where a first cottage may stand: on the main island, if there is one, away from what wonders need. */
export const firstCorners = (s: Built): number[] => {
  const free = freeCorners(s).filter((corner) => !isKeptFree(s.board, corner));
  return s.board.map === undefined || chartOf(s.board.map).regions === null
    ? free
    : free.filter((corner) => islandsAt(s, corner).includes('a'));
};

/** Where another harbour may lie: on a coast, an edge away from the others at least. */
export const harbourPlaces = ({ board }: Pick<Island, 'board'>): number[] => {
  const land = landOf(board);
  const taken = new Set(board.harbours.flatMap(({ edge }) => edgeOf(land, edge).ends));
  return land.edges.flatMap(({ ends, hexes }, edge) =>
    hexes.filter((hex) => isGround(board, hex)).length === 1 &&
    !ends.some((corner) => taken.has(corner))
      ? [edge]
      : [],
  );
};

/** Where someone may place a harbour they found: beside a home of theirs. */
export const moorings = (s: Pick<Island, 'board' | 'homes'>, p: PlayerId): number[] =>
  harbourPlaces(s).filter((edge) =>
    edgeOf(landOf(s.board), edge).ends.some((corner) => s.homes[corner]?.by === p),
  );

/** Nothing lies or flies there. */
const isEmpty = ({ bridges, airships = {} }: Built, edge: number): boolean =>
  bridges[edge] === undefined && airships[edge] === undefined;

/** Where someone's bridge or airship from these corners may go. */
function freeEdges(
  s: Built,
  corners: readonly number[],
  p: PlayerId,
  what: 'bridge' | 'airship',
): number[] {
  const edges = corners
    .flatMap((corner) => cornerOf(landOf(s.board), corner).edges)
    .filter(
      (edge) =>
        isEmpty(s, edge) &&
        (what === 'bridge' ? carries(s.board, edge) : isOpen(s, edge)),
    );
  if (edges.every((edge) => isAshore(s.board, edge))) return edges;
  // Only the one line of theirs leaves the main island, where raiders hold the others.
  const line = what === 'airship' ? nextOnLine(s, p) : [];
  return edges.filter((edge) => isAshore(s.board, edge) || line.includes(edge));
}

/** Where someone's bridge or airship from this corner may go. */
export const freeEdgesAt = (
  s: Built,
  corner: number,
  p: PlayerId,
  what: 'bridge' | 'airship' = 'bridge',
): number[] => freeEdges(s, [corner], p, what);

/** Where a player may build a piece now, whatever it costs. */
export function placesFor(s: Built, p: PlayerId, what: Piece): number[] {
  if (piecesLeft(s, p, what) <= 0) return [];
  if (what === 'windmill') return homesOf(s, p, false);
  const land = landOf(s.board);
  const reaches = (corner: number, on: Record<number, PlayerId> = {}) =>
    cornerOf(land, corner).edges.some((edge) => on[edge] === p);
  if (what === 'cottage')
    return freeCorners(s).filter(
      (corner) =>
        (reaches(corner, s.bridges) || reaches(corner, s.airships)) &&
        isTheirs(s, p, corner),
    );
  // Bridges go on from bridges and airships from airships; a home joins both.
  const own = what === 'bridge' ? bridgesOf(s, p) : airshipsOf(s, p);
  const corners = new Set([
    ...own
      .flatMap((edge) => edgeOf(land, edge).ends)
      .filter((corner) => s.homes[corner] === undefined),
    ...Object.entries(s.homes).flatMap(([at, { by }]) => (by === p ? [Number(at)] : [])),
  ]);
  return [...new Set(freeEdges(s, [...corners], p, what))].toSorted((x, y) => x - y);
}

/** Whether a line of someone's airships leads from this corner to a home of theirs. */
export function reachesHome(s: Built, p: PlayerId, from: number): boolean {
  const land = landOf(s.board);
  const seen = new Set([from]);
  for (const corner of seen) {
    const home = s.homes[corner];
    if (home?.by === p) return true;
    if (home !== undefined) continue;
    for (const edge of cornerOf(land, corner).edges)
      if (s.airships?.[edge] === p)
        for (const end of edgeOf(land, edge).ends) seen.add(end);
  }
  return false;
}

/**
 * Whether an airship is on a line that joins two of someone's homes, or a home and a
 * village: from its ends, two ways that never meet lead to different ones.
 */
function joins(s: Built, p: PlayerId, edge: number): boolean {
  const land = landOf(s.board);
  const isHome = (corner: number) =>
    s.homes[corner]?.by === p || s.villages?.[corner]?.with.includes(p) === true;
  /** Where the airships at a corner lead that are not on the way there. */
  const onward = (corner: number, way: ReadonlySet<number>) =>
    cornerOf(land, corner)
      .edges.filter((e) => e !== edge && s.airships?.[e] === p)
      .flatMap((e) => edgeOf(land, e).ends.filter((end) => !way.has(end)));
  /** Tries every way from a corner until one leads to a home that will do. */
  const leads = (
    corner: number,
    way: ReadonlySet<number>,
    isGoal: (home: number, way: ReadonlySet<number>) => boolean,
  ): boolean => {
    const on = new Set([...way, corner]);
    if (isHome(corner)) return isGoal(corner, on);
    return onward(corner, on).some((next) => leads(next, on, isGoal));
  };
  const [a, b] = edgeOf(land, edge).ends;
  return leads(a, new Set([b]), (home, way) => {
    const others = new Set([...way].filter((corner) => corner !== b));
    return leads(b, others, (other) => other !== home);
  });
}

/**
 * Whether an airship is in a circle that it may leave: one that touches none of
 * their homes, or that leads from a home back to it, beside that home.
 */
function circles(s: Built, p: PlayerId, edge: number): boolean {
  const land = landOf(s.board);
  const ends = edgeOf(land, edge).ends;
  const homes = ends.filter((corner) => s.homes[corner]?.by === p);
  if (homes.length > 1) return false;
  const goal = homes[0] ?? ends[0];
  const start = ends.find((corner) => corner !== goal) ?? ends[1];
  const seen = new Set([start]);
  const next = [start];
  for (let corner = next.pop(); corner !== undefined; corner = next.pop()) {
    if (corner === goal) return true;
    if (s.homes[corner]?.by === p) continue;
    for (const e of cornerOf(land, corner).edges) {
      if (e === edge || s.airships?.[e] !== p) continue;
      for (const end of edgeOf(land, e).ends)
        if (!seen.has(end)) {
          seen.add(end);
          next.push(end);
        }
    }
  }
  return false;
}

/** Where an airship may go when it leaves this place. */
export function placesToSail(s: Built, p: PlayerId, from: number): number[] {
  const { [from]: _, ...airships } = s.airships ?? {};
  return placesFor({ ...s, airships }, p, 'airship').filter((edge) => edge !== from);
}

/** Whose airships may move on: those at an open end, unless the raider is beside them. */
export function movable(s: Built, p: PlayerId, built: readonly number[]): number[] {
  const land = landOf(s.board);
  const ends = (edge: number, corner: number) =>
    s.homes[corner]?.by !== p &&
    cornerOf(land, corner).edges.every((e) => e === edge || s.airships?.[e] !== p);
  return airshipsOf(s, p).filter(
    (edge) =>
      !built.includes(edge) &&
      isOpen(s, edge) &&
      !joins(s, p, edge) &&
      (edgeOf(land, edge).ends.some((corner) => ends(edge, corner)) ||
        circles(s, p, edge)) &&
      placesToSail(s, p, edge).length > 0,
  );
}

/** The clouds that something just built looks into. */
export const cloudsAt = (s: Built, edge: number): number[] => {
  const land = landOf(s.board);
  return [
    ...new Set(
      edgeOf(land, edge).ends.flatMap((corner) =>
        cornerOf(land, corner).hexes.filter(
          (hex) => s.board.gardens[hex]?.kind === 'clouds',
        ),
      ),
    ),
  ];
};

/** Who has airships around a hex of open sky. */
export const fleetsAt = (s: Built, hex: number): PlayerId[] => [
  ...new Set(
    hexOf(landOf(s.board), hex).edges.flatMap((edge) => s.airships?.[edge] ?? []),
  ),
];

/**
 * A player's longest route, bridge by bridge; someone else's home breaks it. It
 * goes on from bridges to airships only at a home of their own.
 */
export function longestRoute(s: Built, p: PlayerId): number[] {
  const land = landOf(s.board);
  const own = [...bridgesOf(s, p), ...airshipsOf(s, p)];
  let best: number[] = [];
  const used = new Set<number>();
  const walk = (corner: number, by?: 'bridge' | 'airship') => {
    if (used.size > best.length) best = [...used];
    const home = s.homes[corner];
    if (used.size > 0 && home !== undefined && home.by !== p) return;
    for (const edge of cornerOf(land, corner).edges) {
      const next =
        s.bridges[edge] === p ? 'bridge' : s.airships?.[edge] === p ? 'airship' : null;
      if (next === null || used.has(edge)) continue;
      if (by !== undefined && by !== next && home === undefined) continue;
      const [a, b] = edgeOf(land, edge).ends;
      used.add(edge);
      walk(a === corner ? b : a, next);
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

/** How many golden gardens a corner touches. */
export const goldenAt = ({ board }: Pick<Island, 'board'>, corner: number): number =>
  cornerOf(landOf(board), corner).hexes.filter(
    (hex) => board.gardens[hex]?.kind === 'golden',
  ).length;

/** What the gardens around a corner grow. */
export const growsAt = ({ board }: Pick<Island, 'board'>, corner: number): Good[] =>
  cornerOf(landOf(board), corner).hexes.flatMap((hex) => {
    const good = board.gardens[hex]?.good ?? null;
    return good === null ? [] : [good];
  });
