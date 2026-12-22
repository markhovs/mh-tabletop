import type { LogEntry } from '@mh-tabletop/ui';

import { cards } from '../content/cards';
import { characters } from '../content/characters';
import { events } from '../content/events';
import { roles } from '../content/roles';
import { story } from '../content/story';
import { faceOf, kindOf } from '../deck';
import type { ShootoutView } from '../types';

/** What happened so far, in words. */
export const history = (
  view: ShootoutView,
  nameOf: (seatId: string) => string,
): LogEntry[] =>
  view.log.map(
    ({ id, what, player, target, card, count = 1, event, suit, character }) => {
      const role = view.people[player]?.role ?? null;
      const face = card === undefined ? null : faceOf(card);
      return {
        id: String(id),
        seatId: player,
        text: story[what]({
          card: card === undefined ? null : cards[kindOf(card)].name,
          face: face === null ? null : `${face.value}${face.suit}`,
          target: target === undefined ? null : nameOf(target),
          count,
          role: role === null ? null : roles[role].name,
          event: event === undefined ? null : events[event].name,
          suit: suit ?? null,
          character: character === undefined ? null : characters[character].name,
        }),
      };
    },
  );
