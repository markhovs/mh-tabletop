import type { PlayerId } from '@mh-tabletop/platform';

import { cards } from './content/cards';
import { kindOf } from './deck';
import { effectOf } from './effects';
import { losable } from './hits';
import { move } from './moves';
import { others, person, standing } from './state';
import { drawChoices } from './steps';
import type { CardId, Intent, Refusal, ShootoutState } from './types';

type Of<T extends Intent['type']> = Extract<Intent, { type: T }>;

/** Every way to aim one card, whether the rules allow it right now or not. */
function aims(s: ShootoutState, player: PlayerId, card: CardId): Of<'play'>[] {
  const aim = effectOf(s, player, card)?.aim;
  if (aim === undefined) return [];
  if (aim === 'nobody') return [{ type: 'play', card }];
  if (aim === 'anyone')
    return standing(s).map((target) => ({ type: 'play', card, target }));
  return others(s, player).flatMap((target): Of<'play'>[] =>
    aim === 'player'
      ? [{ type: 'play', card, target }]
      : (['hand', ...person(s, target).table] as const).map((take) => ({
          type: 'play',
          card,
          target,
          take,
        })),
  );
}

/** Every way to play one card, with each other card it could be discarded with. */
function waysToPlay(s: ShootoutState, player: PlayerId, card: CardId): Intent[] {
  const rest = person(s, player).hand.filter((other) => other !== card);
  const ways = aims(s, player, card);
  // Without another card, the reason it can't be played still shows.
  if (cards[kindOf(card)].pays !== true || rest.length === 0) return ways;
  return ways.flatMap((way) => rest.map((pay) => ({ ...way, pay })));
}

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
      return (['deck', ...drawChoices(s, player)] as const).map((from) => ({
        type: 'draw',
        from,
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

/** Reasons that only hold for some players, where another may say more. */
const SAYS_LEAST: readonly Refusal[] = ['out_of_reach', 'nothing_to_take'];

/** Why each card in hand that can't be played on this turn can't be. */
export function stuckCards(
  s: ShootoutState,
  player: PlayerId,
): Partial<Record<CardId, Refusal>> {
  const step = s.steps.at(-1);
  if (step?.t !== 'play' || step.player !== player) return {};
  const reasons = person(s, player).hand.flatMap((card) => {
    const tried = waysToPlay(s, player, card).map((way) => move(s, player, way));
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
