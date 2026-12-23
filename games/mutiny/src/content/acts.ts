import type { Act, Character } from '../types';

export interface ActRule {
  /** What it costs, paid when it is announced. */
  cost: number;
  /** Whether it is done to someone. */
  at: boolean;
  /** Who can do it; `null` when anyone can. */
  who: Character | null;
  /** Who can stop it. */
  stoppedBy: readonly Character[];
}

export const RULES: Readonly<Record<Act, ActRule>> = {
  income: { cost: 0, at: false, who: null, stoppedBy: [] },
  supply: { cost: 0, at: false, who: null, stoppedBy: ['quartermaster'] },
  airlock: { cost: 7, at: true, who: null, stoppedBy: [] },
  tax: { cost: 0, at: false, who: 'quartermaster', stoppedBy: [] },
  sabotage: { cost: 3, at: true, who: 'saboteur', stoppedBy: ['engineer'] },
  steal: { cost: 0, at: true, who: 'smuggler', stoppedBy: ['smuggler', 'envoy'] },
  exchange: { cost: 0, at: false, who: 'envoy', stoppedBy: [] },
};

/** What income, a supply drop and the tax bring, and the most a theft does. */
export const CELLS = { start: 2, income: 1, supply: 2, tax: 3, steal: 2 } as const;

/** With this many cells at the start of a turn, only the airlock is left. */
export const TOO_MANY = 10;

/** How many there are of each character. */
export const COPIES = 3;
