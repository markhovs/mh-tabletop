import type { GameOption } from '@mh-tabletop/platform';

/** What the host can choose. */
export const options = [
  {
    kind: 'choice',
    key: 'board',
    label: 'Layout',
    hint: 'Balanced gives every good fair numbers, and never puts three alike together. As drawn is always the same, with the first cottages in place.',
    choices: [
      { value: 'free', label: 'Shuffled' },
      { value: 'balanced', label: 'Balanced' },
      { value: 'first', label: 'As drawn' },
    ],
    default: 'free',
  },
  {
    kind: 'choice',
    key: 'map',
    label: 'Skyfarers',
    hint: 'More islands, and airships to reach them. Cloud Islands hides gardens behind the clouds; Unknown Sky is different every time. As drawn lays the others as they were first drawn.',
    choices: [
      { value: 'none', label: 'None' },
      { value: 'shores', label: 'New Shores' },
      { value: 'islands', label: 'Scattered Isles' },
      { value: 'fog', label: 'Cloud Islands' },
      { value: 'desert', label: 'Past the Hollows' },
      { value: 'lanterns', label: 'Lost Lanterns' },
      { value: 'kites', label: 'The Kitemakers' },
      { value: 'roost', label: 'Raiders’ Roost' },
      { value: 'wonders', label: 'Wonders of the Sky' },
      { value: 'world', label: 'Unknown Sky' },
    ],
    default: 'none',
  },
] as const satisfies readonly GameOption[];
