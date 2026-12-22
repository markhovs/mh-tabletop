/** What a game for this many players is played with. */
export interface Setup {
  /** Role cards; where there is one more than there are players, one stays unseen. */
  adventurers: number;
  guardians: number;
  /** Chambers, five for everyone. */
  gold: number;
  fire: number;
  empty: number;
}

export const setups: Readonly<Record<number, Setup>> = {
  3: { adventurers: 2, guardians: 2, gold: 5, fire: 2, empty: 8 },
  4: { adventurers: 3, guardians: 2, gold: 6, fire: 2, empty: 12 },
  5: { adventurers: 3, guardians: 2, gold: 7, fire: 2, empty: 16 },
  6: { adventurers: 4, guardians: 2, gold: 8, fire: 2, empty: 20 },
  7: { adventurers: 5, guardians: 3, gold: 7, fire: 2, empty: 26 },
  8: { adventurers: 6, guardians: 3, gold: 8, fire: 2, empty: 30 },
  9: { adventurers: 6, guardians: 3, gold: 9, fire: 2, empty: 34 },
  10: { adventurers: 7, guardians: 4, gold: 10, fire: 3, empty: 37 },
};

/** How many portraits there are of each role: enough for the largest game. */
export const FACES = { adventurer: 7, guardian: 4 } as const;

/** How many chambers everyone has in each round. */
export const ROUNDS = [5, 4, 3, 2] as const;
