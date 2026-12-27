/** What you may do now, read off the view. */
import type { PlayerId } from '@mh-tabletop/platform';

import { boxFor, COST, dots, isLarge, partnerOf } from '../content';
import { sideOf } from '../content/people';
import {
  CLOUDS,
  capital,
  GARDEN_NAMES,
  GOLDEN,
  HOLLOW,
  type NameOf,
  names,
  OPEN_SKY,
  PIECE_NAMES,
  says,
  tips,
} from '../content/words';
import { ALL_GOODS, none, only, plus, total } from '../goods';
import {
  cloudsAt,
  firstCorners,
  fleetsAt,
  freeEdgesAt,
  growsAt,
  harbourPlaces,
  homesOf,
  isFree,
  islandsAt,
  isSky,
  longestRoute,
  movable,
  neighbours,
  piecesLeft,
  placesFor,
  placesToSail,
} from '../island';
import { cornerOf, edgeOf } from '../land';
import { chartOf, isGround, landOf } from '../maps';
import type { Goods, Piece, SkyfolkView, Step } from '../types';
import type { Choice } from './world/world';

/** What you chose to do: build something, move an airship, or send one of the two that rob. */
export type Tool = Piece | 'sail' | 'storm' | 'raider';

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
    return says.noPlace(what);
  return null;
}

/** Whether one of your airships may fly somewhere else now. */
export const canSail = (view: SkyfolkView): boolean =>
  view.you !== null &&
  view.step.kind === 'act' &&
  !view.fleet.moved &&
  movable(view, view.you, view.fleet.built).length > 0;

/** Where a free bridge or a free airship may go now. */
const linksOf = (view: SkyfolkView, you: PlayerId, what: 'bridge' | 'airship') =>
  view.step.kind === 'bridge'
    ? freeEdgesAt(view, view.step.from, what)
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

/** The places you choose from now: those the game asks for, or those for `tool`. */
export function choiceOf(
  view: SkyfolkView,
  tool: Tool | null,
  /** The airship that you picked to move. */
  from: number | null = null,
): Choice | null {
  const { you, step, storm, raider, board } = view;
  if (you === null || !isAsked(view)) return null;
  const shared = { first: false, side: sideOf(view.players, you) };
  const hexes = (is: (hex: number) => boolean) => [...board.gardens.keys()].filter(is);
  switch (step.kind) {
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
      if (board.map !== undefined && tool !== 'storm') return null;
      return {
        ...shared,
        what: 'storm',
        places: hexes((hex) => hex !== storm && isGround(board, hex)),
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
      if (tool === null || tool === 'storm' || tool === 'raider') return null;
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
  if (garden?.kind === 'golden') return `${GOLDEN} ${garden.number}`;
  if (garden === undefined || garden.good === null) return HOLLOW;
  return `${GARDEN_NAMES[garden.good]} ${garden.number}`;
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
  return [
    clouds ? tips.clouds : shore ? tips.shore : news.length > 0 ? tips.opens : extend,
    tips.route(longestRoute(view, you).length, longestRoute(after, you).length),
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
        text: there.length > 0 ? tips.robs(names(there)) : tips.noFleet,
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
      const second =
        view.step.kind === 'cottage' && view.step.placed >= view.players.length;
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
          ...(second ? [tips.start(goods)] : []),
        ].join('. '),
      };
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
      if (!yours) return says.waitIsland(nameOf(host));
      return step.fixed ? says.map : says.island;
    case 'first':
      if (!yours) return says.throws(names(toThrow(step).map(nameOf)));
      return step.round === 0 ? says.throw : says.throwAgain;
    case 'harbour':
      return yours ? says.harbour(step.good) : says.places(name, 'harbour');
    case 'cottage':
      if (!yours) return says.places(name, 'cottage');
      return step.placed < players.length ? says.first : says.second;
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
      if (view.board.map === undefined) return yours ? says.storm : says.storms(name);
      return yours ? says.either : says.sends(name);
    case 'golden':
      return says.choose(names(Object.keys(step.owes).map(nameOf)));
    case 'steal':
      return yours ? says.steal : says.steals(name);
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
        if (talk.offer === null) return view.second ? says.build : says.act;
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

/** In a large game, a few more words: who acts after this turn, or what the second of a pair may do. */
export function afterFor(view: SkyfolkView, nameOf: NameOf): string | null {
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
