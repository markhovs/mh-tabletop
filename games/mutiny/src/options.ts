import type { GameOption, RoomSettings } from '@mh-tabletop/platform';

/** What the host can choose. */
export const options = [
  {
    kind: 'toggle',
    key: 'pick',
    label: 'Choose your first crew member',
    hint: 'For two players: each picks one of the five, and the other is dealt.',
    default: false,
  },
] as const satisfies readonly GameOption[];

/** Everyone is asked about every claim, so a new table plays with a clock. */
export const defaults: Partial<RoomSettings> = { turnTimerSec: 60 };
