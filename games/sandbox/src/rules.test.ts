import { createRng, type GameOptions } from '@mh-tabletop/platform';
import { assertNoLeaks } from '@mh-tabletop/platform/testing';
import { describe, expect, it } from 'vitest';

import { cardValue, sandboxGame } from './index';
import type { SandboxState } from './types';

const four = ['p1', 'p2', 'p3', 'p4'];

function must(
  state: SandboxState,
  player: string,
  intent: Parameters<typeof sandboxGame.apply>[2],
) {
  const result = sandboxGame.apply(state, player, intent);
  if (!result.ok) throw new Error(result.error.message);
  return result.state;
}

describe('sandbox deal', () => {
  it('is the same for the same seed and differs between seeds', () => {
    expect(sandboxGame.create(four, 'seed-a', {})).toEqual(
      sandboxGame.create(four, 'seed-a', {}),
    );
    expect(sandboxGame.create(four, 'seed-a', {}).hands).not.toEqual(
      sandboxGame.create(four, 'seed-b', {}).hands,
    );
  });

  it('gives four players three distinct cards each', () => {
    const state = sandboxGame.create(four, 'deal', {});
    const dealt = four.flatMap((p) => state.hands[p] ?? []);
    expect(dealt).toHaveLength(12);
    expect(new Set(dealt).size).toBe(12);
    expect(state.deck).toHaveLength(28);
  });
});

describe('sandbox moves', () => {
  it('refuses a card that is not in hand', () => {
    const state = sandboxGame.create(four, 'moves', {});
    const foreign = state.hands.p2?.[0] ?? '';
    const result = sandboxGame.apply(state, 'p1', { type: 'play', card: foreign });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('not_in_hand');
  });

  it('refuses a move out of turn', () => {
    const state = sandboxGame.create(four, 'moves', {});
    const result = sandboxGame.apply(state, 'p2', { type: 'pass' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('not_your_turn');
  });

  it('draws a replacement after a play', () => {
    const state = sandboxGame.create(four, 'moves', {});
    const card = state.hands.p1?.[0] ?? '';
    const next = must(state, 'p1', { type: 'play', card });
    expect(next.hands.p1).toHaveLength(3);
    expect(next.hands.p1).not.toContain(card);
    expect(next.played.p1).toEqual([card]);
  });

  it('auto-moves by passing', () => {
    expect(sandboxGame.autoMove?.(sandboxGame.create(four, 'auto', {}), 'p1')).toEqual({
      type: 'pass',
    });
  });
});

describe('sandbox game end', () => {
  it('ends after three rounds and the highest total wins', () => {
    let state = sandboxGame.create(four, 'full', {});
    let moves = 0;
    while (sandboxGame.result(state) === null) {
      const player = sandboxGame.activePlayers(state)[0] ?? '';
      const card = state.hands[player]?.[0];
      state = must(state, player, card ? { type: 'play', card } : { type: 'pass' });
      moves++;
    }
    expect(moves).toBe(12);
    const totals = four.map((p) =>
      (state.played[p] ?? []).reduce((s, c) => s + cardValue(c), 0),
    );
    const best = Math.max(...totals);
    expect(sandboxGame.result(state)?.winners).toEqual(
      four.filter((_, i) => totals[i] === best),
    );
    expect(sandboxGame.activePlayers(state)).toEqual([]);
  });
});

describe('sandbox views', () => {
  it('never show one player another player’s hand', () => {
    for (let g = 0; g < 100; g++) {
      const rng = createRng(`leak:${g}`);
      let state = sandboxGame.create(four, `leak-${g}`, {});
      const check = () => {
        for (const owner of four) {
          const secrets = sandboxGame.secretsOf?.(state, owner) ?? [];
          for (const viewer of [...four.filter((p) => p !== owner), null]) {
            assertNoLeaks(sandboxGame.viewFor(state, viewer), secrets);
          }
        }
      };
      check();
      while (sandboxGame.result(state) === null) {
        const player = sandboxGame.activePlayers(state)[0] ?? '';
        const legal = sandboxGame.legalIntents(state, player);
        state = must(state, player, legal[rng.int(legal.length)] ?? { type: 'pass' });
        check();
      }
    }
  });

  it('show the viewer their own hand and only counts for others', () => {
    const state = sandboxGame.create(four, 'view', {});
    const view = sandboxGame.viewFor(state, 'p1');
    expect(view.hand).toEqual(state.hands.p1);
    expect(view.handCounts).toEqual({ p1: 3, p2: 3, p3: 3, p4: 3 });
    expect(sandboxGame.viewFor(state, null).hand).toEqual([]);
  });
});

describe('sandbox rounds', () => {
  const movesWith = (options: GameOptions) => {
    let state = sandboxGame.create(four, 'rounds', options);
    let moves = 0;
    for (; sandboxGame.result(state) === null; moves++) {
      state = must(state, sandboxGame.activePlayers(state)[0] ?? '', { type: 'pass' });
    }
    return moves;
  };

  it('plays as many as chosen, three by default', () => {
    expect(movesWith({})).toBe(12);
    expect(movesWith({ rounds: 1 })).toBe(4);
    expect(movesWith({ rounds: 5 })).toBe(20);
  });

  it('never shows a round past the last', () => {
    let state = sandboxGame.create(['p1', 'p2'], 'last', { rounds: 1 });
    state = must(state, 'p1', { type: 'pass' });
    state = must(state, 'p2', { type: 'pass' });
    expect(sandboxGame.viewFor(state, 'p1').round).toBe(1);
  });

  it('goes on with a game saved before rounds could be chosen', () => {
    const { rounds: _, ...older } = sandboxGame.create(four, 'older', {});
    let state = older as SandboxState;
    for (let i = 0; i < 12; i++) {
      expect(sandboxGame.result(state)).toBeNull();
      state = must(state, sandboxGame.activePlayers(state)[0] ?? '', { type: 'pass' });
    }
    expect(sandboxGame.result(state)).not.toBeNull();
  });
});

describe('sandbox log', () => {
  it('records each play and pass, newest last, and shows it to everyone', () => {
    let state = sandboxGame.create(four, 'log', {});
    const card = state.hands.p1?.[0] ?? '';
    state = must(state, 'p1', { type: 'play', card });
    state = must(state, 'p2', { type: 'pass' });
    const expected = [
      { move: 0, seatId: 'p1', card },
      { move: 1, seatId: 'p2', card: null },
    ];
    expect(state.log).toEqual(expected);
    expect(sandboxGame.viewFor(state, 'p3').log).toEqual(expected);
    expect(sandboxGame.viewFor(state, null).log).toEqual(expected);
  });

  it('keeps only the last 10 entries', () => {
    let state = sandboxGame.create(four, 'long', {});
    for (let i = 0; i < 12; i++) {
      const [player] = sandboxGame.activePlayers(state);
      state = must(state, player ?? '', { type: 'pass' });
    }
    expect(state.log).toHaveLength(10);
    expect(state.log.at(-1)).toEqual({ move: 11, seatId: 'p4', card: null });
  });
});
