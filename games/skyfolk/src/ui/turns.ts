/** What you may do now, read off the view. */
import type { PlayerId } from '@mh-tabletop/platform';

import { boxFor, COST, dots, isLarge, KITES, partnerOf } from '../content';
import { sideOf } from '../content/people';
import {
  CLOUDS,
  capital,
  GARDEN_NAMES,
  GOLDEN,
  HOLLOW,
  looks,
  type NameOf,
  names,
  OPEN_SKY,
  PIECE_NAMES,
  type Sky,
  says,
  tips,
} from '../content/words';
import { ALL_GOODS, none, only, plus, total } from '../goods';
import {
  canRaid,
  cloudsAt,
  firstCorners,
  fleetsAt,
  freeEdgesAt,
  growsAt,
  harbourPlaces,
  homesOf,
  isFree,
  islandsAt,
  longestRoute,
  moorings,
  movable,
  neighbours,
  piecesLeft,
  placesFor,
  placesToSail,
  reachesHome,
} from '../island';
import { cornerOf, edgeOf } from '../land';
import { canAttack, nextOnLine, stillToFly } from '../lines';
import {
  chartOf,
  cornerAt,
  isLived,
  isSky,
  landOf,
  placeOf,
  planOf,
  roundsOf,
} from '../maps';
import {
  type Good,
  type Goods,
  type Piece,
  type SkyfolkView,
  type Step,
  WONDERS,
  type Wonder,
} from '../types';
import { claimable, levelOf, STEP_COST, STEPS, wonderOf } from '../wonders';
import { pointsSeen, type Shown } from './staging';
import type { Choice, Sight } from './world/world';

/** What you chose to do: build something, move an airship, send one of the two that rob, or attack. */
export type Tool = Piece | 'sail' | 'storm' | 'raider' | 'attack';

/** Who has yet to throw for the first turn. */
export const toThrow = ({
  among,
  thrown,
}: Pick<Extract<Step, { kind: 'first' }>, 'thrown'> & { among: readonly PlayerId[] }) =>
  among.filter((id) => thrown[id] === undefined);

/** Whether the table waits for you. */
export function isAsked({ you, turn, host, step }: SkyfolkView): boolean {
  if (you === null) return false;
  switch (step.kind) {
    case 'over':
      return false;
    case 'board':
      return you === host;
    case 'first':
      return toThrow(step).includes(you);
    case 'discard':
    case 'golden':
      return step.owes[you] !== undefined;
    default:
      return turn === you;
  }
}

/** What you still lack to build something. */
export function missing(view: Pick<SkyfolkView, 'hand'>, what: Piece | 'card'): Goods {
  const lacks = none();
  for (const good of ALL_GOODS)
    lacks[good] = Math.max(0, COST[what][good] - (view.hand?.[good] ?? 0));
  return lacks;
}

/** Why you can't build something in your turn, or `null` when you can. */
export function whyNot(view: SkyfolkView, what: Piece | 'card'): string | null {
  const { you } = view;
  if (you === null || view.step.kind !== 'act') return says.rollFirst;
  if (what === 'card') {
    if (view.deck === 0) return says.noCards(boxFor(view.players.length).deck.length);
  } else if (piecesLeft(view, you, what) === 0) return says.noPieces(what);
  const lacks = missing(view, what);
  if (total(lacks) > 0) return says.needs(what, lacks);
  if (what !== 'card' && placesFor(view, you, what).length === 0)
    return says.noPlace(what, view.board.map !== undefined);
  return null;
}

/** What the cards do on this map. */
export const skyOf = ({ board, roosts }: SkyfolkView): Sky => ({
  flies: board.map !== undefined,
  raider: (planOf(board.map)?.raider ?? null) !== null,
  raided: roosts !== undefined,
});

/** Whether one of your airships may fly somewhere else now. */
export const canSail = (view: SkyfolkView): boolean =>
  view.you !== null &&
  view.step.kind === 'act' &&
  !view.fleet.moved &&
  movable(view, view.you, view.fleet.built).length > 0;

/** Whether you may attack the raiders at your lost home now. */
export const mayAttack = (view: SkyfolkView): boolean =>
  view.you !== null && view.step.kind === 'act' && canAttack(view, view.you);

/** The wonders that you may choose from now. */
export const toClaim = (view: SkyfolkView): Wonder[] =>
  view.you !== null && view.turn === view.you && view.step.kind === 'act'
    ? claimable(view, view.you, pointsSeen({ ...view, over: false }, view.you, view.you))
    : [];

/** What you still lack for the next step of your wonder; `null` when it isn't yours to build now. */
export function lacksForStep(view: SkyfolkView): Goods | null {
  const { you, hand } = view;
  if (you === null || view.turn !== you || view.step.kind !== 'act') return null;
  const wonder = wonderOf(view, you);
  if (wonder === null || levelOf(view, you) >= STEPS) return null;
  return STEP_COST[wonder].map((n, good) =>
    Math.max(0, n - (hand?.[good] ?? 0)),
  ) as Goods;
}

/** Whether there is something to do at the wonders. */
export function canBuildWonder(view: SkyfolkView): boolean {
  const lacks = lacksForStep(view);
  return toClaim(view).length > 0 || (lacks !== null && total(lacks) === 0);
}

/** Where a free bridge or a free airship may go now. */
const linksOf = (view: SkyfolkView, you: PlayerId, what: 'bridge' | 'airship') =>
  view.step.kind === 'bridge'
    ? freeEdgesAt(view, view.step.from, view.turn, what)
    : placesFor(view, you, what);

/** The other of the two that you could place for free as well. */
export function otherLink(
  view: SkyfolkView,
  what: Choice['what'],
): 'bridge' | 'airship' | null {
  const { you, step } = view;
  if (you === null || (step.kind !== 'bridge' && step.kind !== 'bridges')) return null;
  const other = what === 'airship' ? 'bridge' : 'airship';
  return linksOf(view, you, other).length > 0 ? other : null;
}

/** Whether the host may have the storm begin somewhere else. */
export const canStart = ({ step }: SkyfolkView): boolean =>
  step.kind === 'board' && (step.storms?.length ?? 0) > 1;

/** The next of the harbours that you found and could place now instead, round and round. */
export function otherHarbour(
  { you, step, kept }: SkyfolkView,
  good: Good | null,
): Good | null | undefined {
  if (you === null || step.kind !== 'moor') return undefined;
  const all = [...new Set(kept?.[you])];
  return all.length < 2 ? undefined : all[(all.indexOf(good) + 1) % all.length];
}

/** What you may take from someone. */
export function lootOf(
  { step, holds }: SkyfolkView,
  from: PlayerId,
): ('good' | 'kite')[] {
  if (step.kind !== 'steal' || !step.from.includes(from)) return [];
  return [
    ...((holds[from]?.goods ?? 0) > 0 ? (['good'] as const) : []),
    ...(step.kites?.includes(from) ? (['kite'] as const) : []),
  ];
}

/** The places you choose from now: those the game asks for, or those for `tool`. */
export function choiceOf(
  view: SkyfolkView,
  tool: Tool | null,
  /** The airship that you picked to move. */
  from: number | null = null,
  /** What the harbour trades that you picked, of several you found. */
  trades: Good | null | undefined = undefined,
): Choice | null {
  const { you, step, storm, raider, board } = view;
  if (you === null || !isAsked(view)) return null;
  const shared = { first: false, side: sideOf(view.players, you) };
  const hexes = (is: (hex: number) => boolean) => [...board.gardens.keys()].filter(is);
  switch (step.kind) {
    case 'board':
      if (tool !== 'storm' || !canStart(view)) return null;
      return {
        ...shared,
        what: 'storm',
        places: (step.storms ?? []).filter((hex) => hex !== storm),
      };
    case 'moor': {
      const kept = view.kept?.[you] ?? [];
      const good = trades !== undefined && kept.includes(trades) ? trades : kept[0];
      if (good === undefined) return null;
      return { ...shared, what: 'harbour', places: moorings(view, you), good };
    }
    case 'harbour':
      return {
        ...shared,
        what: 'harbour',
        places: harbourPlaces(view),
        good: step.good,
      };
    case 'cottage':
      return { ...shared, what: 'cottage', places: firstCorners(view), first: true };
    case 'bridge':
    case 'bridges': {
      const wish = tool === 'airship' ? 'airship' : 'bridge';
      const what =
        linksOf(view, you, wish).length > 0 ? wish : (otherLink(view, wish) ?? wish);
      const places = linksOf(view, you, what);
      return { ...shared, what, places, first: step.kind === 'bridge' };
    }
    case 'storm':
      if (tool === 'raider')
        return {
          ...shared,
          what: 'raider',
          places: hexes((hex) => hex !== raider && isSky(board, hex)),
        };
      // With a raider about, you say first which of them it is.
      if (canRaid(view, you) && tool !== 'storm') return null;
      return {
        ...shared,
        what: 'storm',
        places: hexes((hex) => hex !== storm && isLived(board, hex)),
      };
    case 'act':
      if (tool === 'sail') {
        if (!canSail(view)) return null;
        return from === null
          ? {
              ...shared,
              what: 'airship',
              places: movable(view, you, view.fleet.built),
              picks: true,
            }
          : { ...shared, what: 'airship', places: placesToSail(view, you, from), from };
      }
      if (tool === null || tool === 'storm' || tool === 'raider' || tool === 'attack')
        return null;
      if (whyNot(view, tool) !== null) return null;
      return { ...shared, what: tool, places: placesFor(view, you, tool) };
    default:
      return null;
  }
}

export const gardenName = ({ board }: SkyfolkView, hex: number): string => {
  const garden = board.gardens[hex];
  if (garden?.kind === 'sky' || garden?.kind === 'edge') return OPEN_SKY;
  if (garden?.kind === 'clouds') return CLOUDS;
  if (garden?.kind === 'golden')
    return garden.number === null ? GOLDEN : `${GOLDEN} ${garden.number}`;
  if (garden === undefined || garden.good === null) return HOLLOW;
  const name = `the ${GARDEN_NAMES[garden.good]}`;
  return garden.number === null ? name : `${name} ${garden.number}`;
};

/** What grows in some gardens, and on which numbers. */
const growingIn = ({ board, storm }: SkyfolkView, hexes: readonly number[]): string =>
  hexes
    .flatMap((hex) => {
      const { good = null, number = null, kind } = board.gardens[hex] ?? {};
      const what = kind === 'golden' ? kind : good;
      return what === null || number === null
        ? []
        : [tips.on(what, number, hex === storm)];
    })
    .join(', ');
const growing = (view: SkyfolkView, corner: number): string =>
  growingIn(view, cornerOf(landOf(view.board), corner).hexes);

/** How many of the 36 rolls pay something at a corner. */
function rollsAt({ board, storm }: SkyfolkView, corner: number): number {
  const numbers = new Set(
    cornerOf(landOf(board), corner).hexes.map((hex) =>
      hex === storm ? null : (board.gardens[hex]?.number ?? null),
    ),
  );
  return [...numbers].reduce<number>((sum, number) => sum + dots(number), 0);
}

/** The points that a home there brings besides its own, on an island where you have none. */
function prizeAt(view: SkyfolkView, you: PlayerId, corner: number): number {
  const { map } = view.board;
  if (map === undefined || view.step.kind === 'cottage') return 0;
  const homes = [...homesOf(view, you, false), ...homesOf(view, you, true)];
  const known = new Set(homes.flatMap((home) => islandsAt(view, home)));
  const news = islandsAt(view, corner).filter((island) => !known.has(island));
  return news.length * chartOf(map).plan.prize;
}

/** How many times it has gone round before the first turn. */
const roundOf = ({ step, players }: SkyfolkView): number =>
  step.kind === 'cottage' ? Math.floor(step.placed / players.length) : 0;

function linkTip(
  view: SkyfolkView,
  you: PlayerId,
  { what, from }: Pick<Choice, 'what' | 'from'>,
  at: number,
): [string, string] {
  const extend = what === 'airship' ? tips.flies : tips.extends;
  const clouds = cloudsAt(view, at).length > 0;
  if (view.step.kind === 'bridge') {
    const start = view.step.from;
    const land = landOf(view.board);
    const [a, b] = edgeOf(land, at).ends;
    const far = cornerOf(land, a === start ? b : a)
      .next.filter((corner) => corner !== start && isFree(view, corner))
      .sort((x, y) => rollsAt(view, y) - rollsAt(view, x));
    const [best] = far;
    return [
      clouds ? tips.clouds : extend,
      best === undefined ? tips.noEnd : tips.leads(growing(view, best)),
    ];
  }
  const { [from ?? -1]: _, ...airships } = view.airships ?? {};
  const before = { ...view, airships };
  const after =
    what === 'airship'
      ? { ...view, airships: { ...airships, [at]: you } }
      : { ...view, bridges: { ...view.bridges, [at]: you } };
  const known = new Set(placesFor(before, you, 'cottage'));
  const news = placesFor(after, you, 'cottage').filter((corner) => !known.has(corner));
  const shore = news.some((corner) => prizeAt(view, you, corner) > 0);
  const { map } = view.board;
  const route =
    map !== undefined && chartOf(map).plan.routeless
      ? tips.noRoute
      : tips.route(longestRoute(view, you).length, longestRoute(after, you).length);
  if (what === 'airship') {
    // On the way to a lost home.
    if (nextOnLine(before, you).includes(at)) {
      const left = stillToFly(after, you);
      if (left !== null)
        return left === 0 ? [tips.there, tips.attack] : [tips.west, tips.left(left)];
    }
    const gift = view.gifts?.[at];
    if (gift !== undefined) return [tips.finds(gift), route];
    const reached = edgeOf(landOf(view.board), at).ends.flatMap((corner) => {
      const village = view.villages?.[corner];
      return village === undefined ||
        village.with.includes(you) ||
        !reachesHome(after, you, corner)
        ? []
        : [village];
    });
    const [village] = reached;
    if (village !== undefined) return [tips.reaches(village), tips.brings(village)];
  }
  return [
    clouds ? tips.clouds : shore ? tips.shore : news.length > 0 ? tips.opens : extend,
    route,
  ];
}

/** About a place you may choose: what it is good for, in a line and a few more words. */
export function tipFor(
  view: SkyfolkView,
  choice: Pick<Choice, 'what' | 'from' | 'good' | 'picks'>,
  at: number,
  nameOf: NameOf,
): { title: string; text: string } {
  const { what } = choice;
  const you = view.you ?? '';
  const land = landOf(view.board);
  if (choice.picks) return { title: tips.move, text: tips.moves };
  switch (what) {
    case 'storm': {
      const there = neighbours(view, at).map(nameOf);
      return {
        title: tips.storm(gardenName(view, at)),
        text: there.length > 0 ? tips.stops(names(there)) : tips.nobody,
      };
    }
    case 'raider': {
      const there = fleetsAt(view, at)
        .filter((id) => id !== you)
        .map(nameOf);
      return {
        title: tips.raider,
        text:
          there.length > 0
            ? tips.robs(names(there), view.kites !== undefined)
            : tips.noFleet,
      };
    }
    case 'harbour':
      return {
        title: tips.harbour(choice.good ?? null),
        text: tips.beside(growingIn(view, edgeOf(land, at).hexes)),
      };
    case 'bridge':
    case 'airship': {
      const [title, text] = linkTip(view, you, choice, at);
      return { title, text };
    }
    case 'windmill':
      return { title: tips.double, text: tips.gives(growing(view, at)) };
    case 'cottage': {
      // On a large island a corner may have two.
      const harbours = view.board.harbours.filter(({ edge }) =>
        edgeOf(land, edge).ends.includes(at),
      );
      const brings =
        view.step.kind === 'cottage' && roundOf(view) === roundsOf(view.board) - 1;
      const goods = growsAt(view, at).reduce<Goods>(
        (sum, g) => plus(sum, only(g)),
        none(),
      );
      const prize = prizeAt(view, you, at);
      return {
        title: prize > 0 ? tips.prize(prize) : tips.pays(rollsAt(view, at)),
        text: [
          tips.gives(growing(view, at)),
          ...harbours.map(({ good }) => tips.harbour(good)),
          ...stoneAt(view, at).map(tips.stone),
          ...(brings ? [tips.start(goods)] : []),
        ].join('. '),
      };
    }
  }
}

/** The wonder that a stone at this corner is for, if one is there. */
export function stoneAt({ board: { map } }: Pick<Shown, 'board'>, at: number): Wonder[] {
  const stones = planOf(map)?.wonders?.stones;
  if (map === undefined || stones === undefined) return [];
  return WONDERS.filter((wonder) =>
    stones[wonder]?.some((side) => cornerAt(map, side) === at),
  );
}

/** Which wonder stands over this hex. */
export function wonderAt({ board: { map } }: Pick<Shown, 'board'>, at: number) {
  const sites = planOf(map)?.wonders?.sites;
  if (map === undefined || sites === undefined) return null;
  return (
    WONDERS.find((wonder) => {
      const site = sites[wonder];
      return site !== undefined && placeOf(map, site) === at;
    }) ?? null
  );
}

/** Everything on the map that explains itself, by what it is. */
export function sightsOf(now: Shown): Record<Sight['what'], number[]> {
  const keys = (all: object | undefined) => Object.keys(all ?? {}).map(Number);
  const { map, gardens } = now.board;
  const stones = planOf(map)?.wonders?.stones ?? {};
  return {
    village: keys(now.villages),
    gift: keys(now.gifts),
    roost: Object.values(now.roosts ?? {}).flatMap(({ at, lairs }) =>
      lairs > 0 ? [at] : [],
    ),
    fleet: now.prowler == null ? [] : [now.prowler],
    stone: Object.values(stones)
      .flat()
      .flatMap((side) => {
        const corner = map === undefined ? -1 : cornerAt(map, side);
        return now.homes[corner] === undefined ? [corner] : [];
      }),
    wonder:
      now.wonders === undefined
        ? []
        : [...gardens.keys()].filter((hex) => wonderAt(now, hex) !== null),
  };
}

/** About something on the map; nothing once it is gone. */
export function lookAt(
  now: Shown & Pick<SkyfolkView, 'you'>,
  { what, at }: Sight,
  nameOf: NameOf,
): { title: string; text: string } | null {
  const { you } = now;
  switch (what) {
    case 'gift': {
      const gift = now.gifts?.[at];
      return gift === undefined ? null : looks.gift(gift);
    }
    case 'village': {
      const village = now.villages?.[at];
      return village === undefined
        ? null
        : looks.village(village, you !== null && village.with.includes(you));
    }
    case 'roost': {
      const [id, roost] =
        Object.entries(now.roosts ?? {}).find(([, one]) => one.at === at) ?? [];
      return id === undefined || roost === undefined || roost.lairs === 0
        ? null
        : looks.roost(id === you ? null : nameOf(id), roost.lairs);
    }
    case 'fleet':
      return now.prowler === at ? looks.fleet : null;
    case 'stone': {
      const [wonder] = stoneAt(now, at);
      return wonder === undefined || now.homes[at] !== undefined
        ? null
        : looks.stone(wonder);
    }
    case 'wonder': {
      const wonder = wonderAt(now, at);
      const rising = wonder === null ? undefined : now.wonders?.[wonder];
      if (wonder === null || rising === undefined) return null;
      const { by, level } = rising;
      return looks.wonder(wonder, by === null ? null : nameOf(by), level);
    }
  }
}

/** What a place is called, for whoever can't see it. */
export function placeName(
  view: SkyfolkView,
  choice: Pick<Choice, 'what' | 'from' | 'good' | 'picks'>,
  at: number,
  nameOf: NameOf,
): string {
  const { what } = choice;
  const beside = () =>
    edgeOf(landOf(view.board), at)
      .hexes.map((hex) => gardenName(view, hex))
      .join(' and ');
  if (choice.picks) return `${PIECE_NAMES.airship} at ${beside()}`;
  const { title, text } = tipFor(view, choice, at, nameOf);
  if (what === 'storm' || what === 'raider' || what === 'harbour')
    return `${title}. ${text}`;
  const where = what === 'bridge' || what === 'airship' ? ` at ${beside()}` : '';
  return `${PIECE_NAMES[what]}${where}: ${title}. ${text}`;
}

/** What is asked now, of you or of whoever the table waits for. */
export function lineFor(view: SkyfolkView, nameOf: NameOf): string {
  const { step, you, turn, players, host, talk } = view;
  const yours = isAsked(view);
  const name = capital(nameOf(turn));
  switch (step.kind) {
    case 'over':
      return says.over;
    case 'board':
      if (!yours) return says.waitIsland(capital(nameOf(host)));
      return step.fixed ? says.map : says.island;
    case 'first':
      if (!yours) return says.throws(names(toThrow(step).map(nameOf)));
      return step.round === 0 ? says.throw : says.throwAgain;
    case 'harbour':
      return yours ? says.harbour(step.good) : says.places(name, 'harbour');
    case 'moor':
      return yours
        ? says.moor(view.kept?.[turn]?.[0] ?? null)
        : says.places(name, 'harbour');
    case 'cottage': {
      if (!yours) return says.places(name, 'cottage');
      const round = roundOf(view);
      if (round === 0) return says.first;
      if (round < roundsOf(view.board) - 1) return says.second;
      return says.last(round === 1 ? 'second' : 'third');
    }
    case 'bridge':
      if (view.board.map === undefined)
        return yours ? says.bridge : says.places(name, 'bridge');
      return yours ? says.link : says.places(name, 'bridge or an airship');
    case 'roll':
      if (!yours) return says.turn(name);
      // More is said below it.
      return isLarge(players.length) ? says.rollNow : says.roll;
    case 'discard':
      return says.gives(names(Object.keys(step.owes).map(nameOf)));
    case 'storm':
      if (!canRaid(view, turn)) return yours ? says.storm : says.storms(name);
      return yours ? says.either : says.sends(name);
    case 'golden': {
      const all = names(Object.keys(step.owes).map(nameOf));
      return step.dice === undefined ? says.choose(all) : says.chooseSpoils(all);
    }
    case 'steal':
      if (!yours) return says.steals(name, step.kites !== undefined);
      return step.kites === undefined ? says.steal : says.rob;
    case 'bridges':
      if (!yours) return says.frees(name);
      return view.board.map === undefined
        ? says.free(step.left)
        : says.freeLink(step.left);
    case 'act': {
      if (yours) {
        const idea = Object.entries(talk.answers).find(
          ([, { kind }]) => kind === 'trade',
        );
        if (idea !== undefined) return says.offered(capital(nameOf(idea[0])));
        if (talk.offer === null) {
          if (mayAttack(view)) return says.mayAttack;
          return view.second ? says.build : says.act;
        }
        const refused = players.every(
          (id) => id === you || talk.answers[id]?.kind === 'no',
        );
        return refused ? says.refused : says.asked;
      }
      const answer = you === null ? undefined : talk.answers[you];
      if (answer?.kind === 'yes') return says.yes(name);
      if (answer?.kind === 'trade') return says.proposed(name);
      return view.second ? says.builds(name) : says.turn(name);
    }
  }
}

/**
 * A few more words: in a large game who acts after this turn, or what the second of a pair
 * may do, and that the villages are about to end the game.
 */
export function afterFor(view: SkyfolkView, nameOf: NameOf): string | null {
  const flying = Object.values(view.villages ?? {}).filter(({ left }) => left > 0);
  const ends = flying.length === KITES.last + 1 && view.step.kind !== 'over';
  const all = [pairFor(view, nameOf), ends ? says.lastKites : null];
  return all.filter((words) => words !== null).join(' ') || null;
}

function pairFor(view: SkyfolkView, nameOf: NameOf): string | null {
  const { step, you, talk } = view;
  const quiet = talk.offer === null && Object.keys(talk.answers).length === 0;
  if (step.kind !== 'roll' && (step.kind !== 'act' || !quiet)) return null;
  const yours = isAsked(view);
  if (view.second) return says.onlySupply;
  const next = partnerOf(view.players, view);
  if (next === null) return null;
  if (next === you) return says.youAfter;
  const name = capital(nameOf(next));
  return yours ? says.afterYou(name) : says.after(name);
}
