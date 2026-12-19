import type { PlayerId } from '@mh-tabletop/platform';

import { effectOf } from './effects';
import { move } from './moves';
import { others, person } from './state';
import { drawChoices } from './steps';
import type { CardId, Intent, ShootoutState } from './types';

/** Every way to play one card, whether the rules allow it right now or not. */
function waysToPlay(s: ShootoutState, player: PlayerId, card: CardId): Intent[] {
  const aim = effectOf(s, player, card)?.aim;
  if (aim === undefined) return [];
  if (aim === 'nobody') return [{ type: 'play', card }];
  return others(s, player).flatMap((target): Intent[] =>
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
      return [...hand.map((card): Intent => ({ type: 'discard', card })), ...heals];
    case 'draw':
      return (['deck', ...drawChoices(s, player)] as const).map((from) => ({
        type: 'draw',
        from,
      }));
    case 'pick':
    case 'choose':
    case 'put-back':
      return step.cards.map((card) => ({ type: 'pick', card }));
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

/** Who can move though nobody waits for them: whoever can heal in between. */
export function optionalPlayers(s: ShootoutState): PlayerId[] {
  const asked = s.steps.at(-1)?.player;
  return s.players.filter((id) => id !== asked && legalIntents(s, id).length > 0);
}
