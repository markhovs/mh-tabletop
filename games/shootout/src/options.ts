import {
  type GameOption,
  type GameOptions,
  type PlayerRange,
  type RoomSettings,
  readOptions,
} from '@mh-tabletop/platform';

import { cards } from './content/cards';
import type { SetId } from './types';

const later = Object.values(cards).flatMap((card) => (card.later ? [card.name] : []));

/** What the host can choose. Plain data, so the web app can show it without the rules. */
export const options = [
  {
    key: 'cowtown',
    label: 'Cowtown',
    hint: 'More characters and cards, and games for 3 to 8 players.',
    kind: 'toggle',
    default: false,
  },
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

/** The sets a game is played with. */
export const setsOf = (chosen: GameOptions): SetId[] =>
  readOptions(options, chosen).cowtown ? ['base', 'cowtown'] : ['base'];

/** Cowtown brings the games for three and for eight. */
export const players = (chosen: GameOptions): PlayerRange =>
  readOptions(options, chosen).cowtown ? { min: 3, max: 8 } : { min: 4, max: 7 };

/** Your neighbours are who you can shoot first, so they change with every game. */
export const defaults = { seatOrder: 'random' } as const satisfies Partial<RoomSettings>;
