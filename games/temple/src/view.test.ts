import { createRng } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { temple } from './index';
import type { TempleState } from './types';

const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

/**
 * The same game with everything changed that `viewer` must not know: which of
 * their own closed doors hides what, what others have behind theirs, and who
 * the others are. Each still closed chamber stays in the temple.
 */
function changed(state: TempleState, viewer: string | null, seed: string): TempleState {
  const rng = createRng(seed);
  const others = state.players.filter((p) => p !== viewer);
  const doors = { ...state.doors };
  const deal = (owners: readonly string[]) => {
    const closed = owners.flatMap((p) => (doors[p] ?? []).filter((d) => !d.open));
    const mixed = rng.shuffle(closed.map((d) => d.holds));
    for (const p of owners)
      doors[p] = (doors[p] ?? []).map((d) =>
        d.open ? d : { ...d, holds: mixed.shift() ?? d.holds },
      );
  };
  if (viewer !== null) deal([viewer]);
  deal(others);
  const roles = { ...state.roles };
  const faces = { ...state.faces };
  for (const p of others) {
    roles[p] = rng.int(2) === 0 ? 'guardian' : 'adventurer';
    faces[p] = rng.int(4);
  }
  return { ...state, seed: `other-${seed}`, doors, roles, faces };
}

describe('what someone sees', () => {
  it('is their role and what they have, but not behind which door', () => {
    const state = temple.create(people(5), 'view', {});
    const view = temple.viewFor(state, 'p2');
    const holds = (state.doors.p2 ?? []).map((d) => d.holds);
    expect(view.role).toBe(state.roles.p2);
    expect(view.face).toBe(state.faces.p2);
    expect(view.holds).toEqual({
      gold: holds.filter((h) => h === 'gold').length,
      fire: holds.filter((h) => h === 'fire').length,
      empty: holds.filter((h) => h === 'empty').length,
    });
    expect(view.doors.p2).toEqual([null, null, null, null, null]);
  });

  it('is nobody’s role and nobody’s chambers for a watcher', () => {
    const view = temple.viewFor(temple.create(people(5), 'view', {}), null);
    expect([view.role, view.face, view.holds]).toEqual([null, null, null]);
  });

  it('is what was found, by whom, at whose place, in every round so far', () => {
    let state = temple.create(people(3), 'found', {});
    for (let round = 1; round <= 2; round++) {
      for (const p of people(3)) {
        const next = temple.apply(state, p, { type: 'ready' });
        if (next.ok) state = next.state;
      }
      for (let i = 0; i < 3 && state.over === null; i++) {
        const intent = temple.legalIntents(state, state.key)[0];
        if (intent?.type !== 'open') throw new Error('there is a door to open');
        const holds = state.doors[intent.of]?.[intent.door]?.holds;
        const by = state.key;
        const next = temple.apply(state, by, intent);
        if (!next.ok) throw new Error(next.error.message);
        state = next.state;
        expect(temple.viewFor(state, null).opened.at(-1)).toEqual({
          round,
          by,
          of: intent.of,
          door: intent.door,
          found: holds,
        });
      }
    }
  });

  it('is everyone’s role once it is over, and not before', () => {
    let state = temple.create(people(4), 'roles', {});
    expect(temple.viewFor(state, 'p1').over).toBeNull();
    state = { ...state, over: { side: 'guardian', why: 'time' } };
    expect(temple.viewFor(state, null).over).toEqual({
      side: 'guardian',
      why: 'time',
      roles: state.roles,
      faces: state.faces,
    });
  });
});

it('tells nobody anything they must not know, from the first look to the last opening', () => {
  let compared = 0;
  for (let g = 0; g < 80; g++) {
    const rng = createRng(`secrets:${g}`);
    let state = temple.create(people(3 + (g % 8)), `secrets-${g}`, {});
    while (state.over === null) {
      for (const viewer of [...state.players, null]) {
        const other = changed(state, viewer, `${g}:${compared}`);
        expect(temple.viewFor(other, viewer)).toEqual(temple.viewFor(state, viewer));
        compared++;
      }
      const active = temple.activePlayers(state);
      const player = active[rng.int(active.length)] ?? '';
      const legal = temple.legalIntents(state, player);
      const next = temple.apply(
        state,
        player,
        legal[rng.int(legal.length)] ?? { type: 'ready' },
      );
      if (!next.ok) throw new Error(next.error.message);
      state = next.state;
    }
  }
  expect(compared).toBeGreaterThan(5000);
});
