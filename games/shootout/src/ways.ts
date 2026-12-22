/** Every way a card could be aimed, whether the rules allow it right now or not. */
import type { PlayerId } from '@mh-tabletop/platform';

import { countsAs } from './abilities';
import { cards } from './content/cards';
import { kindOf } from './deck';
import { effectOf, effectOfUse } from './effects';
import { rules } from './events';
import { others, person, standing } from './state';
import type { CardId, Intent, ShootoutState } from './types';

type Of<T extends Intent['type']> = Extract<Intent, { type: T }>;
type Aiming = { card: CardId; target?: PlayerId; take?: CardId | 'hand' };

/** Every way to aim one card with this aim. */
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
export function waysToPlay(s: ShootoutState, player: PlayerId, card: CardId): Intent[] {
  const rest = person(s, player).hand.filter((other) => other !== card);
  const ways = aims(s, player, card, effectOf(s, player, card)?.aim).map(
    (way): Of<'play'> => ({ type: 'play', ...way }),
  );
  const withEach = (others: readonly CardId[]) =>
    ways.flatMap((way) => others.map((pay) => ({ ...way, pay })));
  if (countsAs(s, player, card, 'shot')) {
    if (rules(s, 'ricochet')) {
      const at = aims(s, player, card, 'card').filter(({ take }) => take !== 'hand');
      return [...ways, ...at.map((way): Intent => ({ type: 'play', ...way }))];
    }
    if (rules(s, 'steady-aim')) {
      return [...ways, ...withEach(rest.filter((c) => countsAs(s, player, c, 'shot')))];
    }
  }
  // Without another card, the reason it can't be played still shows.
  if (cards[kindOf(card)].pays !== true || rest.length === 0) return ways;
  return withEach(rest);
}

/** Every way to use a card on the table on its player's own turn. */
export function waysToUse(s: ShootoutState, player: PlayerId, card: CardId): Intent[] {
  const ways = aims(s, player, card, effectOfUse(card)?.aim);
  // A card with no use on its player's turn still shows why.
  return (ways.length > 0 ? ways : [{ card }]).map((way) => ({ type: 'use', ...way }));
}
