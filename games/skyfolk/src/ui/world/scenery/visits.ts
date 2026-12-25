/** Who passes the island, and when: one at a time, and the same for everyone at the table. */

export const VISITORS = ['whale', 'liners', 'birds'] as const;
export type Visitor = (typeof VISITORS)[number];

/** Seconds from one visitor to the next; most of them are quiet. */
export const EVERY = 90;
/** How many seconds each takes to pass. */
const LASTS: Record<Visitor, number> = { whale: 30, liners: 32, birds: 26 };

export interface Visit {
  who: Visitor;
  /** Which visit this is, of all that ever were. */
  turn: number;
  /** From 0, just arriving, to 1, gone. */
  passed: number;
}

/** Who passes at this time on the clock, which all players share. */
export function visitAt(now: number): Visit | null {
  const seconds = now / 1_000;
  const turn = Math.floor(seconds / EVERY);
  const who = VISITORS[turn % VISITORS.length] ?? 'whale';
  const passed = (seconds - turn * EVERY) / LASTS[who];
  return passed > 1 ? null : { who, turn, passed };
}

/** Whether someone has only just set out; later, they would appear out of nowhere. */
export const setsOut = ({ passed }: Visit) => passed < 0.05;
