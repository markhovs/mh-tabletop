import { describe, expect, it } from 'vitest';

import { NOBODY } from '../content';
import { SIDES, SIGNS, sideOf } from './people';

describe('the colours', () => {
  it('are six, each with a sign of its own', () => {
    expect(SIDES).toHaveLength(6);
    expect(new Set(SIDES.map(({ colour }) => colour)).size).toBe(6);
    expect(new Set(SIDES.map(({ sign }) => SIGNS[sign])).size).toBe(6);
  });

  it('go by the place in the turn order', () => {
    const players = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(players.map((id) => sideOf(players, id))).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('leave homes that are nobody’s the one that is not played', () => {
    expect(sideOf(['a', 'b', 'c', 'd', 'e'], NOBODY)).toBe(5);
  });
});
