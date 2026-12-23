import { createRng } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { mutiny } from './rules';
import { Game } from './testing';
import type { Character, MutinyState } from './types';

const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

/**
 * The same game with everything changed that `viewer` must not know: what the
 * others hold, what they drew or picked, and what is left in the deck.
 */
function changed(state: MutinyState, viewer: string | null, seed: string): MutinyState {
  const rng = createRng(seed);
  const others = state.players.filter((p) => p !== viewer);
  const theirs = state.turn !== viewer && state.step.kind === 'exchange';
  const drawn = theirs && state.step.kind === 'exchange' ? state.step.drawn : [];
  const pool = rng.shuffle<Character>([
    ...others.flatMap((p) =>
      (state.hands[p] ?? []).filter((c) => !c.lost).map((c) => c.who),
    ),
    ...drawn,
    ...state.deck,
  ]);
  const hands = { ...state.hands };
  for (const p of others)
    hands[p] = (hands[p] ?? []).map((c) =>
      c.lost ? c : { ...c, who: pool.pop() ?? c.who },
    );
  return {
    ...state,
    seed: `other-${seed}`,
    hands,
    picks: Object.fromEntries(Object.keys(state.picks).map((p) => [p, 'envoy'])),
    step:
      state.step.kind === 'exchange' && theirs
        ? { ...state.step, drawn: pool.splice(0, 2) }
        : state.step,
    deck: pool,
  };
}

describe('what someone sees', () => {
  it('is their own crew, and only backs of everyone else’s', () => {
    const { state } = new Game({ hands: ['q -s', 'm v', 'e e'] });
    const view = mutiny.viewFor(state, 'p1');
    expect(view.hand).toEqual([
      { who: 'quartermaster', lost: false },
      { who: 'saboteur', lost: true },
    ]);
    expect(view.cards).toEqual({
      p1: [null, 'saboteur'],
      p2: [null, null],
      p3: [null, null],
    });
    expect(mutiny.viewFor(state, null).hand).toBeNull();
  });

  it('is what they drew, and nobody else’s', () => {
    const g = new Game({ hands: ['v s', 'm v', 'e e'] });
    g.do('p1', { type: 'act', act: 'exchange' }).pass();
    expect(mutiny.viewFor(g.state, 'p1').drawn).toHaveLength(2);
    expect(mutiny.viewFor(g.state, 'p2').drawn).toBeNull();
    expect(mutiny.viewFor(g.state, null).drawn).toBeNull();
  });

  it('is not what the winner was left with', () => {
    const g = new Game({ hands: ['e s', '-m v'], cells: [7] });
    g.do('p1', { type: 'act', act: 'airlock', at: 'p2' });
    expect(mutiny.viewFor(g.state, 'p2').cards.p1).toEqual([null, null]);
  });
});

it.each([false, true])(
  'tells nobody anything they must not know, in whole games (choosing first: %s)',
  (pick) => {
    let compared = 0;
    for (let g = 0; g < 90; g++) {
      const rng = createRng(`secrets:${g}`);
      const count = pick ? 2 : 2 + (g % 5);
      let state = mutiny.create(people(count), `secrets-${g}`, { pick });
      while (mutiny.result(state) === null) {
        for (const viewer of [...state.players, null]) {
          const other = changed(state, viewer, `${g}:${compared}`);
          expect(mutiny.viewFor(other, viewer)).toEqual(mutiny.viewFor(state, viewer));
          compared++;
        }
        const active = mutiny.activePlayers(state);
        const player = active[rng.int(active.length)] ?? '';
        const legal = mutiny.legalIntents(state, player);
        const intent = legal[rng.int(legal.length)];
        if (intent === undefined) throw new Error(`${player} can do nothing`);
        const next = mutiny.apply(state, player, intent);
        if (!next.ok) throw new Error(next.error.message);
        state = next.state;
      }
    }
    expect(compared).toBeGreaterThan(3000);
  },
);
