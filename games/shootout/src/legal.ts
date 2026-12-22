import type { PlayerId } from '@mh-tabletop/platform';

import { activeOf } from './abilities';
import { cards } from './content/cards';
import { kindOf } from './deck';
import { effectOf, effectOfUse } from './effects';
import { losable } from './hits';
import { move } from './moves';
import { others, person, standing } from './state';
import { borrowable, drawChoices, tableTakes } from './steps';
import type { CardId, Intent, Refusal, ShootoutState } from './types';

type Of<T extends Intent['type']> = Extract<Intent, { type: T }>;
type Aiming = { card: CardId; target?: PlayerId; take?: CardId | 'hand' };

/** Every way to aim one card with this aim, whether the rules allow it right now or not. */
function aims(
  s: ShootoutState,
  player: PlayerId,
  card: CardId,
  aim: 'nobody' | 'player' | 'anyone' | 'card' | undefined,
): Aiming[] {
  if (aim === undefined) return [];
  if (aim === 'nobody') return [{ card }];
  if (aim === 'anyone') return standing(s).map((target) => ({ card, target }));
  return others(s, player).flatMap((target): Aiming[] =>
    aim === 'player'
      ? [{ card, target }]
      : (['hand', ...person(s, target).table] as const).map((take) => ({
          card,
          target,
          take,
        })),
  );
}

/** Every way to play one card, with each other card it could be discarded with. */
function waysToPlay(s: ShootoutState, player: PlayerId, card: CardId): Intent[] {
  const rest = person(s, player).hand.filter((other) => other !== card);
  const ways = aims(s, player, card, effectOf(s, player, card)?.aim).map(
    (way): Of<'play'> => ({ type: 'play', ...way }),
  );
  // Without another card, the reason it can't be played still shows.
  if (cards[kindOf(card)].pays !== true || rest.length === 0) return ways;
  return ways.flatMap((way) => rest.map((pay) => ({ ...way, pay })));
}

/** Every way to use a card on the table on its player's own turn. */
function waysToUse(s: ShootoutState, player: PlayerId, card: CardId): Intent[] {
  const ways = aims(s, player, card, effectOfUse(card)?.aim);
  // A card with no use on its player's turn still shows why.
  return (ways.length > 0 ? ways : [{ card }]).map((way) => ({ type: 'use', ...way }));
}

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
  const heals = hand.flatMap((one, i) =>
    hand.slice(i + 1).map((two): Intent => ({ type: 'heal', cards: [one, two] })),
  );
  const step = s.steps.at(-1);
  if (step?.player !== player) return heals;
  switch (step.t) {
    case 'play':
      return [
        { type: 'end' },
        ...hand.flatMap((card) => waysToPlay(s, player, card)),
        ...usable(s, player).flatMap((card) => waysToUse(s, player, card)),
        ...waysToUseAbility(s, player),
        ...heals,
      ];
    case 'discard':
      // One at a time: several of them can also go together, as one move.
      return [
        ...hand.map((card): Intent => ({ type: 'discard', cards: [card] })),
        ...(step.begun === true ? [] : [{ type: 'keep-playing' } as const]),
        ...heals,
      ];
    case 'draw':
      return [
        ...(['deck', ...drawChoices(s, player)] as const).map(
          (from): Intent => ({ type: 'draw', from }),
        ),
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
        ...heals,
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
