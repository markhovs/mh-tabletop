import type { PlayerId } from '@mh-tabletop/platform';

import { activeOf } from './abilities';
import { cards } from './content/cards';
import { kindOf } from './deck';
import { drawChoices, mayDrink, pileOf, tableTakes } from './drawing';
import { losable } from './hits';
import { move } from './moves';
import { needy } from './rounds';
import { others, person } from './state';
import { borrowable, greenOf } from './steps';
import type { CardId, Intent, Refusal, ShootoutState, Suit } from './types';
import { waysToPlay, waysToUse } from './ways';

const SUITS: readonly Suit[] = ['♠', '♥', '♣', '♦'];

/** Every way to press the ability a player has on their turn, if any. */
function waysToUseAbility(s: ShootoutState, player: PlayerId): Intent[] {
  const { hand } = person(s, player);
  switch (activeOf(s, player)) {
    case 'life-for-cards':
      return [{ type: 'ability' }];
    case 'two-for-shot':
      return hand.flatMap((one, i) =>
        hand
          .slice(i + 1)
          .flatMap((two) =>
            others(s, player).map(
              (target): Intent => ({ type: 'ability', cards: [one, two], target }),
            ),
          ),
      );
    case 'green-for-cards':
    case 'any-store':
      return hand.map((card): Intent => ({ type: 'ability', cards: [card] }));
    case undefined:
      return [];
  }
}

/** The cards on a player's table that are used, rather than only lying there. */
const usable = (s: ShootoutState, player: PlayerId) =>
  person(s, player).table.filter((card) => cards[kindOf(card)].use !== undefined);

function candidates(s: ShootoutState, player: PlayerId): Intent[] {
  const { hand } = person(s, player);
  // Whatever is asked of them, they can heal first.
  const heals = hand.flatMap((one, i) =>
    hand.slice(i + 1).map((two): Intent => ({ type: 'heal', cards: [one, two] })),
  );
  return [...answers(s, player), ...heals];
}

/** What the step that waits for them asks, if one does. */
function answers(s: ShootoutState, player: PlayerId): Intent[] {
  const { hand } = person(s, player);
  const step = s.steps.at(-1);
  if (step?.player !== player) return [];
  switch (step.t) {
    case 'play':
      return [
        { type: 'end' },
        ...hand.flatMap((card) => waysToPlay(s, player, card)),
        ...usable(s, player).flatMap((card) => waysToUse(s, player, card)),
        ...waysToUseAbility(s, player),
      ];
    case 'discard':
      // One at a time: several of them can also go together, as one move.
      return [
        ...hand.map((card): Intent => ({ type: 'discard', cards: [card] })),
        ...(step.begun === true ? [] : [{ type: 'keep-playing' } as const]),
      ];
    case 'draw':
      return [
        ...[pileOf(s), ...drawChoices(s, player)].map(
          (from): Intent => ({ type: 'draw', from }),
        ),
        ...(mayDrink(s, player) ? [{ type: 'drink' } as const] : []),
        ...tableTakes(s, player).map((take): Intent => ({ type: 'take', ...take })),
      ];
    case 'borrow':
      return borrowable(s, player).map((character) => ({ type: 'borrow', character }));
    case 'give':
      return step.cards.map((card) => ({ type: 'pick', card }));
    case 'inherit':
      return losable(s, step.from).map((card) => ({
        type: 'take',
        from: step.from,
        card,
      }));
    case 'pick':
    case 'choose':
    case 'put-back':
      return step.cards.map((card) => ({ type: 'pick', card }));
    case 'shed':
      return greenOf(s, player).map((card) => ({ type: 'take', from: player, card }));
    case 'give-life':
      return [
        { type: 'pass' },
        ...needy(s, player).map((target): Intent => ({ type: 'give-life', target })),
      ];
    case 'become':
      return [{ type: 'pass' }, { type: 'become' }];
    case 'guess':
      return [
        { type: 'pass' },
        { type: 'guess', colour: 'red' },
        { type: 'guess', colour: 'black' },
      ];
    case 'swap':
      // One at a time: several of them can also go together, as one move.
      return [
        { type: 'pass' },
        ...hand.map((card): Intent => ({ type: 'swap', cards: [card] })),
      ];
    case 'suit':
      return SUITS.map((suit) => ({ type: 'name', suit }));
    case 'brawl':
      return losable(s, step.target).map((card) => ({
        type: 'take',
        from: step.target,
        card,
      }));
    default:
      return [
        { type: 'give-in' },
        { type: 'barrel' },
        ...hand.map((card): Intent => ({ type: 'answer', card })),
        ...usable(s, player).map((card): Intent => ({ type: 'use', card })),
      ];
  }
}

/** Every move a player can make now, the most harmless first. */
export function legalIntents(s: ShootoutState, player: PlayerId): Intent[] {
  if (s.won !== null || s.people[player] === undefined) return [];
  return candidates(s, player).filter(
    (intent) => typeof move(s, player, intent) === 'function',
  );
}

/** Reasons that only hold for some players, where another may say more; the last says least. */
const SAYS_LEAST: readonly Refusal[] = ['unaffected', 'out_of_reach', 'nothing_to_take'];

/**
 * Why each card that can't be played on this turn can't be: the cards in hand,
 * and those on the table that are used rather than only lying there.
 */
export function stuckCards(
  s: ShootoutState,
  player: PlayerId,
): Partial<Record<CardId, Refusal>> {
  const step = s.steps.at(-1);
  if (step?.t !== 'play' || step.player !== player) return {};
  const { hand } = person(s, player);
  const ways = (card: CardId) =>
    hand.includes(card) ? waysToPlay(s, player, card) : waysToUse(s, player, card);
  const reasons = [...hand, ...usable(s, player)].flatMap((card) => {
    const tried = ways(card).map((way) => move(s, player, way));
    if (tried.some((result) => typeof result === 'function')) return [];
    const why = tried
      .filter((result) => typeof result === 'string')
      .sort((a, b) => SAYS_LEAST.indexOf(a) - SAYS_LEAST.indexOf(b))
      .at(0);
    return [[card, why ?? 'not_now'] as const];
  });
  return Object.fromEntries(reasons);
}

/** Who can move though nobody waits for them: whoever can heal in between. */
export function optionalPlayers(s: ShootoutState): PlayerId[] {
  const asked = s.steps.at(-1)?.player;
  return s.players.filter((id) => id !== asked && legalIntents(s, id).length > 0);
}
