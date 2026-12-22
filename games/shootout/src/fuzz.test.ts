import type { PlayerId } from '@mh-tabletop/platform';
import { fuzzGame } from '@mh-tabletop/platform/testing';
import { describe, expect, it } from 'vitest';

import { buildDeck } from './deck';
import { setsOf } from './options';
import { shootout } from './rules';
import { allCards } from './testing';
import type { Intent, ShootoutState } from './types';

/** What has to hold after every move, whatever happened. */
function check(s: ShootoutState, deck: readonly string[]): void {
  expect(allCards(s).sort()).toEqual(deck);
  for (const [id, p] of Object.entries(s.people)) {
    // Two heirs take what the fallen left one card at a time.
    const shared = s.steps.some((step) => step.t === 'inherit' && step.from === id);
    if (p.out && shared) {
      expect(p.lives, id).toBe(0);
    } else if (p.out) {
      expect([p.lives, p.hand, p.table], id).toEqual([0, [], []]);
    } else {
      expect(p.lives, id).toBeLessThanOrEqual(p.maxLives);
      const dying = s.steps.some(
        (step) => step.t === 'last-chance' && step.player === id,
      );
      if (!dying) expect(p.lives, id).toBeGreaterThan(0);
    }
  }
  if (s.won !== null) return;
  for (const id of shootout.activePlayers(s)) {
    const move = shootout.autoMove?.(s, id);
    if (move === undefined) throw new Error('no automatic move');
    expect(shootout.apply(s, id, move).ok, JSON.stringify(move)).toBe(true);
  }
}

describe('random games', () => {
  it.each([
    [4, false, false],
    [5, false, false],
    [6, false, false],
    [7, false, false],
    [5, true, false],
    [3, false, true],
    [4, false, true],
    [5, false, true],
    [6, false, true],
    [7, false, true],
    [8, false, true],
    [6, true, true],
  ])(
    'with %i players (simple: %s, Cowtown: %s) lose no card, finish, and replay exactly',
    (players, simple, cowtown) => {
      const options = { simple, cowtown };
      const deck = buildDeck(simple, setsOf(options)).sort();
      const checked = {
        ...shootout,
        apply(s: ShootoutState, id: PlayerId, intent: Intent) {
          const result = shootout.apply(s, id, intent);
          if (result.ok) check(result.state, deck);
          return result;
        },
      };
      expect(() =>
        fuzzGame(checked, {
          games: 60,
          players,
          seed: `shootout-${players}${cowtown ? '-cowtown' : ''}`,
          options,
        }),
      ).not.toThrow();
    },
  );
});
