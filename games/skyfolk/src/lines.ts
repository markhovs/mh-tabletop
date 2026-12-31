import type { PlayerId } from '@mh-tabletop/platform';

import { total } from './goods';
import { placesFor } from './island';
import { cornerOf, edgeOf } from './land';
import { cornerAt, isGround, isSky, landOf, planOf, regionsOf } from './maps';
import type { Action, Board, Goods, Island, Roost } from './types';

/*
 * Where raiders hold everyone's old home, the islands in the west are theirs. Each
 * player has one line of airships that leads there, the shortest way.
 */

type Skies = Pick<
  Island,
  'board' | 'homes' | 'airships' | 'raider' | 'roosts' | 'stormships'
>;

/** A player's line: its airships from where it begins, and the corner it has got to. */
export interface Line {
  edges: number[];
  end: number;
  /** Whether it has passed its landing place. */
  landed: boolean;
}

/** Whether airships fly there: it takes open sky on one side, and no raider. */
export const isOpen = (
  { board, raider }: Pick<Island, 'board' | 'raider'>,
  edge: number,
): boolean => {
  if (board.map === undefined) return false;
  const { hexes } = edgeOf(landOf(board), edge);
  const beyond = (hex: number) => board.gardens[hex]?.kind === 'edge';
  if (hexes.some((hex) => hex === raider)) return false;
  if (hexes.length === 1) return !hexes.some(beyond);
  return hexes.some((hex) => isSky(board, hex) || beyond(hex));
};

/** Whether everyone's homes and bridges stand on the main island alone. */
const isRaided = ({ map }: Board): boolean => planOf(map)?.raids !== undefined;

const isMain = (board: Board, hexes: readonly number[]): boolean =>
  hexes.some((hex) => isGround(board, hex) && regionsOf(board)[hex] === 'a');

/** Whether an edge lies on the main island, or its coast; everywhere, without raiders. */
export const isAshore = (board: Board, edge: number): boolean =>
  !isRaided(board) || isMain(board, edgeOf(landOf(board), edge).hexes);

/** Whether someone may live at a corner: on the main island, and at their landing place. */
export const isTheirs = (
  { board, roosts }: Pick<Island, 'board' | 'roosts'>,
  p: PlayerId,
  corner: number,
): boolean =>
  !isRaided(board) ||
  isMain(board, cornerOf(landOf(board), corner).hexes) ||
  roosts?.[p]?.landing === corner;

/** The corners that some wonders need a home at, and more where nobody may begin. */
export const isKeptFree = ({ map }: Board, corner: number): boolean => {
  const wonders = planOf(map)?.wonders;
  if (map === undefined || wonders === undefined) return false;
  return [...wonders.closed, ...Object.values(wonders.stones).flat()].some(
    (side) => cornerAt(map, side) === corner,
  );
};

/** How far every corner is from this one for someone's airships, past what others have. */
function distances(s: Skies, p: PlayerId, goal: number): Map<number, number> {
  const land = landOf(s.board);
  const held = new Set(
    Object.entries(s.roosts ?? {}).flatMap(([q, { at, lairs }]) =>
      q !== p && lairs > 0 ? [at] : [],
    ),
  );
  const far = new Map([[goal, 0]]);
  for (const [corner, steps] of far) {
    const by = s.homes[corner]?.by ?? p;
    if (by !== p || held.has(corner)) continue;
    for (const edge of cornerOf(land, corner).edges) {
      if ((s.airships?.[edge] ?? p) !== p || !isOpen(s, edge)) continue;
      for (const end of edgeOf(land, edge).ends)
        if (!far.has(end)) far.set(end, steps + 1);
    }
  }
  return far;
}

const otherEnd = ({ board }: Skies, edge: number, corner: number): number => {
  const [a, b] = edgeOf(landOf(board), edge).ends;
  return a === corner ? b : a;
};

/** Someone's airships at a corner, or the edges there that are still free. */
const edgesAt = (s: Skies, corner: number, by: PlayerId | undefined): number[] =>
  cornerOf(landOf(s.board), corner).edges.filter(
    (edge) => s.airships?.[edge] === by && (by !== undefined || isOpen(s, edge)),
  );

/**
 * All the ways that someone's airships lead from their homes towards their landing
 * place, each step a step nearer; the homes alone are ways too.
 */
function beginnings(s: Skies, p: PlayerId, roost: Roost): Line[] {
  const far = distances(s, p, roost.landing);
  const near = (corner: number) => far.get(corner) ?? Number.POSITIVE_INFINITY;
  const ways: Line[] = Object.entries(s.homes).flatMap(([at, { by }]) =>
    by === p && isMain(s.board, cornerOf(landOf(s.board), Number(at)).hexes)
      ? [{ edges: [], end: Number(at), landed: false }]
      : [],
  );
  for (const { edges, end } of ways)
    for (const edge of edgesAt(s, end, p)) {
      const next = otherEnd(s, edge, end);
      if (near(next) < near(end))
        ways.push({
          edges: [...edges, edge],
          end: next,
          landed: next === roost.landing,
        });
    }
  return ways;
}

/**
 * The airships from a corner of the main island back to the nearest home, the home
 * first; or past it to another, where the line had stormships before that home was built.
 */
function wayFromHome(s: Skies, p: PlayerId, corner: number): number[] {
  const count = (edges: readonly number[]) =>
    edges.filter((edge) => s.stormships?.includes(edge)).length;
  const ways: { at: number; edges: number[]; past: number[] }[] = [
    { at: corner, edges: [], past: [corner] },
  ];
  let best: number[] | null = null;
  // The shortest come first.
  for (const { at, edges, past } of ways) {
    if (s.homes[at]?.by === p && (best === null || count(edges) > count(best)))
      best = edges;
    for (const edge of edgesAt(s, at, p)) {
      const next = otherEnd(s, edge, at);
      if (isAshore(s.board, edge) && !past.includes(next))
        ways.push({ at: next, edges: [edge, ...edges], past: [...past, next] });
    }
  }
  return best ?? [];
}

/**
 * The line of someone's airships to the west. Once one has left the coast it is the
 * line that this one belongs to; before, whichever has come nearest.
 */
export function lineOf(s: Skies, p: PlayerId): Line | null {
  const roost = s.roosts?.[p];
  if (roost === undefined) return null;
  const land = landOf(s.board);
  const away = new Set(
    Object.entries(s.airships ?? {}).flatMap(([edge, by]) =>
      by === p && !isAshore(s.board, Number(edge)) ? [Number(edge)] : [],
    ),
  );
  const first = [...away]
    .flatMap((edge) => edgeOf(land, edge).ends)
    .find((corner) => isMain(s.board, cornerOf(land, corner).hexes));
  if (first === undefined)
    return beginnings(s, p, roost).reduce<Line | null>(
      (best, line) =>
        best === null || line.edges.length > best.edges.length ? line : best,
      null,
    );
  const edges = wayFromHome(s, p, first);
  let end = first;
  let landed = false;
  for (;;) {
    const edge = edgesAt(s, end, p).find((e) => away.has(e));
    if (edge === undefined) return { edges, end, landed };
    away.delete(edge);
    edges.push(edge);
    end = otherEnd(s, edge, end);
    landed ||= end === roost.landing;
  }
}

const hasLeft = (s: Skies, { edges }: Line): boolean =>
  edges.some((edge) => !isAshore(s.board, edge));

/** How many airships someone still needs to get to their roost, from wherever they can. */
function stillNeeds(s: Skies, p: PlayerId, line: Line, roost: Roost): number {
  const on = distances(s, p, roost.at);
  const rest = on.get(line.landed ? line.end : roost.landing);
  if (rest === undefined) return Number.POSITIVE_INFINITY;
  if (line.landed) return rest;
  const there = distances(s, p, roost.landing);
  const from = hasLeft(s, line) ? [line] : beginnings(s, p, roost);
  return (
    rest + Math.min(...from.map(({ end }) => there.get(end) ?? Number.POSITIVE_INFINITY))
  );
}

/**
 * Where someone's line may go on: a shortest way to the landing place, and from there
 * to the roost. It never gets in the way of another line while another way is as short.
 */
export function nextOnLine(s: Skies, p: PlayerId): number[] {
  const roost = s.roosts?.[p];
  const line = lineOf(s, p);
  if (roost === undefined || line === null || line.end === roost.at) return [];
  const far = distances(s, p, line.landed ? roost.at : roost.landing);
  const near = (corner: number) => far.get(corner) ?? Number.POSITIVE_INFINITY;
  const from = hasLeft(s, line) ? [line] : beginnings(s, p, roost);
  const edges = new Set(
    from.flatMap(({ end }) =>
      edgesAt(s, end, undefined).filter(
        (edge) => near(otherEnd(s, edge, end)) < near(end),
      ),
    ),
  );
  if (edges.size < 2) return [...edges];
  const others = Object.entries(s.roosts ?? {}).flatMap(([q, theirs]) => {
    const way = q === p || theirs.lairs === 0 ? null : lineOf(s, q);
    if (way === null) return [];
    return [{ q, theirs, way, needs: stillNeeds(s, q, way, theirs) }];
  });
  const clear = [...edges].filter((edge) => {
    const after = { ...s, airships: { ...s.airships, [edge]: p } };
    return others.every(
      ({ q, theirs, way, needs }) => stillNeeds(after, q, way, theirs) <= needs,
    );
  });
  return clear.length > 0 ? clear : [...edges];
}

/** How many airships someone's line still needs to get to their roost; `null` without one. */
export function stillToFly(s: Skies, p: PlayerId): number | null {
  const roost = s.roosts?.[p];
  const line = lineOf(s, p);
  return roost === undefined || line === null ? null : stillNeeds(s, p, line, roost);
}

/** The stormships in someone's line to the west. */
export const stormshipsOf = (s: Skies, p: PlayerId): number[] =>
  lineOf(s, p)?.edges.filter((edge) => s.stormships?.includes(edge)) ?? [];

/** All of someone's stormships, wherever they are. */
export const allStormshipsOf = (
  { airships, stormships = [] }: Pick<Island, 'airships' | 'stormships'>,
  p: PlayerId,
): number[] => stormships.filter((edge) => airships?.[edge] === p);

/** The airship that becomes a stormship next: the first in the line that isn't one. */
export const nextToArm = (s: Skies, p: PlayerId): number | null =>
  lineOf(s, p)?.edges.find((edge) => !s.stormships?.includes(edge)) ?? null;

/** Whether there is a place for another bridge or airship of theirs. */
export const canLink = (s: Island, p: PlayerId): boolean =>
  placesFor(s, p, 'bridge').length > 0 || placesFor(s, p, 'airship').length > 0;

/** What is missing for a card to do anything, or `null` when nothing is. */
export function whyIdle(
  s: Island,
  p: PlayerId,
  card: Action,
  supply: Goods,
): 'place' | 'goods' | 'airship' | null {
  if (card === 'builders' && !canLink(s, p)) return 'place';
  if (card === 'windfall' && total(supply) === 0) return 'goods';
  const arms = card === 'stormcaller' && s.roosts !== undefined;
  return arms && nextToArm(s, p) === null ? 'airship' : null;
}

/** Whether someone's line has got to their roost while raiders are there. */
export function canAttack(s: Skies, p: PlayerId): boolean {
  const roost = s.roosts?.[p];
  return roost !== undefined && roost.lairs > 0 && lineOf(s, p)?.end === roost.at;
}
