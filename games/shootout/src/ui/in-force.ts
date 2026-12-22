import { createContext, use } from 'react';

import type { EventId, Suit } from '../types';

/** The event in force, for whatever it changes the look of. */
export const InForce = createContext<EventId | null>(null);

/** The suit a card counts as while `event` is in force. */
export const countsAs = (suit: Suit, event: EventId | null): Suit =>
  event === 'blessing' ? '♥' : event === 'curse' ? '♠' : suit;

/** The suit a card counts as now, and whether that is another than the printed one. */
export function useSuit(printed: Suit) {
  const event = use(InForce);
  const suit = countsAs(printed, event);
  return { suit, changed: event === 'blessing' || event === 'curse' };
}
