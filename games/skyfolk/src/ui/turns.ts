/** What you may do now, read off the view. */
import type { PlayerId } from '@mh-tabletop/platform';

import { boxFor, COST, dots, isLarge, partnerOf } from '../content';
import { sideOf } from '../content/people';
import {
  capital,
  GARDEN_NAMES,
  HOLLOW,
  type NameOf,
  names,
  PIECE_NAMES,
  says,
  tips,
} from '../content/words';
import { ALL_GOODS, none, only, plus, total } from '../goods';
import {
  freeCorners,
  freeEdgesAt,
  growsAt,
  isFree,
  longestRoute,
  neighbours,
  piecesLeft,
  placesFor,
} from '../island';
import { cornerOf, edgeOf, landOf } from '../land';
import type { Goods, Piece, SkyfolkView, Step } from '../types';
import type { Choice } from './world/world';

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

/** The places you choose from now: those the game asks for, or those for `tool`. */
export function choiceOf(view: SkyfolkView, tool: Piece | null): Choice | null {
  const { you, step, storm, board } = view;
  if (you === null || !isAsked(view)) return null;
  const side = sideOf(view.players, you);
  switch (step.kind) {
    case 'cottage':
      return { what: 'cottage', places: freeCorners(view), first: true, side };
    case 'bridge':
      return { what: 'bridge', places: freeEdgesAt(view, step.from), first: true, side };
    case 'bridges':
      return {
        what: 'bridge',
        places: placesFor(view, you, 'bridge'),
        first: false,
        side,
      };
    case 'storm': {
      const places = [...board.gardens.keys()].filter((hex) => hex !== storm);
      return { what: 'storm', places, first: false, side };
    }
    case 'act':
      if (tool === null || whyNot(view, tool) !== null) return null;
      return { what: tool, places: placesFor(view, you, tool), first: false, side };
    default:
      return null;
  }
}

export const gardenName = ({ board }: SkyfolkView, hex: number): string => {
  const garden = board.gardens[hex];
  if (garden === undefined || garden.good === null) return HOLLOW;
  return `${GARDEN_NAMES[garden.good]} ${garden.number}`;
};

/** What grows around a corner, and on which numbers. */
const growing = ({ board, storm }: SkyfolkView, corner: number): string =>
  cornerOf(landOf(board), corner)
    .hexes.flatMap((hex) => {
      const garden = board.gardens[hex];
      return garden === undefined || garden.good === null || garden.number === null
        ? []
        : [tips.on(garden.good, garden.number, hex === storm)];
    })
    .join(', ');

/** How many of the 36 rolls pay something at a corner. */
function rollsAt({ board, storm }: SkyfolkView, corner: number): number {
  const numbers = new Set(
    cornerOf(landOf(board), corner).hexes.map((hex) =>
      hex === storm ? null : (board.gardens[hex]?.number ?? null),
    ),
  );
  return [...numbers].reduce<number>((sum, number) => sum + dots(number), 0);
}

function bridgeTip(view: SkyfolkView, you: PlayerId, at: number): [string, string] {
  if (view.step.kind === 'bridge') {
    const { from } = view.step;
    const land = landOf(view.board);
    const [a, b] = edgeOf(land, at).ends;
    const far = cornerOf(land, a === from ? b : a)
      .next.filter((corner) => corner !== from && isFree(view, corner))
      .sort((x, y) => rollsAt(view, y) - rollsAt(view, x));
    const [best] = far;
    return [
      tips.extends,
      best === undefined ? tips.noEnd : tips.leads(growing(view, best)),
    ];
  }
  const after = { ...view, bridges: { ...view.bridges, [at]: you } };
  const opens =
    placesFor(after, you, 'cottage').length > placesFor(view, you, 'cottage').length;
  return [
    opens ? tips.opens : tips.extends,
    tips.route(longestRoute(view, you).length, longestRoute(after, you).length),
  ];
}

/** About a place you may choose: what it is good for, in a line and a few more words. */
export function tipFor(
  view: SkyfolkView,
  what: Choice['what'],
  at: number,
  nameOf: NameOf,
): { title: string; text: string } {
  const you = view.you ?? '';
  if (what === 'storm') {
    const there = neighbours(view, at).map(nameOf);
    return {
      title: tips.storm(gardenName(view, at)),
      text: there.length > 0 ? tips.stops(names(there)) : tips.nobody,
    };
  }
  if (what === 'bridge') {
    const [title, text] = bridgeTip(view, you, at);
    return { title, text };
  }
  if (what === 'windmill')
    return { title: tips.double, text: tips.gives(growing(view, at)) };
  const land = landOf(view.board);
  // On a large island a corner may have two.
  const harbours = view.board.harbours.filter(({ edge }) =>
    edgeOf(land, edge).ends.includes(at),
  );
  const second = view.step.kind === 'cottage' && view.step.placed >= view.players.length;
  const goods = growsAt(view, at).reduce<Goods>((sum, g) => plus(sum, only(g)), none());
  return {
    title: tips.pays(rollsAt(view, at)),
    text: [
      tips.gives(growing(view, at)),
      ...harbours.map(({ good }) => tips.harbour(good)),
      ...(second ? [tips.start(goods)] : []),
    ].join('. '),
  };
}

/** What a place is called, for whoever can't see it. */
export function placeName(
  view: SkyfolkView,
  what: Choice['what'],
  at: number,
  nameOf: NameOf,
): string {
  const { title, text } = tipFor(view, what, at, nameOf);
  if (what === 'storm') return `${title}. ${text}`;
  const where =
    what === 'bridge'
      ? edgeOf(landOf(view.board), at)
          .hexes.map((hex) => gardenName(view, hex))
          .join(' and ')
      : '';
  return `${PIECE_NAMES[what]}${where === '' ? '' : ` at ${where}`}: ${title}. ${text}`;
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
      return yours ? says.island : says.waitIsland(nameOf(host));
    case 'first':
      if (!yours) return says.throws(names(toThrow(step).map(nameOf)));
      return step.round === 0 ? says.throw : says.throwAgain;
    case 'cottage':
      if (!yours) return says.places(name, 'cottage');
      return step.placed < players.length ? says.first : says.second;
    case 'bridge':
      return yours ? says.bridge : says.places(name, 'bridge');
    case 'roll':
      if (!yours) return says.turn(name);
      // More is said below it.
      return isLarge(players.length) ? says.rollNow : says.roll;
    case 'discard':
      return says.gives(names(Object.keys(step.owes).map(nameOf)));
    case 'storm':
      return yours ? says.storm : says.storms(name);
    case 'steal':
      return yours ? says.steal : says.steals(name);
    case 'bridges':
      return yours ? says.free(step.left) : says.frees(name);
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
