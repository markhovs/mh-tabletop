import type { PlayerId } from '@mh-tabletop/platform';

import type { CardId } from '../types';
import type { Spot } from './script';

const is = (name: string, value: string) => `[data-${name}="${CSS.escape(value)}"]`;
const marked = (name: string, value: string) => document.querySelector(is(name, value));

/** The overlay that scenes are played in. */
export const sceneBox = () => document.querySelector('[data-scene]');

export const posterOf = (id: PlayerId) => marked('poster', id);

/** A card in your hand, as it is right now: also while it is being dragged. */
export const heldCard = (card: CardId) => marked('held', card);

/** The thing on the page that stands for a spot: a pile, a row of cards, or whoever holds them. */
export function elementAt(spot: Spot, card: CardId | null, you: PlayerId | null) {
  if (typeof spot === 'string') return marked('spot', spot);
  if ('table' in spot) {
    const row = marked('laid', spot.table);
    // A card on its way from one player to another has a place with both.
    const laid = card === null ? null : row?.querySelector(is('card', card));
    return laid ?? row ?? posterOf(spot.table);
  }
  return spot.hand === you ? marked('spot', 'hand') : posterOf(spot.hand);
}
