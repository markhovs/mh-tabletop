import type { GameOption } from '@mh-tabletop/platform';

/** What the host can choose. */
export const options = [
  {
    kind: 'choice',
    key: 'board',
    label: 'Island',
    hint: 'Balanced gives every good fair numbers, and never puts three alike together. First flight has the first cottages in place.',
    choices: [
      { value: 'free', label: 'Any' },
      { value: 'balanced', label: 'Balanced' },
      { value: 'first', label: 'First flight' },
    ],
    default: 'free',
  },
] as const satisfies readonly GameOption[];
