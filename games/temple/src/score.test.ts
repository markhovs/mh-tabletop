import type { FinishedGame } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { asGuardian, sidesOf } from './score';

const game = (number: number, summary: unknown): FinishedGame => ({
  number,
  players: [
    { id: 'ana', name: 'Ana' },
    { id: 'ben', name: 'Ben' },
    { id: 'cy', name: 'Cy' },
  ],
  winners: [],
  summary,
});
const games = [
  game(1, { side: 'guardian', why: 'fire', guardians: ['ana'] }),
  game(2, { side: 'adventurer', why: 'gold', guardians: ['ana', 'ben'] }),
  game(3, { side: 'guardian', why: 'time', guardians: ['ana'] }),
  // Kept by some other version, or not at all.
  game(4, null),
  game(5, { side: 'owls', guardians: ['ana'] }),
  game(6, { side: 'guardian', guardians: 'ana' }),
];

describe('the score', () => {
  it('counts how often each side won', () => {
    expect(sidesOf(games)).toEqual({ adventurer: 1, guardian: 2 });
  });

  it('counts how often someone was a guardian, and won', () => {
    expect(asGuardian(games, 'ana')).toEqual({ games: 3, won: 2 });
    expect(asGuardian(games, 'ben')).toEqual({ games: 1, won: 0 });
    expect(asGuardian(games, 'cy')).toEqual({ games: 0, won: 0 });
  });
});
