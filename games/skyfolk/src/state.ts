import {
  createRng,
  type GameOptions,
  type PlayerId,
  type Rng,
  readOptions,
} from '@mh-tabletop/platform';

import { layBoard } from './board';
import { CIRCLE_FROM, DECK, POINTS, SUPPLY, TO_WIN } from './content';
import { firstFlight, firstHomes } from './first-flight';
import { ALL_GOODS, minus, none, only, plus, total } from './goods';
import { growsAt, homesOf, routeHolder } from './island';
import { options } from './options';
import {
  type Board,
  type CardKind,
  type Good,
  type Goods,
  type Happening,
  LANDMARKS,
  type Landmark,
  type SkyfolkState,
} from './types';

/** How many happenings the table remembers: a good many rounds. */
const REMEMBERED = 80;

export const isLandmark = (kind: CardKind): kind is Landmark =>
  (LANDMARKS as readonly CardKind[]).includes(kind);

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
  const all: Goods = [SUPPLY, SUPPLY, SUPPLY, SUPPLY, SUPPLY];
  return minus(all, out);
}

export const landmarksOf = (s: Pick<SkyfolkState, 'cards'>, p: PlayerId): Landmark[] =>
  (s.cards[p] ?? []).map((card) => card.kind).filter(isLandmark);

/** The points everyone can count. */
export const openPoints = (
  s: Pick<SkyfolkState, 'bridges' | 'homes' | 'route' | 'circle'>,
  p: PlayerId,
): number =>
  homesOf(s, p, false).length * POINTS.cottage +
  homesOf(s, p, true).length * POINTS.windmill +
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

/** Dice for the first turn: only those who tie for the highest throw again. */
function throwForFirst(s: SkyfolkState): PlayerId {
  const rng = chance(s, 'first');
  const rounds: Record<PlayerId, [number, number]>[] = [];
  let left = s.players;
  while (left.length > 1) {
    const round = Object.fromEntries(
      left.map((p) => [p, [1 + rng.int(6), 1 + rng.int(6)] as [number, number]]),
    );
    const sum = (p: PlayerId) => (round[p]?.[0] ?? 0) + (round[p]?.[1] ?? 0);
    const highest = Math.max(...left.map(sum));
    left = left.filter((p) => sum(p) === highest);
    rounds.push(round);
  }
  const by = left[0] ?? '';
  tell(s, { type: 'first', rounds, by });
  return by;
}

/** One of each good that grows around a cottage. */
export function bringGoods(s: SkyfolkState, to: PlayerId, corner: number): void {
  const goods = growsAt(s, corner).reduce<Goods>((sum, g) => plus(sum, only(g)), none());
  s.hands[to] = plus(handOf(s, to), goods);
  if (total(goods) > 0) tell(s, { type: 'goods', to, goods });
}

export function startTurn(s: SkyfolkState, p: PlayerId): void {
  s.turn = p;
  s.turns += 1;
  s.rolled = false;
  s.carded = false;
  s.step = { kind: 'roll' };
  silence(s);
  tell(s, { type: 'turn', by: p });
}

function lay(s: SkyfolkState, board: Board): void {
  s.board = board;
  s.storm = board.gardens.findIndex((g) => g.good === null);
}

/** Lays an island to look at, by the choice of the host. */
export function layIsland(s: SkyfolkState, balanced: boolean): void {
  lay(s, layBoard(createRng(`${s.seed}:island-${s.laid}`), balanced));
  s.laid += 1;
  tell(s, { type: 'laid' });
}

/** Everyone has seen the island: who goes first? */
export function beginPlacing(s: SkyfolkState): void {
  s.turn = throwForFirst(s);
  s.step = { kind: 'cottage', placed: 0 };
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

/** Ends the game once whoever's turn it is has the points. */
export function findWinner(s: SkyfolkState): void {
  if (s.turns > 0 && s.step.kind !== 'over' && pointsOf(s, s.turn) >= TO_WIN) {
    s.step = { kind: 'over', winner: s.turn };
    silence(s);
    tell(s, { type: 'won', by: s.turn });
  }
}

/** A copy to change: its parts are replaced, never written into any deeper. */
export const draft = (s: SkyfolkState): SkyfolkState => ({
  ...s,
  bridges: { ...s.bridges },
  homes: { ...s.homes },
  hands: { ...s.hands },
  cards: { ...s.cards },
  deck: [...s.deck],
  callers: { ...s.callers },
  talk: { ...s.talk, answers: { ...s.talk.answers } },
});

export function create(
  players: readonly PlayerId[],
  seed: string,
  given: GameOptions,
  host: PlayerId | undefined,
): SkyfolkState {
  const { board } = readOptions(options, given);
  const each = <T>(what: () => T): Record<PlayerId, T> =>
    Object.fromEntries(players.map((p) => [p, what()]));
  const s: SkyfolkState = {
    seed,
    players: [...players],
    host: players.find((p) => p === host) ?? players[0] ?? '',
    balanced: board === 'balanced',
    board: firstFlight,
    laid: 0,
    bridges: {},
    homes: {},
    storm: 0,
    hands: each(none),
    cards: each(() => []),
    deck: createRng(`${seed}:deck`).shuffle(DECK),
    callers: each(() => 0),
    route: null,
    circle: null,
    turn: players[0] ?? '',
    turns: 0,
    rolled: false,
    carded: false,
    step: { kind: 'board' },
    talk: { offer: null, answers: {} },
    offers: 0,
    happened: [],
    total: 0,
    moves: 0,
  };
  if (board !== 'first') {
    layIsland(s, s.balanced);
    return s;
  }
  lay(s, firstFlight);
  const starts = createRng(`${seed}:starts`).shuffle(firstHomes(players.length));
  players.forEach((p, i) => {
    for (const { cottage, bridge } of starts[i] ?? []) {
      s.homes[cottage] = { by: p, windmill: false };
      s.bridges[bridge] = p;
    }
    const second = starts[i]?.[1];
    if (second !== undefined) bringGoods(s, p, second.cottage);
  });
  startTurn(s, throwForFirst(s));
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
