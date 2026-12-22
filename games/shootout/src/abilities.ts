/**
 * What each character changes, as the questions the rules ask. Every ability is
 * answered for here, or in `steps.ts` if it changes how a turn's cards are drawn.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import { cards } from './content/cards';
import { kindOf } from './deck';
import { person } from './state';
import type { CardId, CardKind, CharacterId, ShootoutState } from './types';

export const is = (s: ShootoutState, id: PlayerId, character: CharacterId) =>
  person(s, id).character === character;

export const hasOnTable = (s: ShootoutState, id: PlayerId, kind: CardKind) =>
  person(s, id).table.some((card) => kindOf(card) === kind);

/** Cards on their table that can cancel a shot now. */
export const shieldsOf = (s: ShootoutState, id: PlayerId): CardId[] =>
  person(s, id).table.filter(
    (card) => cards[kindOf(card)].use === 'any' && !s.turn.laid.includes(card),
  );

/** How many barrels they can try against one shot. */
export const barrelsOf = (s: ShootoutState, id: PlayerId) =>
  Number(hasOnTable(s, id, 'barrel')) + Number(is(s, id, 'own-barrel'));

/** How much closer they see everyone. */
export const scopesOf = (s: ShootoutState, id: PlayerId) =>
  Number(hasOnTable(s, id, 'scope')) +
  Number(hasOnTable(s, id, 'binoculars')) +
  Number(is(s, id, 'own-scope'));

/** How much further away everyone sees them. */
export const mustangsOf = (s: ShootoutState, id: PlayerId) =>
  Number(hasOnTable(s, id, 'mustang')) +
  Number(hasOnTable(s, id, 'hideout')) +
  Number(is(s, id, 'own-mustang'));

/** Whether a card in their hand can be used as a `kind`. */
export function countsAs(
  s: ShootoutState,
  id: PlayerId,
  card: CardId,
  kind: 'shot' | 'dodge',
): boolean {
  const own = kindOf(card);
  if (kind === 'dodge' && own === 'sidestep') return true;
  return own === kind || (is(s, id, 'swap') && (own === 'shot' || own === 'dodge'));
}

/** Whether they can shoot more than once a turn. */
export const shootsFreely = (s: ShootoutState, id: PlayerId) =>
  is(s, id, 'many-shots') || hasOnTable(s, id, 'repeater');

/** How many dodges it takes to escape their shot. */
export const dodgesNeeded = (s: ShootoutState, id: PlayerId) =>
  is(s, id, 'two-dodges') ? 2 : 1;

/** How many cards they flip when a card is flipped for them. */
export const flipsOf = (s: ShootoutState, id: PlayerId) =>
  is(s, id, 'two-flips') ? 2 : 1;
