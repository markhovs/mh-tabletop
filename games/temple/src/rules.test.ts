import { describe, expect, it } from 'vitest';

import { temple } from './index';
import type { Chamber, TempleState } from './types';

const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const begin = (n: number, seed = 'temple') => temple.create(people(n), seed, {});

function act(
  state: TempleState,
  player: string,
  intent: Parameters<typeof temple.apply>[2],
) {
  const result = temple.apply(state, player, intent);
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}
const everyoneReady = (state: TempleState) =>
  state.players.reduce((s, p) => act(s, p, { type: 'ready' }), state);

/** Opens a chamber of someone other than the key's holder: one with `wanted` in it. */
function open(state: TempleState, wanted: Chamber) {
  for (const of of state.players.filter((p) => p !== state.key)) {
    const door = (state.doors[of] ?? []).findIndex((d) => !d.open && d.holds === wanted);
    if (door !== -1) return act(state, state.key, { type: 'open', of, door });
  }
  throw new Error(`nobody else has ${wanted}`);
}
/** Puts these chambers behind everyone's doors, the first player's first. */
function hide(state: TempleState, ...chambers: Chamber[]): TempleState {
  const left = [...chambers];
  return {
    ...state,
    doors: Object.fromEntries(
      state.players.map((p) => [
        p,
        (state.doors[p] ?? []).map(() => ({
          holds: left.shift() ?? ('empty' as const),
          open: false,
        })),
      ]),
    ),
  };
}
const behind = (state: TempleState) =>
  Object.values(state.doors).flatMap((doors) => doors.map((d) => d.holds));
const count = <T>(all: readonly T[], one: T) => all.filter((x) => x === one).length;
const nobodysTurn = (state: TempleState) => temple.activePlayers(state).length === 0;

/** The rulebook's tables: adventurers, guardians, empty, gold, fire. */
const RULEBOOK = {
  3: [2, 2, 8, 5, 2],
  4: [3, 2, 12, 6, 2],
  5: [3, 2, 16, 7, 2],
  6: [4, 2, 20, 8, 2],
  7: [5, 3, 26, 7, 2],
  8: [6, 3, 30, 8, 2],
  9: [6, 3, 34, 9, 2],
  10: [7, 4, 37, 10, 3],
} as const;

describe.each(Object.entries(RULEBOOK))('a game for %s', (many, numbers) => {
  const n = Number(many);
  const [adventurers, guardians, empty, gold, fire] = numbers;

  it('hides the chambers the rulebook asks for, five for everyone', () => {
    const state = begin(n);
    const all = behind(state);
    expect([count(all, 'empty'), count(all, 'gold'), count(all, 'fire')]).toEqual([
      empty,
      gold,
      fire,
    ]);
    for (const p of people(n)) expect(state.doors[p]).toHaveLength(5);
  });

  it('deals real role cards, the spare one too', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const roles = Object.values(begin(n, `roles-${i}`).roles);
      expect(roles).toHaveLength(n);
      seen.add(count(roles, 'guardian'));
    }
    const spare = adventurers + guardians - n;
    expect([...seen].sort()).toEqual(
      spare === 0 ? [guardians] : [guardians - 1, guardians],
    );
  });
});

describe('faces', () => {
  it('differ between any two of a kind, and are dealt by chance', () => {
    const first = new Set<number | undefined>();
    for (let i = 0; i < 200; i++) {
      const { roles, faces, players } = begin(10, `faces-${i}`);
      for (const [role, many] of [
        ['adventurer', 7],
        ['guardian', 4],
      ] as const) {
        const theirs = players
          .filter((p) => roles[p] === role)
          .map((p) => faces[p] ?? -1);
        expect(new Set(theirs).size).toBe(theirs.length);
        expect(theirs.every((face) => face >= 0 && face < many)).toBe(true);
      }
      first.add(faces.p1);
    }
    expect(first.size).toBe(7);
  });
});

describe('a round', () => {
  it('begins with everyone looking at what they have', () => {
    let state = begin(4);
    expect(temple.activePlayers(state)).toEqual(people(4));
    expect(
      temple.apply(state, state.key, { type: 'open', of: 'p1', door: 0 }),
    ).toMatchObject({ ok: false, error: { code: 'still_looking' } });
    state = act(state, 'p2', { type: 'ready' });
    expect(temple.activePlayers(state)).toEqual(['p1', 'p3', 'p4']);
    expect(temple.apply(state, 'p2', { type: 'ready' })).toMatchObject({ ok: false });
    for (const p of ['p1', 'p3', 'p4']) state = act(state, p, { type: 'ready' });
    expect(temple.activePlayers(state)).toEqual([state.key]);
  });

  it('gives the key to whoever’s chamber was opened', () => {
    const state = everyoneReady(begin(4));
    const of = state.players.find((p) => p !== state.key) ?? '';
    const next = act(state, state.key, { type: 'open', of, door: 2 });
    expect(next.key).toBe(of);
    expect(next.doors[of]?.map((d) => d.open)).toEqual([
      false,
      false,
      true,
      false,
      false,
    ]);
  });

  it('lets only the key open, never a chamber of one’s own, one opened or one not there', () => {
    let state = everyoneReady(begin(4));
    const [a = '', b = ''] = state.players.filter((p) => p !== state.key);
    const refused = (player: string, of: string, door: number) => {
      const result = temple.apply(state, player, { type: 'open', of, door });
      return result.ok ? 'opened' : result.error.code;
    };
    expect(refused(a, b, 0)).toBe('no_key');
    expect(refused(state.key, state.key, 0)).toBe('own_chamber');
    expect(refused(state.key, a, 5)).toBe('no_such_door');
    expect(refused(state.key, 'stranger', 0)).toBe('no_such_door');
    expect(refused(state.key, 'constructor', 0)).toBe('no_such_door');
    const first = state.key;
    state = hide(state);
    state = act(state, first, { type: 'open', of: a, door: 1 });
    state = act(state, a, { type: 'open', of: b, door: 0 });
    expect(refused(b, a, 1)).toBe('already_open');
  });

  it('is over after as many openings as players: what was opened is gone, the rest is dealt anew', () => {
    let state = everyoneReady(begin(5));
    const before = behind(state);
    const found: Chamber[] = [];
    for (let i = 0; i < 5; i++) {
      expect(state.round).toBe(1);
      state = open(state, count(behind(state), 'empty') > 0 ? 'empty' : 'gold');
      found.push('empty');
    }
    expect(state.round).toBe(2);
    expect(temple.activePlayers(state)).toEqual(people(5));
    for (const p of people(5)) {
      expect(state.doors[p]).toHaveLength(4);
      expect(state.doors[p]?.some((d) => d.open)).toBe(false);
    }
    expect([...behind(state), ...found].sort()).toEqual(before.sort());
  });

  it('leaves the key where it was for the next one', () => {
    let state = everyoneReady(begin(3));
    for (let i = 0; i < 2; i++) state = open(state, 'empty');
    const of = state.players.find((p) => p !== state.key) ?? '';
    const door = (state.doors[of] ?? []).findIndex((d) => !d.open);
    state = act(state, state.key, { type: 'open', of, door });
    expect([state.round, state.key]).toEqual([2, of]);
  });
});

describe('the end', () => {
  const winners = (state: TempleState) => temple.result(state)?.winners.toSorted();
  const side = (state: TempleState, role: 'adventurer' | 'guardian') =>
    state.players.filter((p) => state.roles[p] === role).toSorted();

  it('comes at once with the last gold: the adventurers win', () => {
    let state = everyoneReady(begin(5));
    state = hide(state, 'empty', 'empty', 'empty', 'empty', 'empty');
    state = { ...state, found: { ...state.found, gold: state.total.gold - 1 } };
    const of = state.players.find((p) => p !== state.key) ?? '';
    const doors = { ...state.doors, [of]: [{ holds: 'gold' as const, open: false }] };
    state = act({ ...state, doors }, state.key, { type: 'open', of, door: 0 });
    expect(state.over).toEqual({ side: 'adventurer', why: 'gold' });
    expect(winners(state)).toEqual(side(state, 'adventurer'));
    expect(nobodysTurn(state)).toBe(true);
    expect(temple.apply(state, state.key, { type: 'ready' }).ok).toBe(false);
  });

  it('comes at once with the last fire: the guardians win', () => {
    let state = everyoneReady(begin(10));
    for (let i = 0; i < 3; i++) {
      expect(temple.result(state)).toBeNull();
      const of = state.players.find((p) => p !== state.key) ?? '';
      const doors = { ...state.doors, [of]: [{ holds: 'fire' as const, open: false }] };
      state = act({ ...state, doors }, state.key, { type: 'open', of, door: 0 });
    }
    expect(state.over).toEqual({ side: 'guardian', why: 'fire' });
    expect(winners(state)).toEqual(side(state, 'guardian'));
  });

  it('comes after four rounds of five, four, three and two chambers: the guardians win', () => {
    let state = begin(6);
    for (const chambers of [5, 4, 3, 2]) {
      expect(state.doors.p1).toHaveLength(chambers);
      state = everyoneReady(state);
      for (let i = 0; i < 6; i++) state = open(hide(state), 'empty');
    }
    expect(state.over).toEqual({ side: 'guardian', why: 'time' });
    expect(state.round).toBe(4);
  });

  it('is won with the last gold on the very last opening', () => {
    let state = begin(3);
    for (let round = 1; round <= 4; round++) {
      state = everyoneReady(state);
      for (let i = 0; i < 3; i++) {
        if (round === 4 && i === 2) {
          state = { ...state, found: { ...state.found, gold: state.total.gold - 1 } };
          const all = Array.from({ length: 6 }, () => 'gold' as const);
          state = open(hide(state, ...all), 'gold');
        } else state = open(hide(state), 'empty');
      }
    }
    expect(state.over).toEqual({ side: 'adventurer', why: 'gold' });
  });
});

describe('the first key', () => {
  it('goes to anyone in the first game at a table', () => {
    const keys = new Set(Array.from({ length: 100 }, (_, i) => begin(4, `k${i}`).key));
    expect([...keys].sort()).toEqual(people(4));
  });

  it('goes to whoever opened the last gold in the game before', () => {
    let state = everyoneReady(begin(4));
    const finder = state.key;
    state = open(state, 'gold');
    state = open(state, 'empty');
    const carried = temple.carryOver?.(state, null);
    expect(carried).toEqual({ goldBy: finder });
    for (let i = 0; i < 10; i++)
      expect(temple.create(people(4), `next-${i}`, {}, carried).key).toBe(finder);
  });

  it('is remembered through a game without gold, and is anyone’s once they left', () => {
    expect(temple.carryOver?.(begin(4), { goldBy: 'p3' })).toEqual({ goldBy: 'p3' });
    expect(temple.carryOver?.(begin(4), null)).toEqual({ goldBy: null });
    const keys = new Set(
      Array.from(
        { length: 60 },
        (_, i) => temple.create(people(3), `g${i}`, {}, { goldBy: 'gone' }).key,
      ),
    );
    expect(keys.size).toBe(3);
  });
});

describe('for someone who is away', () => {
  it('says ready, then opens any chamber that may be opened', () => {
    let state = begin(4);
    expect(temple.autoMove?.(state, 'p1')).toEqual({ type: 'ready' });
    state = everyoneReady(state);
    const chosen = new Set<string>();
    for (let moves = 0; moves < 300; moves++) {
      const move = temple.autoMove?.({ ...state, moves }, state.key);
      if (move?.type !== 'open') throw new Error('it opens a chamber');
      expect(temple.legalIntents(state, state.key)).toContainEqual(move);
      chosen.add(`${move.of}:${move.door}`);
    }
    expect(chosen.size).toBe(15);
  });
});

describe('the turn', () => {
  it('is one for everyone who looks, and a new one for every opening', () => {
    let state = begin(4);
    const looking = temple.turnKey(state);
    state = act(state, 'p1', { type: 'ready' });
    expect(temple.turnKey(state)).toBe(looking);
    const keys = new Set([looking]);
    for (const p of ['p2', 'p3', 'p4']) state = act(state, p, { type: 'ready' });
    for (let i = 0; i < 4; i++) {
      keys.add(temple.turnKey(state));
      state = open(hide(state), 'empty');
    }
    keys.add(temple.turnKey(state));
    expect(keys.size).toBe(6);
  });
});

describe('what the score keeps', () => {
  it('is who won, why, and who the guardians were', () => {
    let state = everyoneReady(begin(5));
    expect(temple.summarize?.(state)).toBeNull();
    state = { ...state, found: { ...state.found, fire: state.total.fire - 1 } };
    state = open(
      hide(state, ...Array.from({ length: 25 }, () => 'fire' as const)),
      'fire',
    );
    expect(temple.summarize?.(state)).toEqual({
      side: 'guardian',
      why: 'fire',
      guardians: state.players.filter((p) => state.roles[p] === 'guardian'),
    });
  });
});
