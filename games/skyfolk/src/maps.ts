import { PLANS, type Plan, type Side, type Spot } from './content/plans';
import { hexagons, hexOf, LARGE, type Land, SMALL } from './land';
import type { Board, Garden, Good, MapId } from './types';

/** What the host can choose besides the island alone. */
export type Chart =
  | 'shores'
  | 'islands'
  | 'fog'
  | 'desert'
  | 'lanterns'
  | 'kites'
  | 'roost'
  | 'wonders'
  | 'world';

/** The maps that three play as well as four. */
const SHARED: ReadonlySet<Chart> = new Set<Chart>([
  'world',
  'lanterns',
  'kites',
  'roost',
  'wonders',
]);
const isShared = (
  chart: Chart,
): chart is 'world' | 'lanterns' | 'kites' | 'roost' | 'wonders' => SHARED.has(chart);

/** Goods by their letter. */
const LETTERS = 'FHPWM';

/** The garden that a plan writes this way. */
export function gardenOf(place: string): Garden {
  const [letter = ''] = place;
  const number = place.length > 1 ? Number(place.slice(1)) : null;
  if (letter === '~') return { good: null, number: null, kind: 'sky' };
  if (letter === '?') return { good: null, number: null, kind: 'clouds' };
  if (letter === '#') return { good: null, number: null, kind: 'edge' };
  if (letter === 'G') return { good: null, number, kind: 'golden' };
  const good = LETTERS.indexOf(letter);
  return { good: good < 0 ? null : (good as Good), number };
}

interface Chartered {
  plan: Plan;
  land: Land;
  /** Every place of the rows and around them, as it is written. */
  places: string[];
  /** The first place of each row. */
  starts: number[];
  regions: (string | null)[] | null;
}

function chartered(plan: Plan): Chartered {
  const rows = plan.rows.map((row) => row.split(' '));
  const middle = (rows.length - 1) / 2;
  const at: Spot[] = [];
  const starts = rows.map((row, i) => {
    const start = at.length;
    row.forEach((_, k) => {
      at.push([2 * k - (row.length - 1), i - middle]);
    });
    return start;
  });
  const places = rows.flat();
  // The middle row goes on by one hex of open sky at both ends.
  const end = (rows[middle]?.length ?? 0) + 1;
  for (const x of [-end, end]) {
    at.push([x, 0]);
    places.push('~');
  }
  // The raider or the storm may begin beyond the edge, where nothing flies.
  for (const spot of [plan.raider, plan.storm]) {
    if (spot === null || typeof spot === 'string') continue;
    if (at.some(([x, row]) => x === spot[0] && row === spot[1])) continue;
    at.push(spot);
    places.push('#');
  }
  const regions = plan.regions?.flatMap((row) => row.split(' '));
  return {
    plan,
    land: hexagons(at.map(([x, r]) => [(x - r) / 2, r] as const)),
    places,
    starts,
    regions: regions
      ? places.map((_, hex) => {
          const region = regions[hex] ?? '.';
          return region === '.' ? null : region;
        })
      : null,
  };
}

const KNOWN = new Map<MapId, Chartered>();

/** The map as it is drawn; worked out once. */
export function chartOf(map: MapId): Chartered {
  const known = KNOWN.get(map);
  if (known !== undefined) return known;
  const made = chartered(PLANS[map]);
  KNOWN.set(map, made);
  return made;
}

/** How a map is drawn, if there is one. */
export const planOf = (map: MapId | undefined): Plan | null =>
  map === undefined ? null : chartOf(map).plan;

/** How many homes everyone places before the first turn, and how many times round it goes. */
export const roundsOf = ({ map }: Board): number => (planOf(map)?.third ? 3 : 2);

/** The map for so many players: five play that of six, and three some of those of four. */
export const mapFor = (chart: Chart, players: number): MapId => {
  if (players > 4) return `${chart}-6`;
  if (isShared(chart)) return `${chart}-4`;
  return players === 4 ? `${chart}-4` : `${chart}-3`;
};

/** Whether the map comes out differently each time, `drawn` as in its plan or not. */
export function isMixed(map: MapId, drawn: boolean): boolean {
  const { mix, shuffled, loose } = PLANS[map];
  return (mix !== undefined && !drawn) || shuffled === true || loose !== undefined;
}

/** The hex, the edge or the corner that a plan names by its row, its place there and its side. */
export const placeOf = (map: MapId, [row, place]: readonly number[]): number =>
  (chartOf(map).starts[row ?? 0] ?? 0) + (place ?? 0);
export const edgeAt = (map: MapId, side: Side): number =>
  hexOf(chartOf(map).land, placeOf(map, side)).edges[side[2]] ?? 0;
export const cornerAt = (map: MapId, side: Side): number =>
  hexOf(chartOf(map).land, placeOf(map, side)).corners[side[2]] ?? 0;

/** Where a place lies, by its half widths and row. */
export function hexAt({ land }: Pick<Chartered, 'land'>, [x, row]: Spot): number {
  return land.hexes.findIndex((hex) => hex.x === x && hex.y === row * 3);
}

/** The land that gardens lie on. */
export const landOf = ({
  gardens,
  map,
}: {
  gardens: readonly unknown[];
  map?: MapId;
}): Land =>
  map !== undefined
    ? chartOf(map).land
    : gardens.length > SMALL.hexes.length
      ? LARGE
      : SMALL;

/** Whether there is ground there, not open sky, nor clouds, nor the edge. */
export const isGround = ({ gardens }: Pick<Board, 'gardens'>, hex: number): boolean => {
  const garden = gardens[hex];
  return garden !== undefined && (garden.kind ?? 'golden') === 'golden';
};

export const isSky = ({ gardens }: Pick<Board, 'gardens'>, hex: number): boolean =>
  gardens[hex]?.kind === 'sky';

/** Whether someone can live at a garden, and the storm go there. */
export const isLived = (board: Board, hex: number): boolean =>
  isGround(board, hex) &&
  (board.map === undefined ||
    !chartOf(board.map).plan.bare ||
    board.gardens[hex]?.number !== null);

/**
 * Which island every place belongs to, on a map: as its plan has it, or else
 * gardens side by side are one.
 */
export function regionsOf(board: Board): (string | null)[] {
  const { map, gardens } = board;
  if (map === undefined) return [];
  const { regions, land } = chartOf(map);
  if (regions !== null) return regions;
  const found: (string | null)[] = gardens.map(() => null);
  gardens.forEach((_, first) => {
    if (found[first] !== null || !isGround(board, first)) return;
    const next = [first];
    for (let hex = next.pop(); hex !== undefined; hex = next.pop()) {
      if (found[hex] !== null) continue;
      found[hex] = `${first}`;
      for (const edge of land.hexes[hex]?.edges ?? [])
        for (const beside of land.edges[edge]?.hexes ?? [])
          if (isGround(board, beside)) next.push(beside);
    }
  });
  return found;
}

const lands = [LARGE, ...(Object.keys(PLANS) as MapId[]).map((map) => chartOf(map).land)];
/** The most hexes and edges any land has. */
export const HEXES = Math.max(...lands.map(({ hexes }) => hexes.length));
export const EDGES = Math.max(...lands.map(({ edges }) => edges.length));
