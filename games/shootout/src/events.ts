/**
 * What each event changes, as the questions the rules ask while it is in force.
 * What happens when one arrives, or as a turn starts, is in `rounds.ts`.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import { cards } from './content/cards';
import { faceOf, kindOf } from './deck';
import type { CardId, Colour, EventId, Refusal, ShootoutState, Suit } from './types';

/** Whether this event is in force. */
export const rules = (s: ShootoutState, event: EventId) => s.events?.now === event;

/** Whether it is their turn: between two rounds it is nobody's. */
export const onTurn = (s: ShootoutState, id: PlayerId) =>
  s.turn.player === id && s.turn.over !== true;

/** The suit a card counts as. */
export function suitOf(s: ShootoutState, card: CardId): Suit {
  if (rules(s, 'blessing')) return '♥';
  if (rules(s, 'curse')) return '♠';
  return faceOf(card).suit;
}

export const colourOf = (s: ShootoutState, card: CardId): Colour =>
  ['♥', '♦'].includes(suitOf(s, card)) ? 'red' : 'black';

/** Whether a card is green: it stays in front of someone, and isn't used from there. */
export const isGreen = (card: CardId) => {
  const { stays, use } = cards[kindOf(card)];
  return stays && use === undefined;
};

/** Why a card from their hand can't be used as this now, if an event is why. */
export function barred(
  s: ShootoutState,
  id: PlayerId,
  card: CardId,
  as: 'shot' | 'beer' | 'other',
): Refusal | null {
  if (as === 'beer' && rules(s, 'preacher')) return 'no_beer';
  // Everyone answers as they like on someone else's turn.
  if (!onTurn(s, id)) return null;
  if (as === 'shot' && rules(s, 'sermon')) return 'no_shots';
  const { suit } = s.turn;
  return suit !== undefined && suitOf(s, card) !== suit ? 'other_suit' : null;
}
