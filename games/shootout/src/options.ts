import type { GameOption } from '@mh-tabletop/platform';

/** What the host can choose. Plain data, so the web app can show it without the rules. */
export const options = [
  { key: 'simple', label: 'Simple deck for first games', kind: 'toggle', default: false },
] as const satisfies readonly GameOption[];
