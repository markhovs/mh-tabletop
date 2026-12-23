import type { Happening } from './types';

/**
 * How long the table takes to show each thing that happens, in ms. The rules
 * know it because the clock of the next question starts at once: what is shown
 * first must not take from the time to answer.
 */
export const PACE: Readonly<Record<Happening['type'], number>> = {
  act: 1100,
  challenge: 900,
  proof: 2500,
  refund: 900,
  block: 1100,
  blocked: 1300,
  gain: 900,
  stolen: 900,
  draw: 700,
  exchanged: 700,
  lost: 2000,
  out: 2300,
  won: 600,
};

/** What some things take on top: a blast, or the way out of the airlock. */
const MORE = { airlock: 3600, sabotage: 2000 } as const;

export function lengthOf(what: Happening): number {
  const more =
    what.type === 'lost' && (what.why === 'airlock' || what.why === 'sabotage')
      ? MORE[what.why]
      : 0;
  return PACE[what.type] + more;
}

export const lengthOfAll = (all: readonly Happening[]): number =>
  all.reduce((sum, what) => sum + lengthOf(what), 0);
