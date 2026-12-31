import { createRng } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { layMap } from './board';
import { boxFor } from './content';
import { placesFor } from './island';
import { autoMove } from './legal';
import { chartOf } from './maps';
import { skyfolk } from './rules';
import { openPoints } from './state';
import { Game } from './testing';
import type { Gift, Goods } from './types';

type Given = NonNullable<ConstructorParameters<typeof Game>[0]>;
type At = readonly [row: number, place: number, side: number];

const CHART = chartOf('lanterns-4');
const hex = (row: number, place: number) => (CHART.starts[row] ?? 0) + place;
const edge = ([row, place, side]: At) =>
  CHART.land.hexes[hex(row, place)]?.edges[side] ?? -1;
const corner = ([row, place, side]: At) =>
  CHART.land.hexes[hex(row, place)]?.corners[side] ?? -1;
const RICH: Goods = [3, 3, 3, 3, 3];

/** The map as it is drawn, with nothing on it but what is given. */
function on(given: Given = {}) {
  const { count = 4 } = given;
  const names = Array.from({ length: count }, (_, i) => `p${i + 1}`);
  const { board, storm, raider, hidden, gifts, lanterns, kept, deck } = skyfolk.create(
    names,
    'lost',
    { map: 'lanterns', board: 'first' },
  );
  if (!raider || !hidden || !gifts || !lanterns || !kept) throw new Error('not there');
  const laid = { board, storm, raider, hidden, gifts, lanterns, kept, deck };
  return new Game({ ...laid, ...given, count });
}

/** A home on the coast above, and an airship from it to the golden garden there. */
const HOME = corner([2, 1, 0]);
const WAY = edge([1, 0, 4]);
const BY_THE_LANTERN = edge([0, 0, 3]);
/** The edges around the golden garden, from the one where the way arrives. */
const [TO_CARD, CARD, HARBOUR, LANTERN] = [
  edge([0, 0, 2]),
  edge([0, 0, 1]),
  edge([0, 0, 0]),
  edge([0, 0, 5]),
];
const line = (...edges: number[]) => Object.fromEntries(edges.map((at) => [at, 'p1']));
const start = (given: Given = {}) =>
  on({
    cottages: { p1: [HOME] },
    hands: { p1: RICH },
    airships: line(WAY, TO_CARD),
    ...given,
  });
const fly = (at: number) => ({ type: 'build', what: 'airship', at }) as const;

describe('what lies around the small islands', () => {
  it('is 8 lanterns, 4 cards and 6 harbours, and for six players 10, 6 and 8', () => {
    for (const [count, kinds] of [
      [3, [8, 4, 6]],
      [4, [8, 4, 6]],
      [5, [10, 6, 8]],
      [6, [10, 6, 8]],
    ] as const) {
      const names = Array.from({ length: count }, (_, i) => `p${i + 1}`);
      const s = skyfolk.create(names, 'count', { map: 'lanterns' });
      const gifts = Object.values(s.gifts ?? {});
      expect(
        ['lantern', 'card', 'harbour'].map(
          (kind) => gifts.filter((gift) => gift.kind === kind).length,
        ),
      ).toEqual(kinds);
      // The cards come from the top of the pile.
      expect(s.hidden?.cards).toHaveLength(kinds[1]);
      expect(s.deck.length + kinds[1]).toBe(boxFor(count).deck.length);
      expect(s.board.harbours).toEqual([]);
    }
  });

  it('lies on the coast of islands without numbers, each in a place of its own', () => {
    for (const map of ['lanterns-4', 'lanterns-6'] as const) {
      const { land, plan } = chartOf(map);
      const { board, gifts = {} } = layMap(createRng(map), map, 'first');
      const places = Object.keys(gifts).map(Number);
      expect(places).toHaveLength(
        plan.harbours.length +
          (plan.lost?.lanterns.length ?? 0) +
          (plan.lost?.cards.length ?? 0),
      );
      for (const at of places) {
        const around = (land.edges[at]?.hexes ?? []).map((h) => board.gardens[h]);
        const ground = around.filter((garden) => (garden?.kind ?? 'golden') === 'golden');
        expect(ground).toHaveLength(1);
        expect(ground[0]?.number).toBeNull();
      }
    }
  });

  it('keeps the same cards aside when the host has it laid again', () => {
    const first = skyfolk.create(['a', 'b', 'c'], 'again', { map: 'lanterns' });
    const again = skyfolk.apply(first, 'a', { type: 'again' });
    if (!again.ok) throw new Error(again.error.message);
    expect(again.state.hidden?.cards).toEqual(first.hidden?.cards);
    expect(again.state.deck).toEqual(first.deck);
    expect(again.state.board).not.toEqual(first.board);
  });

  it('shows that there are cards, and never which', () => {
    const view = start().view('p1');
    expect(view.gifts?.[CARD]).toEqual({ kind: 'card' });
    expect(view).not.toHaveProperty('hidden');
  });
});

describe('the small islands', () => {
  it('have no homes, not first ones nor later ones', () => {
    const s = skyfolk.create(['a', 'b', 'c'], 'first', { map: 'lanterns' });
    const placing = { ...s, turn: 'a', step: { kind: 'cottage', placed: 0 } as const };
    for (const intent of skyfolk.legalIntents(placing, 'a')) {
      if (intent.type !== 'place') throw new Error(intent.type);
      const { hexes = [] } = CHART.land.corners[intent.at] ?? {};
      expect(hexes.some((h) => (s.board.gardens[h]?.number ?? null) !== null)).toBe(true);
    }
    const game = start({ airships: line(WAY, TO_CARD, BY_THE_LANTERN) });
    const far = corner([0, 0, 2]);
    expect(placesFor(game.state, 'p1', 'cottage')).not.toContain(far);
    expect(game.refusal('p1', { type: 'build', what: 'cottage', at: far })).toBe(
      'no_place',
    );
  });

  it('are nowhere for the storm to go, though it begins on one', () => {
    const game = start({ step: { kind: 'storm' } });
    expect(game.state.board.gardens[game.state.storm]?.number).toBeNull();
    expect(game.refusal('p1', { type: 'storm', to: hex(0, 0) })).toBe('nowhere');
    const to = skyfolk
      .legalIntents(game.state, 'p1')
      .flatMap((intent) => (intent.type === 'storm' ? [intent.to] : []));
    expect(to).toHaveLength(18);
    expect(autoMove(game.state, 'p1')).toMatchObject({ type: 'storm' });
    game.do('p1', { type: 'storm', to: hex(3, 0) });
    expect(game.state.storm).toBe(hex(3, 0));
  });
});

describe('an airship that gets there', () => {
  it('takes a lantern, which is a point', () => {
    const game = start({ airships: line(WAY, BY_THE_LANTERN, edge([0, 0, 4])) });
    const before = openPoints(game.state, 'p1');
    game.do('p1', fly(LANTERN));
    expect(game.state.lanterns).toEqual({ p1: 1, p2: 0, p3: 0, p4: 0 });
    expect(openPoints(game.state, 'p1')).toBe(before + 1);
    expect(game.view('p2').points.p1).toBe(before + 1);
    expect(game.state.gifts?.[LANTERN]).toBeUndefined();
    expect(game.state.happened.at(-1)).toEqual({
      type: 'took',
      by: 'p1',
      at: LANTERN,
      gift: { kind: 'lantern' },
    });
    expect(game.step).toEqual({ kind: 'act' });
  });

  it('takes it when it moves there too', () => {
    const loose = edge([0, 0, 3]);
    const game = start({
      airships: line(WAY, TO_CARD, loose),
      hands: {},
    });
    game.do('p1', { type: 'sail', from: loose, to: CARD });
    expect(game.state.cards.p1).toHaveLength(1);
  });

  it('takes a card as if it was bought this turn', () => {
    const hidden = { places: [], numbers: [], cards: ['windfall' as const] };
    const game = start({ hidden });
    const pile = game.state.deck.length;
    game.do('p1', fly(CARD));
    expect(game.state.cards.p1).toEqual([{ kind: 'windfall', turn: 3 }]);
    expect(game.view('p1').cards).toEqual([{ kind: 'windfall', fresh: true }]);
    expect(game.state.deck).toHaveLength(pile);
    expect(game.state.hidden?.cards).toEqual([]);
    expect(
      game.refusal('p1', { type: 'play', card: 'windfall', goods: [2, 0, 0, 0, 0] }),
    ).toBe('not_playable');
    // Nobody else learns which.
    expect(JSON.stringify(game.view('p2'))).not.toContain('windfall');
  });

  it('wins at once with a landmark, or with a lantern, at 13 points', () => {
    const almost = { p1: 12, p2: 0, p3: 0, p4: 0 };
    const hidden = { places: [], numbers: [], cards: ['star-dome' as const] };
    const eleven = { ...almost, p1: 11 };
    expect(start({ hidden, lanterns: eleven }).do('p1', fly(CARD)).step).toEqual({
      kind: 'over',
      winner: 'p1',
    });
    const near = start({
      airships: line(WAY, BY_THE_LANTERN, edge([0, 0, 4])),
      lanterns: eleven,
    });
    expect(near.view('p1').goal).toBe(13);
    expect(near.do('p1', fly(LANTERN)).step.kind).toBe('over');
  });

  it('takes a harbour, which goes beside a home of theirs and trades at once', () => {
    const game = start({ airships: line(WAY, TO_CARD, CARD) });
    const gift = game.state.gifts?.[HARBOUR];
    if (gift?.kind !== 'harbour') throw new Error('no harbour');
    game.do('p1', fly(HARBOUR));
    expect(game.step).toEqual({ kind: 'moor', next: { kind: 'act' } });
    expect(game.state.kept?.p1).toEqual([gift.good]);
    expect(skyfolk.activePlayers(game.state)).toEqual(['p1']);
    const places = skyfolk
      .legalIntents(game.state, 'p1')
      .flatMap((intent) => (intent.type === 'place' ? [intent.at] : []));
    expect(places.toSorted()).toEqual([edge([2, 1, 0]), edge([2, 1, 5])].toSorted());
    // Not at the coast of the small island, nor before the harbour lies there.
    expect(game.refusal('p1', { type: 'place', at: edge([0, 1, 3]) })).toBe('taken');
    expect(game.refusal('p1', { type: 'end' })).toBe('not_now');
    game.do('p1', { type: 'place', at: edge([2, 1, 5]) });
    expect(game.state.board.harbours).toEqual([
      { edge: edge([2, 1, 5]), good: gift.good },
    ]);
    expect(game.state.kept?.p1).toEqual([]);
    expect(game.step).toEqual({ kind: 'act' });
    const price: Goods = [0, 0, 0, 0, 0];
    const good = gift.good ?? 0;
    price[good] = gift.good === null ? -3 : -2;
    price[good === 0 ? 1 : 0] = 1;
    game.state = { ...game.state, hands: { ...game.state.hands, p1: [4, 4, 4, 4, 4] } };
    expect(game.refusal('p1', { type: 'supply', trade: price })).toBeNull();
  });

  it('takes one with a free airship too, and then builds the other', () => {
    const game = start({
      airships: line(WAY, TO_CARD, CARD),
      step: { kind: 'bridges', left: 2 },
    });
    game.do('p1', fly(HARBOUR));
    expect(game.step).toEqual({ kind: 'moor', next: { kind: 'bridges', left: 1 } });
    game.do('p1', autoMove(game.state, 'p1'));
    expect(game.step).toEqual({ kind: 'bridges', left: 1 });
  });
});

describe('a harbour without a place', () => {
  const near = (good: 0 | 1 | 2 | 3 | 4 | null, at: At) => ({ good, edge: edge(at) });
  /** Both sides of the home are next to a harbour. */
  const crowded = (game: Game) => ({
    ...game.state.board,
    harbours: [near(3, [2, 0, 5]), near(4, [2, 2, 0])],
  });

  it('is kept until there is one', () => {
    const base = start();
    const game = start({
      airships: line(WAY, TO_CARD, CARD),
      board: crowded(base),
      hands: { p1: [9, 9, 9, 9, 9] },
      bridges: { p1: [edge([2, 1, 1]), edge([2, 1, 2]), edge([3, 0, 0])] },
    });
    game.do('p1', fly(HARBOUR));
    expect(game.step).toEqual({ kind: 'act' });
    expect(game.state.kept?.p1).toHaveLength(1);
    expect(game.view('p2').kept?.p1).toHaveLength(1);
    // A cottage inland changes nothing; one on the coast brings it into play.
    game.do('p1', { type: 'build', what: 'cottage', at: corner([3, 0, 1]) });
    expect(game.step).toEqual({ kind: 'moor', next: { kind: 'act' } });
  });

  it('is one of several to choose from', () => {
    const game = start({
      kept: { p1: [0, null], p2: [], p3: [], p4: [] },
      step: { kind: 'moor', next: { kind: 'act' } },
    });
    const at = edge([2, 1, 5]);
    expect(game.refusal('p1', { type: 'place', at, good: 4 })).toBe('not_yours');
    game.do('p1', { type: 'place', at, good: null });
    expect(game.state.board.harbours).toEqual([{ edge: at, good: null }]);
    // The other one has no place left beside that home.
    expect(game.state.kept?.p1).toEqual([0]);
    expect(game.step).toEqual({ kind: 'act' });
  });
});

it('keeps 5, 6, 8 and 9 away from the right end of the large island', () => {
  const ends = [hex(2, 5), hex(3, 5), hex(4, 5)];
  for (let i = 0; i < 40; i++)
    for (const board of ['free', 'balanced']) {
      const s = skyfolk.create(['a', 'b', 'c'], `end-${i}`, { map: 'lanterns', board });
      for (const at of ends)
        expect([5, 6, 8, 9]).not.toContain(s.board.gardens[at]?.number);
      // Only the large island is laid anew.
      s.board.gardens.forEach((garden, at) => {
        const place = CHART.places[at] ?? '';
        if (place.length === 1) expect(garden.number).toBeNull();
      });
      expect(s.board.gardens[hex(0, 0)]?.kind).toBe('golden');
    }
});

it('lays the harbours by chance even where the rest is as it is drawn', () => {
  const goods = (seed: string) =>
    Object.values(
      skyfolk.create(['a', 'b', 'c'], seed, { map: 'lanterns', board: 'first' }).gifts ??
        {},
    ).map((gift: Gift) => JSON.stringify(gift));
  expect(new Set(['a', 'b', 'c', 'd'].map((seed) => goods(seed).join())).size).toBe(4);
});
