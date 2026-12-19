import { createRng } from '@mh-tabletop/platform';

import { cards } from './content/cards';
import type { CardId, CardKind, ShootoutState, Suit, Value } from './types';

const KINDS = Object.keys(cards) as CardKind[];
const isKind = (text: string): text is CardKind => Object.hasOwn(cards, text);

export function kindOf(card: CardId): CardKind {
  const kind = card.slice(0, card.lastIndexOf('-'));
  if (!isKind(kind)) throw new Error(`unknown card ${card}`);
  return kind;
}

/** The value and suit in a card's corner. */
export function faceOf(card: CardId): { value: Value; suit: Suit } {
  const copy = Number(card.slice(card.lastIndexOf('-') + 1));
  const face = cards[kindOf(card)].copies[copy];
  if (face === undefined) throw new Error(`unknown card ${card}`);
  return { value: face.slice(0, -1) as Value, suit: face.slice(-1) as Suit };
}

/** Every card once, in order. The simple deck leaves the trickier ones out. */
export function buildDeck(simple: boolean): CardId[] {
  return KINDS.filter((kind) => !(simple && cards[kind].later === true)).flatMap((kind) =>
    cards[kind].copies.map((_, copy) => `${kind}-${copy}`),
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
