import type { GameSettings } from '@mh-tabletop/ui';

import { MAP_WORDS, words } from '../../content/settings';
import { choiceOf, layoutWords } from './choice';

/** What the host chose, for everyone else at the table. */
export const says: GameSettings['says'] = (options, players) => {
  const { chart, way, goal } = choiceOf(options, players);
  return [
    [words.expansions, chart === null ? words.none : words.skyfarers],
    ...(chart === null ? [] : [[words.map, MAP_WORDS[chart].name] as const]),
    ...(way === null ? [] : [[words.layout, layoutWords(way, chart).name] as const]),
    [words.toWin, String(goal)],
  ];
};
