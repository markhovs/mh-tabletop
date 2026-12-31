import { isLooking } from './state';
import type { Chamber, TempleState } from './types';

/*
 * How long the table takes to show what happens. The rules know it because the
 * clock of the next step starts at once: what is shown first must not take
 * from the time to look or to choose.
 */

/** The moments of an opening, in ms, one after the other. */
export const OPENING = {
  /** The key flies to the door. */
  fly: 480,
  /** It turns in the lock. */
  turn: 220,
  /** Everyone holds their breath: longer where it could end the game. */
  wait: 280,
  tenseWait: 1500,
  /** The slab goes up, until what is behind it can be seen. */
  slab: 520,
  /** What was found stays in sight. */
  empty: 650,
  find: 1150,
  /** The door goes back to where it stands. */
  back: 420,
} as const;

/** The end of a round, in ms: a word about it, the torch going out, the doors leaving. */
export const ROUND_OVER = { word: 700, torch: 1100, clear: 620 } as const;

type Progress = Pick<TempleState, 'found' | 'total'>;

/** Whether the next chamber could end the game, as everyone can see. */
export const isTense = ({ found, total }: Progress) =>
  found.fire === total.fire - 1 || found.gold === total.gold - 1;

const waitOf = (tense: boolean) => (tense ? OPENING.tenseWait : OPENING.wait);
/** From the start of an opening until its slab moves. */
export const slabAt = (tense: boolean) => OPENING.fly + OPENING.turn + waitOf(tense);
const lookOf = (found: Chamber) => (found === 'empty' ? OPENING.empty : OPENING.find);

/** How long an opening takes, in ms. */
export const openingTime = (before: Progress, found: Chamber) =>
  slabAt(isTense(before)) + OPENING.slab + lookOf(found) + OPENING.back;

export const roundOverTime = ROUND_OVER.word + ROUND_OVER.torch + ROUND_OVER.clear;

/** How long after one door the next is dealt, in ms. */
export const NEXT_DOOR = 24;
/** How long it takes to deal so many doors, in ms. */
export const dealTime = (doors: number) => Math.max(900, doors * NEXT_DOOR + 480);

/** How long the table still shows what led up to this step, in ms. */
export function leadUp(s: TempleState): number {
  const last = s.opened.at(-1);
  const looking = isLooking(s);
  const deal = looking ? dealTime(Object.values(s.doors).flat().length) : 0;
  if (last === undefined) return deal;
  if (!looking && last.round < s.round) return 0;
  const before = {
    total: s.total,
    found: { ...s.found, [last.found]: s.found[last.found] - 1 },
  };
  return openingTime(before, last.found) + (looking ? roundOverTime + deal : 0);
}
