import { playerRange } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { shootout } from './rules';
import { summaryOf } from './score';
import {
  answers,
  givesIn,
  plays,
  refused,
  type TestSeat,
  table,
  waits,
  who,
} from './testing';
import type { Role, ShootoutState } from './types';
import { viewFor } from './view';

const cowtown = { cowtown: true };
const gone = { out: true };

const rolesOf = (s: ShootoutState) =>
  Object.values(s.people)
    .map((p) => p.role)
    .sort();

/** `by` shoots `at`, who is on their last life and lets it go. */
function kills(s: ShootoutState, by: string, at: string): ShootoutState {
  let hit = plays(s, by, 'shot', { target: at });
  while (hit.won === null && waits(hit).endsWith(` ${at}`)) hit = givesIn(hit, at);
  return hit;
}

describe('how many can play', () => {
  it('is four to seven, and three to eight with Cowtown', () => {
    expect(playerRange(shootout, {})).toEqual({ min: 4, max: 7 });
    expect(playerRange(shootout, cowtown)).toEqual({ min: 3, max: 8 });
    expect([shootout.minPlayers, shootout.maxPlayers]).toEqual([3, 8]);
  });
});

describe('a game for eight', () => {
  const eight = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  it('deals a second renegade', () => {
    const s = shootout.create(eight, 'eight', cowtown);
    expect(rolesOf(s)).toEqual<Role[]>([
      'deputy',
      'deputy',
      'outlaw',
      'outlaw',
      'outlaw',
      'renegade',
      'renegade',
      'sheriff',
    ]);
  });

  const end = (cy: TestSeat) =>
    table({
      ben: { role: 'renegade', hand: ['shot'] },
      ana: { role: 'sheriff', lives: 1 },
      cy: { role: 'renegade', ...cy },
      dana: { role: 'deputy', ...gone },
      eve: { role: 'deputy', ...gone },
      finn: { role: 'outlaw', ...gone },
      gus: { role: 'outlaw', ...gone },
      hana: { role: 'outlaw', ...gone },
    });

  it('gives the outlaws the win when the sheriff falls to two renegades', () => {
    expect(kills(end({}), 'ben', 'ana').won).toEqual({
      side: 'outlaws',
      players: ['finn', 'gus', 'hana'],
    });
  });

  it('gives the win to the one renegade left standing, not the other', () => {
    expect(kills(end(gone), 'ben', 'ana').won).toEqual({
      side: 'renegade',
      players: ['ben'],
    });
  });
});

describe('a game for three', () => {
  it('deals a deputy, an outlaw and a renegade, and the deputy begins', () => {
    const s = shootout.create(['a', 'b', 'c'], 'three', cowtown);
    expect(rolesOf(s)).toEqual<Role[]>(['deputy', 'outlaw', 'renegade']);
    const deputy = s.players.find((id) => who(s, id).role === 'deputy');
    expect(s.turn.player).toBe(deputy);
    for (const id of s.players) {
      // Nobody is the sheriff, so nobody gets a life more.
      expect(who(s, id).maxLives).toBeLessThanOrEqual(4);
    }
  });

  it('shows everyone who everyone is', () => {
    const s = shootout.create(['a', 'b', 'c'], 'three', cowtown);
    const seen = viewFor(s, 'a');
    expect(Object.values(seen.people).map((p) => p.role)).not.toContain(null);
  });

  const three = (seats: Partial<Record<'dee' | 'otto' | 'rene', TestSeat>> = {}) =>
    table({
      dee: { role: 'deputy', hand: ['shot', 'jail'], ...seats.dee },
      otto: { role: 'outlaw', lives: 1, ...seats.otto },
      rene: { role: 'renegade', lives: 1, ...seats.rene },
    });

  it('is won at once by putting out your own target yourself', () => {
    expect(kills(three(), 'dee', 'rene').won).toEqual({ side: 'law', players: ['dee'] });
  });

  it('goes on when someone else’s target falls, and rewards every kill', () => {
    const s = kills(three(), 'dee', 'otto');
    expect(s.won).toBeNull();
    // Three cards for the kill, beside the jail still in hand.
    expect(who(s, 'dee').hand).toHaveLength(4);
    expect(waits(s)).toBe('play dee');
  });

  it('counts a duel for whoever wins it, whoever called it', () => {
    const calls = (target: 'otto' | 'rene') =>
      answers(
        plays(
          three({
            dee: { lives: 1, hand: ['duel'] },
            [target]: { hand: ['shot'] },
          }),
          'dee',
          'duel',
          { target },
        ),
        target,
        'shot',
      );
    // The deputy is the outlaw's target, not the renegade's.
    expect(calls('otto').won).toEqual({ side: 'outlaws', players: ['otto'] });
    const s = calls('rene');
    expect(s.won).toBeNull();
    expect(who(s, 'rene').hand).toHaveLength(3);
  });

  it('is won by the last one standing once a target fell to someone else', () => {
    const later = kills(
      table({
        rene: { role: 'renegade', hand: ['shot'] },
        dee: { role: 'deputy', lives: 1 },
        otto: { role: 'outlaw', ...gone },
      }),
      'rene',
      'dee',
    );
    expect(later.won).toEqual({ side: 'renegade', players: ['rene'] });
  });

  it('lets anyone be jailed, as there is no sheriff', () => {
    expect(
      refused(three(), 'dee', {
        type: 'play',
        card: who(three(), 'dee').hand[1] ?? '',
        target: 'otto',
      }),
    ).toBeNull();
  });

  it('passes the badge around without a badge to pass', () => {
    const first = shootout.create(['a', 'b', 'c'], 'three', cowtown);
    const carried = shootout.carryOver?.(first, null) ?? null;
    const next = shootout.create(
      ['a', 'b', 'c'],
      'again',
      { ...cowtown, around: true },
      carried,
    );
    expect(rolesOf(next)).toEqual<Role[]>(['deputy', 'outlaw', 'renegade']);
  });

  it('remembers that nobody was the sheriff', () => {
    const s = shootout.create(['a', 'b', 'c'], 'three', cowtown);
    expect(summaryOf({ ...s, won: { side: 'law', players: ['a'] } })?.sheriff).toBeNull();
  });
});
