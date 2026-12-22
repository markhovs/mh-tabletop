import { createRng } from '@mh-tabletop/platform';

import { cards } from './content/cards';
import type { CardId, CardKind, Face, SetId, ShootoutState, Suit, Value } from './types';

const KINDS = Object.keys(cards) as CardKind[];
const isKind = (text: string): text is CardKind => Object.hasOwn(cards, text);

export function kindOf(card: CardId): CardKind {
  const kind = card.slice(0, card.lastIndexOf('-'));
  if (!isKind(kind)) throw new Error(`unknown card ${card}`);
  return kind;
}

/** Every set, in the order its copies follow the base game's. */
const SETS: readonly SetId[] = ['base', 'cowtown'];

/** Every copy of a kind with the set it comes with: its own first, then those other sets add. */
function copiesOf(kind: CardKind): Array<{ face: Face; set: SetId }> {
  const { set, copies, more = {} } = cards[kind];
  return [
    ...copies.map((face) => ({ face, set })),
    ...SETS.flatMap((added) => (more[added] ?? []).map((face) => ({ face, set: added }))),
  ];
}

/** The value and suit in a card's corner. */
export function faceOf(card: CardId): { value: Value; suit: Suit } {
  const copy = Number(card.slice(card.lastIndexOf('-') + 1));
  const face = copiesOf(kindOf(card))[copy]?.face;
  if (face === undefined) throw new Error(`unknown card ${card}`);
  return { value: face.slice(0, -1) as Value, suit: face.slice(-1) as Suit };
}

/** Every card the sets bring, once, in order. The simple deck leaves the trickier ones out. */
export function buildDeck(simple: boolean, sets: readonly SetId[]): CardId[] {
  return KINDS.filter((kind) => !(simple && cards[kind].later === true)).flatMap((kind) =>
    copiesOf(kind).flatMap(({ set }, copy) =>
      sets.includes(set) ? [`${kind}-${copy}`] : [],
    ),
  );
}

/** A random source for one decision, different every time. */
export function chance(s: ShootoutState) {
  s.chances += 1;
  return createRng(`${s.seed}:${s.chances}`);
}

/** Once the deck is empty, the discard pile becomes the new one. */
function refill(s: ShootoutState): void {
  if (s.deck.length > 0 || s.discard.length === 0) return;
  s.deck = chance(s).shuffle(s.discard);
  s.discard = [];
}

/** Takes up to `count` cards off the deck: fewer once every card is in play. */
export function takeFromDeck(s: ShootoutState, count: number): CardId[] {
  const taken: CardId[] = [];
  while (taken.length < count) {
    refill(s);
    const card = s.deck.shift();
    if (card === undefined) break;
    taken.push(card);
  }
  refill(s);
  return taken;
}
