import {
  createRng,
  type GameOptions,
  type PlayerId,
  type Rng,
  readOptions,
} from '@mh-tabletop/platform';

import { layBoard, layMap } from './board';
import {
  boxFor,
  CIRCLE_FROM,
  isLandmark,
  isLarge,
  NOBODY,
  POINTS,
  TO_WIN,
} from './content';
import { firstFlight } from './first-flight';
import { ALL_GOODS, minus, none, only, plus, total } from './goods';
import { cloudsAt, growsAt, homesOf, islandsAt, routeHolder } from './island';
import { chartOf, isMixed, mapFor } from './maps';
import { options } from './options';
import type {
  AfterGolden,
  Board,
  Good,
  Goods,
  Happening,
  Landmark,
  SkyfolkState,
} from './types';

/** How many happenings the table remembers: a good many rounds. */
const REMEMBERED = 80;

/** Chance for one thing that happens, the same whenever the game is played again. */
export const chance = (s: Pick<SkyfolkState, 'seed' | 'moves'>, what: string): Rng =>
  createRng(`${s.seed}:${what}-${s.moves}`);

export const nextAfter = (s: Pick<SkyfolkState, 'players'>, p: PlayerId, by = 1) =>
  s.players[(s.players.indexOf(p) + by) % s.players.length] ?? p;

export const handOf = (s: Pick<SkyfolkState, 'hands'>, p: PlayerId): Goods =>
  s.hands[p] ?? none();

/** What the supply has left of each good. */
export function supplyOf(s: Pick<SkyfolkState, 'hands'>): Goods {
  const out = Object.values(s.hands).reduce(plus, none());
  const { supply } = boxFor(Object.keys(s.hands).length);
  const all: Goods = [supply, supply, supply, supply, supply];
  return minus(all, out);
}

export const landmarksOf = (s: Pick<SkyfolkState, 'cards'>, p: PlayerId): Landmark[] =>
  (s.cards[p] ?? []).map((card) => card.kind).filter(isLandmark);

/** What each of someone's homes on other islands brought. */
export const shoresOf = (
  { homes, prizes = {} }: Pick<SkyfolkState, 'homes' | 'prizes'>,
  p: PlayerId,
): number[] =>
  Object.entries(prizes).flatMap(([at, points]) =>
    homes[Number(at)]?.by === p ? [points] : [],
  );

/** The points it takes to win. */
export const goalOf = ({ board: { map } }: Pick<SkyfolkState, 'board'>): number =>
  map === undefined ? TO_WIN : chartOf(map).plan.goal;

/** The points everyone can count. */
export const openPoints = (
  s: Pick<SkyfolkState, 'homes' | 'route' | 'circle' | 'prizes'>,
  p: PlayerId,
): number =>
  homesOf(s, p, false).length * POINTS.cottage +
  homesOf(s, p, true).length * POINTS.windmill +
  shoresOf(s, p).reduce((sum, points) => sum + points, 0) +
  (s.route === p ? POINTS.route : 0) +
  (s.circle === p ? POINTS.circle : 0);

export const pointsOf = (s: SkyfolkState, p: PlayerId): number =>
  openPoints(s, p) + landmarksOf(s, p).length * POINTS.landmark;

export function tell(s: SkyfolkState, ...what: Happening[]): void {
  s.happened = [...s.happened, ...what].slice(-REMEMBERED);
  s.total += what.length;
}

/** Nobody has said anything about trading. */
export const silence = (s: SkyfolkState): void => {
  s.talk = { offer: null, answers: {} };
};

/** Everyone among them throws for the first turn. */
export function askForFirst(s: SkyfolkState, among: PlayerId[], round = 0): void {
  s.step = { kind: 'first', round, among, thrown: {} };
}

export const throwDice = (s: SkyfolkState): [number, number] => {
  const rng = chance(s, 'dice');
  return [1 + rng.int(6), 1 + rng.int(6)];
};

/** One of each good that grows around a cottage. */
export function bringGoods(s: SkyfolkState, to: PlayerId, corner: number): void {
  const goods = growsAt(s, corner).reduce<Goods>((sum, g) => plus(sum, only(g)), none());
  s.hands[to] = plus(handOf(s, to), goods);
  if (total(goods) > 0) tell(s, { type: 'goods', to, goods });
}

/** Someone's turn; the `second` of a pair acts without dice, on what they have. */
export function startTurn(s: SkyfolkState, p: PlayerId, second = false): void {
  s.turn = p;
  s.turns += 1;
  s.second = second;
  s.rolled = second;
  s.carded = false;
  s.fleet = { built: [], moved: false };
  s.step = { kind: second ? 'act' : 'roll' };
  silence(s);
  tell(s, { type: 'turn', by: p, second });
}

/** Puts an island in place, with the storm where it begins or over a Hollow Isle. */
function lay(s: SkyfolkState, board: Board, storm: number | null = null): void {
  s.board = board;
  if (storm !== null) {
    s.storm = storm;
    return;
  }
  const hollow = board.gardens.flatMap(({ good, kind }, hex) =>
    good === null && kind === undefined ? [hex] : [],
  );
  s.storm = hollow[createRng(`${s.seed}:hollow-${s.laid}`).int(hollow.length)] ?? 0;
}

/** Lays an island to look at, by the choice of the host. */
export function layIsland(s: SkyfolkState): void {
  const { map } = s.board;
  if (map !== undefined) {
    const { board, storm, raider, hidden } = layMap(
      createRng(`${s.seed}:map-${s.laid}`),
      map,
      s.drawn ? 'first' : s.balanced ? 'balanced' : 'free',
    );
    lay(s, board, storm);
    s.raider = raider;
    s.hidden = hidden;
    s.step = isMixed(map, s.drawn ?? false)
      ? { kind: 'board' }
      : { kind: 'board', fixed: true };
  } else
    lay(
      s,
      layBoard(createRng(`${s.seed}:island-${s.laid}`), s.balanced, s.players.length),
    );
  s.laid += 1;
  tell(s, { type: 'laid' });
}

/** Something was built, so the longest route may belong to someone else, or to nobody. */
export function findRoute(s: SkyfolkState): void {
  const route = routeHolder(s, s.players, s.route);
  if (route === s.route) return;
  s.route = route;
  tell(s, { type: 'route', to: route });
}

/** The storm circle goes to whoever has played the most Stormcallers, once there are enough. */
export function findCircle(s: SkyfolkState): void {
  const callers = s.callers[s.turn] ?? 0;
  const most = s.circle === null ? CIRCLE_FROM - 1 : (s.callers[s.circle] ?? 0);
  if (callers <= most || s.circle === s.turn) return;
  s.circle = s.turn;
  tell(s, { type: 'circle', to: s.turn });
}

/** The first home on an island where someone did not begin is worth more. */
export function reach(
  s: SkyfolkState,
  p: PlayerId,
  corner: number,
  begins = false,
): void {
  const { map } = s.board;
  if (map === undefined) return;
  const known = s.known?.[p] ?? [];
  const news = islandsAt(s, corner).filter((island) => !known.includes(island));
  if (news.length === 0) return;
  s.known = { ...s.known, [p]: [...known, ...news] };
  const points = begins ? 0 : news.length * chartOf(map).plan.prize;
  if (points === 0) return;
  s.prizes = { ...s.prizes, [corner]: points };
  tell(s, { type: 'shore', by: p, at: corner, points });
}

/** Asks everyone at once what they take from the golden gardens. */
export function askForGolden(
  s: SkyfolkState,
  owes: Record<PlayerId, number>,
  number: number | null,
  next: AfterGolden,
): void {
  s.picks = {};
  s.step = { kind: 'golden', owes, number, next };
}

/**
 * Opens the clouds that a bridge or an airship looks into. What grows there gives
 * one good to whoever found it. How many of those they may choose, at golden gardens.
 */
export function explore(s: SkyfolkState, p: PlayerId, edge: number): number {
  let golden = 0;
  for (const hex of cloudsAt(s, edge)) {
    const places = [...(s.hidden?.places ?? [])];
    const numbers = [...(s.hidden?.numbers ?? [])];
    const under = places.pop();
    if (under === undefined) throw new Error('nothing is left behind the clouds');
    // A Hollow Isle and the open sky have no number.
    const grows = under.good !== null || under.kind === 'golden';
    const garden = grows ? { ...under, number: numbers.pop() ?? null } : under;
    s.hidden = { places, numbers };
    s.board = { ...s.board, gardens: s.board.gardens.with(hex, garden) };
    tell(s, { type: 'found', by: p, at: hex, garden });
    if (garden.kind === 'golden') golden++;
    else if (garden.good !== null && supplyOf(s)[garden.good] > 0) {
      const goods = only(garden.good);
      s.hands[p] = plus(handOf(s, p), goods);
      tell(s, { type: 'goods', to: p, goods, found: true });
    }
  }
  return golden;
}

/** Someone alone chooses from golden gardens, and then the game goes on. */
export function askFinder(s: SkyfolkState, p: PlayerId, count: number): void {
  const { step } = s;
  const owed = Math.min(count, total(supplyOf(s)));
  if (owed === 0) return;
  if (
    step.kind === 'act' ||
    step.kind === 'bridges' ||
    step.kind === 'cottage' ||
    step.kind === 'bridge' ||
    step.kind === 'roll'
  )
    askForGolden(s, { [p]: owed }, null, step);
}

/** Ends the game once whoever's turn it is has the points. */
export function findWinner(s: SkyfolkState): void {
  if (s.step.kind !== 'over' && pointsOf(s, s.turn) >= goalOf(s)) {
    s.step = { kind: 'over', winner: s.turn };
    silence(s);
    tell(s, { type: 'won', by: s.turn });
  }
}

/** What was told since the latest move began. */
export const latest = ({ happened, total, before }: SkyfolkState): Happening[] =>
  total === before ? [] : happened.slice(before - total);

/** A copy to change: its parts are replaced, never written into any deeper. */
export const draft = (s: SkyfolkState): SkyfolkState => ({
  ...s,
  bridges: { ...s.bridges },
  homes: { ...s.homes },
  hands: { ...s.hands },
  cards: { ...s.cards },
  deck: [...s.deck],
  callers: { ...s.callers },
  ...(s.airships === undefined ? {} : { airships: { ...s.airships } }),
  talk: { ...s.talk, answers: { ...s.talk.answers } },
});

export function create(
  players: readonly PlayerId[],
  seed: string,
  given: GameOptions,
  host: PlayerId | undefined,
): SkyfolkState {
  const { board, map: chart } = readOptions(options, given);
  const map = chart === 'none' ? null : mapFor(chart, players.length);
  const first = firstFlight(players.length);
  const each = <T>(what: () => T): Record<PlayerId, T> =>
    Object.fromEntries(players.map((p) => [p, what()]));
  const s: SkyfolkState = {
    seed,
    players: [...players],
    host: players.find((p) => p === host) ?? players[0] ?? '',
    balanced: board === 'balanced',
    ...(board === 'first' && map !== null ? { drawn: true } : {}),
    board: map === null ? first.board : { gardens: [], harbours: [], map },
    laid: 0,
    bridges: {},
    homes: {},
    storm: 0,
    hands: each(none),
    cards: each(() => []),
    deck: createRng(`${seed}:deck`).shuffle(boxFor(players.length).deck),
    callers: each(() => 0),
    route: null,
    circle: null,
    turn: players[0] ?? '',
    turns: 0,
    second: false,
    rolled: false,
    carded: false,
    step: { kind: 'board' },
    talk: { offer: null, answers: {} },
    offers: 0,
    happened: [],
    total: 0,
    before: 0,
    shows: 0,
    moves: 0,
  };
  if (board !== 'first' || map !== null) {
    layIsland(s);
    return s;
  }
  lay(s, first.board);
  // Where five play on the island for six, the places of the sixth are drawn too.
  const places = isLarge(players.length)
    ? first.homes
    : first.homes.slice(0, players.length);
  const starts = createRng(`${seed}:starts`).shuffle(places);
  players.forEach((p, i) => {
    for (const { cottage, bridge } of starts[i] ?? []) {
      s.homes[cottage] = { by: p, windmill: false };
      s.bridges[bridge] = p;
    }
    const second = starts[i]?.[1];
    if (second !== undefined) bringGoods(s, p, second.cottage);
  });
  // The colour nobody plays then still has its homes.
  for (const { cottage } of starts.slice(players.length).flat())
    s.homes[cottage] = { by: NOBODY, windmill: false };
  askForFirst(s, s.players);
  return s;
}

/** A card off the top of someone's shuffled hand. */
export function randomGood(rng: Rng, hand: Goods): Good | null {
  if (total(hand) === 0) return null;
  let n = rng.int(total(hand));
  for (const good of ALL_GOODS) {
    n -= hand[good];
    if (n < 0) return good;
  }
  return null;
}
