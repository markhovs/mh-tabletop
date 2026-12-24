import { createRng } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { asCards, none, only, plus, total } from './goods';
import { skyfolk } from './rules';
import { Game } from './testing';
import type { Goods, SkyfolkState } from './types';

/**
 * The same game with everything changed that `viewer` must not know: what the
 * others hold and stole from each other, and the cards still to come.
 */
function changed(s: SkyfolkState, viewer: string | null, seed: string): SkyfolkState {
  const rng = createRng(seed);
  const others = s.players.filter((p) => p !== viewer);
  const goods = rng.shuffle(others.flatMap((p) => asCards(s.hands[p] ?? none())));
  const kinds = rng.shuffle([
    ...others.flatMap((p) => (s.cards[p] ?? []).map((card) => card.kind)),
    ...s.deck,
  ]);
  const hands = { ...s.hands };
  const cards = { ...s.cards };
  for (const p of others) {
    hands[p] = goods
      .splice(0, total(s.hands[p] ?? none()))
      .reduce<Goods>((sum, good) => plus(sum, only(good)), none());
    cards[p] = kinds
      .splice(0, s.cards[p]?.length ?? 0)
      .map((kind) => ({ kind, turn: rng.int(9) }));
  }
  return {
    ...s,
    seed: `other-${seed}`,
    moves: s.moves + 1,
    hands,
    cards,
    deck: kinds,
    happened: s.happened.map((what) =>
      what.type === 'stolen' && what.by !== viewer && what.from !== viewer
        ? { ...what, good: rng.int(2) === 0 ? 0 : 4 }
        : what,
    ),
  };
}

describe('what someone sees', () => {
  it('is their own goods and cards, and only how many the others have', () => {
    const g = new Game({
      hands: { p1: [1, 0, 2, 0, 0], p2: [0, 0, 0, 5, 0] },
      cards: { p1: ['bell-tower'], p2: ['windfall', 'gathering'] },
    });
    expect(g.view('p1')).toMatchObject({
      hand: [1, 0, 2, 0, 0],
      cards: [{ kind: 'bell-tower', fresh: false }],
      holds: { p1: { goods: 3, cards: 1 }, p2: { goods: 5, cards: 2 } },
      // A landmark is a secret until the end, also in your own points.
      points: { p1: 0, p2: 0 },
    });
    expect(g.view(null)).toMatchObject({ hand: null, cards: null });
  });

  it('is what was stolen only for the two it is about', () => {
    const g = new Game({
      step: { kind: 'storm' },
      cottages: { p2: [18] },
      hands: { p2: [0, 0, 0, 3, 0] },
    }).do('p1', { type: 'storm', to: 9 });
    const good = (viewer: string | null) => {
      const stolen = g.view(viewer).happened.find((h) => h.type === 'stolen');
      return stolen?.type === 'stolen' ? stolen.good : undefined;
    };
    expect([good('p1'), good('p2'), good('p3'), good(null)]).toEqual([3, 3, null, null]);
  });

  it('is not how much the supply has, beyond what one can take', () => {
    const g = new Game({ hands: { p2: [19, 18, 17, 1, 0] } });
    expect(g.view('p1').stock).toEqual([0, 1, 2, 2, 2]);
  });

  it('shows which cards were bought this turn', () => {
    const g = new Game({ hands: { p1: [0, 0, 1, 1, 1] }, deck: ['windfall'] });
    g.do('p1', { type: 'buy' });
    expect(g.view('p1').cards).toEqual([{ kind: 'windfall', fresh: true }]);
  });
});

it('tells nobody anything they must not know, in whole games', () => {
  let compared = 0;
  for (let g = 0; g < 6; g++) {
    const rng = createRng(`secrets:${g}`);
    const players = ['p1', 'p2', 'p3', 'p4'].slice(0, 3 + (g % 2));
    let state = skyfolk.create(players, `secrets-${g}`, {});
    while (skyfolk.result(state) === null) {
      if (state.moves % 5 === 0)
        for (const viewer of [...players, null]) {
          const other = changed(state, viewer, `${g}:${compared}`);
          expect(skyfolk.viewFor(other, viewer)).toEqual(skyfolk.viewFor(state, viewer));
          compared++;
        }
      const player = skyfolk.activePlayers(state)[0] ?? '';
      const legal = skyfolk.legalIntents(state, player);
      const next = skyfolk.apply(state, player, legal[rng.int(legal.length)] as never);
      if (!next.ok) throw new Error(next.error.message);
      state = next.state;
    }
  }
  expect(compared).toBeGreaterThan(1_000);
});
