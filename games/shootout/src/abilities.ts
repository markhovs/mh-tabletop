/**
 * What each character changes, as the questions the rules ask. Every ability is
 * answered for here, or in `steps.ts` if it changes how a turn's cards are drawn.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import { cards } from './content/cards';
import { kindOf } from './deck';
import { onTurn, rules, suitOf } from './events';
import { person } from './state';
import type { CardId, CardKind, CharacterId, ShootoutState } from './types';

/** Whether they have this ability now: as their own, or borrowed until their next turn. */
export const is = (s: ShootoutState, id: PlayerId, character: CharacterId) => {
  const p = person(s, id);
  return !rules(s, 'hangover') && (p.character === character || p.borrowed === character);
};

/** Whether a card of this kind lies in front of them, whether it does anything or not. */
export const hasOnTable = (s: ShootoutState, id: PlayerId, kind: CardKind) =>
  person(s, id).table.some((card) => kindOf(card) === kind);

/** Whether what lies in front of them does nothing now: an event or whoever's turn it is stills it. */
export const quiet = (s: ShootoutState, id: PlayerId) =>
  rules(s, 'lasso') ||
  (id !== s.turn.player &&
    onTurn(s, s.turn.player) &&
    is(s, s.turn.player, 'still-tables'));

/** Whether a card of this kind in front of them does what it does now. */
export const works = (s: ShootoutState, id: PlayerId, kind: CardKind) =>
  !quiet(s, id) && hasOnTable(s, id, kind);

/** Cards on their table that can cancel a shot now. */
export const shieldsOf = (s: ShootoutState, id: PlayerId): CardId[] =>
  quiet(s, id)
    ? []
    : person(s, id).table.filter(
        (card) => cards[kindOf(card)].use === 'any' && !s.turn.laid.includes(card),
      );

/** Whether a card that `by` plays or uses reaches `target`: diamonds don't, for some. */
export const touches = (s: ShootoutState, by: PlayerId, card: CardId, target: PlayerId) =>
  target === by || !is(s, target, 'diamond-proof') || suitOf(s, card) !== '♦';

/** How many barrels they can try against one shot. */
export const barrelsOf = (s: ShootoutState, id: PlayerId) =>
  Number(works(s, id, 'barrel')) + Number(is(s, id, 'own-barrel'));

/** How much closer they see everyone. */
export const scopesOf = (s: ShootoutState, id: PlayerId) =>
  Number(works(s, id, 'scope')) +
  Number(works(s, id, 'binoculars')) +
  Number(is(s, id, 'own-scope'));

/** How much further away everyone sees them. */
export const mustangsOf = (s: ShootoutState, id: PlayerId) =>
  Number(works(s, id, 'mustang')) +
  Number(works(s, id, 'hideout')) +
  Number(is(s, id, 'own-mustang'));

/** Whether a card in their hand can be used as a `kind`. */
export function countsAs(
  s: ShootoutState,
  id: PlayerId,
  card: CardId,
  kind: 'shot' | 'dodge',
): boolean {
  const own = kindOf(card);
  if (kind === 'dodge' && (own === 'sidestep' || is(s, id, 'any-dodge'))) return true;
  return own === kind || (is(s, id, 'swap') && (own === 'shot' || own === 'dodge'));
}

/** How many shots they may play on their turn. */
export function shotLimit(s: ShootoutState, id: PlayerId): number {
  if (is(s, id, 'many-shots') || works(s, id, 'repeater'))
    return Number.POSITIVE_INFINITY;
  return rules(s, 'trigger-happy') ? 2 : 1;
}

/** How many dodges it takes to escape their shot. */
export const dodgesNeeded = (s: ShootoutState, id: PlayerId) =>
  is(s, id, 'two-dodges') ? 2 : 1;

/** How many cards they flip when a card is flipped for them. */
export const flipsOf = (s: ShootoutState, id: PlayerId) =>
  is(s, id, 'two-flips') ? 2 : 1;

/** How many cards they draw at the start of their turn, or keep of those they look at. */
export const drawCount = (s: ShootoutState, id: PlayerId): number =>
  usualDraw(s, id) + Number(rules(s, 'train')) - Number(rules(s, 'thirst'));

function usualDraw(s: ShootoutState, id: PlayerId): number {
  const { lives, maxLives, ghost } = person(s, id);
  if (is(s, id, 'draw-per-wound')) return 1 + Math.max(0, maxLives - lives);
  return ghost === true || is(s, id, 'draw-three') ? 3 : 2;
}

/** How many cards they may keep when their turn ends. */
export const handLimit = (s: ShootoutState, id: PlayerId) =>
  is(s, id, 'keep-ten') ? 10 : person(s, id).lives;

/** How many lives a beer gives them. */
export const beerLives = (s: ShootoutState, id: PlayerId) =>
  is(s, id, 'double-beer') ? 2 : 1;

/** The abilities their players press on their turn. */
export const ACTIVE = [
  'life-for-cards',
  'two-for-shot',
  'green-for-cards',
  'any-store',
] as const satisfies readonly CharacterId[];

export type Active = (typeof ACTIVE)[number];

/** How often each may be used a turn. */
const TIMES: Record<Active, number> = {
  'life-for-cards': Number.POSITIVE_INFINITY,
  'two-for-shot': 1,
  'green-for-cards': 2,
  'any-store': 1,
};

/** The ability they can press on their turn, if they have one. */
export const activeOf = (s: ShootoutState, id: PlayerId): Active | undefined =>
  ACTIVE.find((character) => is(s, id, character));

/** How often an ability may be used a turn. */
export const timesPerTurn = (character: Active): number => TIMES[character];
