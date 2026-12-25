import type { PlayerId } from '@mh-tabletop/platform';

import { COST, dots } from './content';
import {
  ALL_GOODS,
  asCards,
  fitsRates,
  gains,
  gives,
  has,
  minus,
  none,
  only,
  plus,
  total,
} from './goods';
import {
  freeCorners,
  freeEdgesAt,
  growsAt,
  neighbours,
  placesFor,
  ratesOf,
} from './island';
import { cornerOf, landOf } from './land';
import { whyNot } from './moves';
import { chance, handOf, supplyOf } from './state';
import { ACTIONS, type Goods, type SkyfolkIntent, type SkyfolkState } from './types';

/** Whose move the game waits for. */
export function activePlayers(s: SkyfolkState): readonly PlayerId[] {
  switch (s.step.kind) {
    case 'over':
      return [];
    case 'board':
      return [s.host];
    case 'first': {
      const { among, thrown } = s.step;
      return among.filter((p) => thrown[p] === undefined);
    }
    case 'discard': {
      const { owes } = s.step;
      return s.players.filter((p) => owes[p] !== undefined);
    }
    default:
      return [s.turn];
  }
}

/** Whoever may answer or propose a trade meanwhile. */
export const optionalPlayers = (s: SkyfolkState): readonly PlayerId[] =>
  s.step.kind === 'act' && !s.second ? s.players.filter((p) => p !== s.turn) : [];

const PAIRS = ALL_GOODS.flatMap((give) =>
  ALL_GOODS.filter((take) => take !== give).map((take) => ({ give, take })),
);

/** Any two goods the supply can give. */
function twoOf(supply: Goods): Goods[] {
  const count = Math.min(2, total(supply));
  if (count === 0) return [];
  if (count === 1) return [supply];
  return ALL_GOODS.flatMap((a) =>
    ALL_GOODS.filter((b) => b >= a).map((b) => plus(only(a), only(b))),
  ).filter((goods) => has(supply, goods));
}

/** One way to return goods for each way round the hand. */
function waysToReturn(hand: Goods, count: number): Goods[] {
  const cards = asCards(hand);
  return ALL_GOODS.map((from) => {
    const start = Math.floor((cards.length * from) / ALL_GOODS.length);
    const picked = [...cards, ...cards].slice(start, start + count);
    return picked.reduce<Goods>((sum, good) => plus(sum, only(good)), none());
  });
}

function onYourTurn(s: SkyfolkState, p: PlayerId): SkyfolkIntent[] {
  const hand = handOf(s, p);
  const supply = supplyOf(s);
  const rates = ratesOf(s, p);
  const intents: SkyfolkIntent[] = [{ type: 'end' }];
  for (const what of ['bridge', 'cottage', 'windmill'] as const) {
    if (!has(hand, COST[what])) continue;
    for (const at of placesFor(s, p, what)) intents.push({ type: 'build', what, at });
  }
  if (has(hand, COST.card) && s.deck.length > 0) intents.push({ type: 'buy' });
  for (const { give, take } of PAIRS) {
    const trade = minus(only(take), only(give, rates[give]));
    if (fitsRates(trade, rates) && has(hand, gives(trade)) && supply[take] > 0)
      intents.push({ type: 'supply', trade });
  }
  if (s.talk.offer !== null) intents.push({ type: 'withdraw' });
  // Any trade can be offered; these are the plainest, one for one.
  else if (!s.second)
    for (const { give, take } of PAIRS)
      if (hand[give] > 0 && hand[take] === 0)
        intents.push({ type: 'offer', trade: minus(only(take), only(give)) });
  for (const [other, answer] of Object.entries(s.talk.answers)) {
    const trade = answer.kind === 'trade' ? answer.trade : s.talk.offer?.trade;
    if (answer.kind === 'no' || trade === undefined) continue;
    intents.push({ type: 'decline', with: other });
    if (has(hand, gives(trade)) && has(handOf(s, other), gains(trade)))
      intents.push({ type: 'deal', with: other, trade });
  }
  return intents;
}

function cards(s: SkyfolkState, p: PlayerId): SkyfolkIntent[] {
  return ACTIONS.filter((card) => whyNot(s, p, card) === null).flatMap(
    (card): SkyfolkIntent[] => {
      switch (card) {
        case 'windfall':
          return twoOf(supplyOf(s)).map((goods) => ({ type: 'play', card, goods }));
        case 'gathering':
          return ALL_GOODS.map((good) => ({ type: 'play', card, good }));
        default:
          return [{ type: 'play', card }];
      }
    },
  );
}

function meanwhile(s: SkyfolkState, p: PlayerId): SkyfolkIntent[] {
  const hand = handOf(s, p);
  const { offer, answers } = s.talk;
  const intents: SkyfolkIntent[] = [];
  if (answers[p] !== undefined) intents.push({ type: 'retract' });
  else if (offer !== null) {
    intents.push({ type: 'answer', offer: offer.id, yes: false });
    if (has(hand, gains(offer.trade)))
      intents.push({ type: 'answer', offer: offer.id, yes: true });
    const give = ALL_GOODS.find((good) => hand[good] > 0);
    const take = ALL_GOODS.find((good) => good !== give);
    if (give !== undefined && take !== undefined)
      intents.push({ type: 'propose', trade: minus(only(give), only(take)) });
  }
  return intents;
}

/** Everything that can be done now, but of the endless trades only the plainest. */
export function legalIntents(s: SkyfolkState, p: PlayerId): SkyfolkIntent[] {
  if (optionalPlayers(s).includes(p)) return meanwhile(s, p);
  if (!activePlayers(s).includes(p)) return [];
  switch (s.step.kind) {
    case 'over':
      return [];
    case 'board':
      return [{ type: 'begin' }, { type: 'again' }];
    case 'first':
      return [{ type: 'roll' }];
    case 'cottage':
      return freeCorners(s).map((at) => ({ type: 'place', at }));
    case 'bridge':
      return freeEdgesAt(s, s.step.from).map((at) => ({ type: 'place', at }));
    case 'roll':
      return [{ type: 'roll' }, ...cards(s, p)];
    case 'discard':
      return waysToReturn(handOf(s, p), s.step.owes[p] ?? 0).map((goods) => ({
        type: 'return',
        goods,
      }));
    case 'storm':
      return s.board.gardens.flatMap((_, to): SkyfolkIntent[] =>
        to === s.storm ? [] : [{ type: 'storm', to }],
      );
    case 'steal':
      return s.step.from.map((from) => ({ type: 'steal', from }));
    case 'bridges':
      return placesFor(s, p, 'bridge').map((at) => ({
        type: 'build',
        what: 'bridge',
        at,
      }));
    case 'act':
      return [...onYourTurn(s, p), ...cards(s, p)];
  }
}

/** What a corner is worth to live at: its dots, and then how many goods it has. */
const worth = (s: SkyfolkState, corner: number): number =>
  cornerOf(landOf(s.board), corner).hexes.reduce(
    (sum, hex) => sum + dots(s.board.gardens[hex]?.number ?? null),
    0,
  ) +
  new Set(growsAt(s, corner)).size / 10;

/** The best of some places; the first when several are as good. */
const best = (places: readonly number[], value: (at: number) => number): number =>
  places.reduce((a, b) => (value(b) > value(a) ? b : a), places[0] ?? 0);

/**
 * For someone who is away: only what can't wait. They get good first places,
 * roll, return goods by chance and end their turn, but never trade, buy or
 * play a card. The storm goes where it bothers the fewest.
 */
export function autoMove(s: SkyfolkState, p: PlayerId): SkyfolkIntent {
  const legal = legalIntents(s, p);
  switch (s.step.kind) {
    case 'cottage':
      return { type: 'place', at: best(freeCorners(s), (at) => worth(s, at)) };
    case 'discard': {
      const cards = chance(s, `away-${p}`).shuffle(asCards(handOf(s, p)));
      const goods = cards
        .slice(0, s.step.owes[p] ?? 0)
        .reduce<Goods>((sum, good) => plus(sum, only(good)), none());
      return { type: 'return', goods };
    }
    case 'storm': {
      const places = chance(s, `away-${p}`).shuffle(
        [...s.board.gardens.keys()].filter((hex) => hex !== s.storm),
      );
      return { type: 'storm', to: best(places, (hex) => -neighbours(s, hex).length) };
    }
    case 'act':
      return { type: 'end' };
    default:
      return legal[0] ?? { type: 'end' };
  }
}
