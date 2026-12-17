import type { GameOption } from '@mh-tabletop/platform';

/** What the host can choose. Plain data, so the web app can show it without the rules. */
export const options = [
  {
    key: 'rounds',
    label: 'Rounds',
    kind: 'choice',
    choices: [
      { value: 1, label: '1' },
      { value: 3, label: '3' },
      { value: 5, label: '5' },
    ],
    default: 3,
  },
] as const satisfies readonly GameOption[];
