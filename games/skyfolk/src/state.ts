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
  KITES,
  NOBODY,
  POINTS,
  TO_WIN,
} from './content';
import { firstFlight } from './first-flight';
import { ALL_GOODS, minus, none, only, plus, total } from './goods';
import {
  cloudsAt,
  growsAt,
  homesOf,
  islandsAt,
  moorings,
  reachesHome,
  routeHolder,
} from './island';
import { chartOf, isMixed, mapFor, planOf } from './maps';
import { options } from './options';
import { takeCrews } from './raids';
import type {
  AfterGolden,
  Board,
  CardKind,
  Good,
  Goods,
  Happening,
  Landmark,
  MapId,
  Rising,
  SkyfolkState,
  Wonder,
} from './types';
import { levelOf, STEPS } from './wonders';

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
  s: Pick<SkyfolkState, 'homes' | 'route' | 'circle' | 'prizes' | 'lanterns' | 'kites'>,
  p: PlayerId,
): number =>
  homesOf(s, p, false).length * POINTS.cottage +
  homesOf(s, p, true).length * POINTS.windmill +
  shoresOf(s, p).reduce((sum, points) => sum + points, 0) +
  (s.lanterns?.[p] ?? 0) * POINTS.lantern +
  Math.floor((s.kites?.[p] ?? 0) / KITES.point) +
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
    const { plan } = chartOf(map);
    const { board, storm, raider, hidden, gifts, villages } = layMap(
      createRng(`${s.seed}:map-${s.laid}`),
      map,
      s.drawn ? 'first' : s.balanced ? 'balanced' : 'free',
    );
    lay(s, board, storm);
    s.raider = raider;
    const { cards } = s.hidden ?? {};
    s.hidden = hidden;
    if (gifts !== undefined && plan.lost !== undefined) {
      s.gifts = gifts;
      // They stay the same however often it is laid.
      s.hidden.cards = cards ?? s.deck.splice(-plan.lost.cards.length);
    }
    if (villages !== undefined) s.villages = villages;
    const storms =
      plan.choice && !s.drawn
        ? board.gardens.flatMap(({ number }, hex) => (number === 12 ? [hex] : []))
        : null;
    s.step = {
      kind: 'board',
      ...(isMixed(map, s.drawn ?? false) ? {} : { fixed: true }),
      ...(storms === null ? {} : { storms }),
    };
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
  if (planOf(s.board.map)?.routeless) return;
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

/** Lets someone place a harbour they found, as long as they have one and a place for it. */
export function askToMoor(s: SkyfolkState, p: PlayerId): void {
  const { step } = s;
  if ((s.kept?.[p] ?? []).length === 0 || moorings(s, p).length === 0) return;
  if (step.kind === 'act' || step.kind === 'bridges' || step.kind === 'roll')
    s.step = { kind: 'moor', next: step };
}

/** An airship gets to this edge, and takes what lies there. */
export function take(s: SkyfolkState, p: PlayerId, edge: number): void {
  const { [edge]: gift, ...gifts } = s.gifts ?? {};
  if (gift === undefined) return;
  s.gifts = gifts;
  tell(s, { type: 'took', by: p, at: edge, gift });
  switch (gift.kind) {
    case 'lantern':
      s.lanterns = { ...s.lanterns, [p]: (s.lanterns?.[p] ?? 0) + 1 };
      return;
    case 'card': {
      const cards = [...(s.hidden?.cards ?? [])];
      const kind = cards.pop();
      if (s.hidden === undefined || kind === undefined)
        throw new Error('no card lies there');
      s.hidden = { ...s.hidden, cards };
      s.cards[p] = [...(s.cards[p] ?? []), { kind, turn: s.turns }];
      return;
    }
    case 'harbour':
      s.kept = { ...s.kept, [p]: [...(s.kept?.[p] ?? []), gift.good] };
      askToMoor(s, p);
  }
}

/** So many more kites for someone. */
export const giveKites = (s: SkyfolkState, p: PlayerId, count: number): void => {
  s.kites = { ...s.kites, [p]: (s.kites?.[p] ?? 0) + count };
};

/** Someone's lines grew: each village they reach now gives a kite, if it has any. */
export function meetVillages(s: SkyfolkState, p: PlayerId): void {
  for (const at of Object.keys(s.villages ?? {}).map(Number)) {
    const village = s.villages?.[at];
    if (village === undefined || village.with.includes(p) || !reachesHome(s, p, at))
      continue;
    const kite = village.left > 0;
    s.villages = {
      ...s.villages,
      [at]: {
        ...village,
        left: village.left - (kite ? 1 : 0),
        with: [...village.with, p],
      },
    };
    if (kite) giveKites(s, p, 1);
    tell(s, { type: 'village', by: p, at, kite });
  }
}

/**
 * What the villages with this number bring: a kite for everyone they know, with spare
 * ones where a village has too few. When there are too few of those, nobody gets any.
 */
export function flyKites(s: SkyfolkState, number: number): void {
  const giving = Object.entries(s.villages ?? {}).flatMap(([at, village]) =>
    village.number === number && village.left > 0 && village.with.length > 0
      ? [
          {
            at: Number(at),
            village,
            spare: Math.max(0, village.with.length - village.left),
          },
        ]
      : [],
  );
  if (giving.length === 0) return;
  const { spare = 0 } = s;
  const enough = giving.reduce((sum, village) => sum + village.spare, 0) <= spare;
  const from = giving.filter((village) => enough || village.spare === 0);
  for (const { at, village, spare } of from) {
    s.villages = {
      ...s.villages,
      [at]: { ...village, left: village.left - village.with.length + spare },
    };
    s.spare = (s.spare ?? 0) - spare;
    for (const p of village.with) giveKites(s, p, 1);
  }
  tell(s, {
    type: 'kites',
    from: from.map(({ at, village, spare }) => ({ at, to: village.with, spare })),
    short: giving.flatMap((village) => (from.includes(village) ? [] : [village.at])),
  });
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

/** Whether someone has won by themselves: some maps ask for more than the points. */
function hasWon(s: SkyfolkState, p: PlayerId): boolean {
  const level = levelOf(s, p);
  if (level >= STEPS) return true;
  if (pointsOf(s, p) < goalOf(s) || (s.roosts?.[p]?.lairs ?? 0) > 0) return false;
  return (
    s.wonders === undefined || s.players.every((q) => q === p || levelOf(s, q) < level)
  );
}

/**
 * Ends the game once whoever's turn it is has the points, or once too few villages have
 * kites left: then those with the most points win, and of them those with the most kites.
 */
export function findWinner(s: SkyfolkState): void {
  if (s.step.kind === 'over') return;
  if (hasWon(s, s.turn)) {
    s.step = { kind: 'over', winner: s.turn };
    silence(s);
    tell(s, { type: 'won', by: s.turn });
    return;
  }
  if (s.villages === undefined) return;
  const flying = Object.values(s.villages).filter(({ left }) => left > 0);
  if (flying.length > KITES.last) return;
  const most = (among: readonly PlayerId[], of: (p: PlayerId) => number) => {
    const top = Math.max(...among.map(of));
    return among.filter((p) => of(p) === top);
  };
  const winners = most(
    most(s.players, (p) => pointsOf(s, p)),
    (p) => s.kites?.[p] ?? 0,
  );
  const [winner = s.turn] = winners;
  const how = { ...(winners.length > 1 ? { winners } : {}), last: true } as const;
  s.step = { kind: 'over', winner, ...how };
  silence(s);
  tell(s, { type: 'won', by: winner, ...how });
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

/** The cards of a game: where raiders hold the homes, a landmark is one more card against them. */
function deckFor(players: number, map: MapId | null): readonly CardKind[] {
  const { deck } = boxFor(players);
  if (map === null || planOf(map)?.raids === undefined) return deck;
  return players === 3
    ? deck.filter((kind) => !isLandmark(kind))
    : deck.map((kind) => (isLandmark(kind) ? 'stormcaller' : kind));
}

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
    deck: createRng(`${seed}:deck`).shuffle(deckFor(players.length, map)),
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
    if (s.gifts !== undefined) {
      s.lanterns = each(() => 0);
      s.kept = each(() => []);
    }
    if (s.villages !== undefined) {
      s.kites = each(() => 0);
      s.spare = KITES.spare;
    }
    takeCrews(s, createRng(`${seed}:crews`).shuffle(players));
    const sites = planOf(s.board.map)?.wonders?.sites;
    if (sites !== undefined) {
      const all = Object.keys(sites) as Wonder[];
      s.wonders = Object.fromEntries(
        all.map((wonder): [Wonder, Rising] => [wonder, { by: null, level: 0 }]),
      );
    }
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
