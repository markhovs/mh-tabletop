import type { GameOption, RoomSettings } from '@mh-tabletop/platform';

import { cards } from './content/cards';

const later = Object.values(cards).flatMap((card) => (card.later ? [card.name] : []));

/** What the host can choose. Plain data, so the web app can show it without the rules. */
export const options = [
  {
    key: 'simple',
    label: 'Simple deck for first games',
    hint: `Leaves out ${new Intl.ListFormat('en-GB').format(later)}.`,
    kind: 'toggle',
    default: false,
  },
  {
    key: 'keep',
    label: 'Survivors keep their character',
    hint: 'For the next game at this table. Everyone else gets a new one.',
    kind: 'toggle',
    default: false,
  },
  {
    key: 'around',
    label: 'Take turns as the sheriff',
    hint: 'From game to game, instead of by chance.',
    kind: 'toggle',
    default: false,
  },
] as const satisfies readonly GameOption[];

/** Your neighbours are who you can shoot first, so they change with every game. */
export const defaults = { seatOrder: 'random' } as const satisfies Partial<RoomSettings>;
