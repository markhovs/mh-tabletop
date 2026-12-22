import type { GameOptions, PlayerId } from '@mh-tabletop/platform';
import { fuzzGame } from '@mh-tabletop/platform/testing';
import { expect } from 'vitest';

import { type EventDeck, events } from './content/events';
import { buildDeck } from './deck';
import { setsOf } from './options';
import { shootout } from './rules';
import { allCards } from './testing';
import type { EventId, Intent, ShootoutState } from './types';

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
      if (!dying) expect(p.lives, id).toBeGreaterThanOrEqual(p.ghost === true ? 0 : 1);
    }
  }
  if (s.won !== null) return;
  for (const id of shootout.activePlayers(s)) {
    const move = shootout.autoMove?.(s, id);
    if (move === undefined) throw new Error('no automatic move');
    expect(shootout.apply(s, id, move).ok, JSON.stringify(move)).toBe(true);
  }
}

/** The rules, checking everything that has to hold after each move they allow. */
export const checked = (deck: readonly string[], rules = shootout) => ({
  ...rules,
  apply(s: ShootoutState, id: PlayerId, intent: Intent) {
    const result = rules.apply(s, id, intent);
    if (result.ok) check(result.state, deck);
    return result;
  },
});

/** The rules, with one event coming round after round. */
const withEvent = (event: EventId) => ({
  ...shootout,
  create(players: readonly PlayerId[], seed: string, chosen: GameOptions) {
    const s = shootout.create(players, `${seed}:${event}`, chosen);
    if (s.events !== null) s.events.coming = Array(40).fill(event);
    return s;
  },
});

/** The events of one deck. */
export const eventsOf = (deck: EventDeck) =>
  (Object.keys(events) as EventId[]).filter((id) => events[id].deck === deck);

/** Plays random games of three sizes with one event in force round after round. */
export function fuzzEvent(event: EventId): void {
  for (const [players, cowtown] of [
    [3, true],
    [5, false],
    [8, true],
  ] as const) {
    const options = { events: 'town', cowtown };
    const deck = buildDeck(false, setsOf(options)).sort();
    fuzzGame(checked(deck, withEvent(event)), {
      games: 6,
      players,
      seed: `event-${players}`,
      options,
    });
  }
}
