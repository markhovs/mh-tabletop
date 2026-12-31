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
  {
    kind: 'choice',
    key: 'map',
    label: 'Skyfarers',
    hint: 'More islands, and airships to reach them. Cloud islands hides gardens behind the clouds; Unknown sky is different every time. First flight lays the others as they were first drawn.',
    choices: [
      { value: 'none', label: 'Off' },
      { value: 'shores', label: 'New shores' },
      { value: 'islands', label: 'Scattered isles' },
      { value: 'fog', label: 'Cloud islands' },
      { value: 'desert', label: 'Past the Hollows' },
      { value: 'lanterns', label: 'Lost Lanterns' },
      { value: 'kites', label: 'The Kitemakers' },
      { value: 'roost', label: 'Raiders’ Roost' },
      { value: 'wonders', label: 'Wonders of the Sky' },
      { value: 'world', label: 'Unknown sky' },
    ],
    default: 'none',
  },
] as const satisfies readonly GameOption[];
