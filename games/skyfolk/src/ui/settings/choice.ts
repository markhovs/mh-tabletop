import { type GameOptions, readOptions } from '@mh-tabletop/platform';

import { type How, waysToLay } from '../../board';
import { isLarge, TO_WIN } from '../../content';
import { FIRST_FLIGHT, LAYOUTS } from '../../content/settings';
import { type Chart, chartOf, mapFor } from '../../maps';
import { options as list } from '../../options';

/** What the settings show for as many players: four until there are enough to know. */
export const COUNT = 4;

const ALL: readonly How[] = ['free', 'balanced', 'first'];

const waysFor = (chart: Chart | null, players: number) =>
  chart === null ? ALL : waysToLay(mapFor(chart, players));

export interface Choice {
  /** The map of Skyfarers, or the island alone. */
  chart: Chart | null;
  /** The ways to lay it that differ. */
  ways: readonly How[];
  /** The way it will be laid; nothing when there is only one. */
  way: How | null;
  goal: number;
}

/** What the host's options come to for so many players. */
export function choiceOf(given: GameOptions, players: number): Choice {
  const { board, map } = readOptions(list, given);
  const chart = map === 'none' ? null : map;
  const ways = waysFor(chart, players);
  return {
    chart,
    ways,
    way: ways.includes(board) ? board : (ways[0] ?? null),
    goal: chart === null ? TO_WIN : chartOf(mapFor(chart, players)).plan.goal,
  };
}

/** Whether five or six would find that map laid in another way than this. */
export const changesWhenLarge = ({ chart, way }: Choice, players: number): boolean =>
  !isLarge(players) && way !== null && !waysFor(chart, 6).includes(way);

export const layoutWords = (way: How, chart: Chart | null) =>
  way === 'first' && chart === null ? FIRST_FLIGHT : LAYOUTS[way];
