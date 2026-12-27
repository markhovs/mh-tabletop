import { createRng } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { averageDots, harboursOf, isBalanced, layBoard } from './board';
import { boxFor, COASTS, dots } from './content';
import { firstFlight } from './first-flight';
import { growsAt } from './island';
import { cornerOf, edgeOf, LARGE, type Land, SMALL } from './land';
import { landOf } from './maps';
import type { Board } from './types';

const laid = (balanced: boolean, count = 300, players = 4) =>
  Array.from({ length: count }, (_, i) =>
    layBoard(createRng(`board-${i}`), balanced, players),
  );

const inOrder = (list: readonly (number | null)[]) =>
  [...list].map(Number).sort((a, b) => a - b);

const first = firstFlight(4);

/** Pairs of gardens side by side. */
const pairsOf = (land: Land) =>
  land.edges.filter((e) => e.hexes.length === 2).map((e) => e.hexes);
const redsTouch = ({ gardens }: Board) =>
  pairsOf(landOf({ gardens })).some((pair) =>
    pair.every((hex) => gardens[hex]?.number === 6 || gardens[hex]?.number === 8),
  );

describe('the island', () => {
  it('has nineteen gardens, 54 corners, 72 edges and a coast of 30', () => {
    expect(SMALL.hexes).toHaveLength(19);
    expect(SMALL.corners).toHaveLength(54);
    expect(SMALL.edges).toHaveLength(72);
    expect(new Set(SMALL.coast).size).toBe(30);
  });

  it('goes round to the middle from each corner, past every garden once', () => {
    for (let corner = 0; corner < 6; corner++) {
      const path = SMALL.inwards[corner] ?? [];
      expect(inOrder(path)).toEqual(SMALL.hexes.map((_, i) => i));
      expect(path.at(-1)).toBe(9);
      const together = path.slice(1).map((hex, i) => [hex, path[i] ?? -1]);
      for (const [a, b] of together)
        expect(
          pairsOf(SMALL).some((pair) => pair.includes(a ?? -1) && pair.includes(b ?? -1)),
        ).toBe(true);
    }
    // Counterclockwise from the upper right.
    expect(SMALL.inwards[0]?.slice(0, 5)).toEqual([2, 1, 0, 3, 7]);
  });
});

describe('what lies on it', () => {
  it('is 4 bloomwood, 3 amber, 4 silk, 4 sunseed, 3 skyglass and the Hollow Isle', () => {
    for (const { gardens } of laid(false, 20)) {
      const count = (good: number | null) =>
        gardens.filter((g) => g.good === good).length;
      expect([0, 1, 2, 3, 4, null].map(count)).toEqual([4, 3, 4, 4, 3, 1]);
      expect(gardens.filter((g) => g.number === null).map((g) => g.good)).toEqual([null]);
      expect(inOrder(gardens.flatMap((g) => g.number ?? []))).toEqual([
        2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12,
      ]);
    }
    expect(boxFor(4).gardens).toHaveLength(19);
  });

  it('has its numbers in their order from one of the corners', () => {
    const corners = laid(false).map(({ gardens }) =>
      [0, 1, 2, 3, 4, 5].findIndex((corner) => {
        const numbers = (SMALL.inwards[corner] ?? []).flatMap(
          (hex) => gardens[hex]?.number ?? [],
        );
        return numbers.every((n, i) => n === boxFor(4).numbers[i]);
      }),
    );
    expect(new Set(corners)).toEqual(new Set([0, 1, 2, 3, 4, 5]));
  });

  it('never has a 6 or 8 beside another', () => {
    expect([...laid(false), ...laid(true)].filter(redsTouch)).toEqual([]);
  });

  it('has four harbours for anything and one for each good, never at one corner', () => {
    for (const { harbours } of laid(false)) {
      expect(harbours.filter((h) => h.good === null)).toHaveLength(4);
      expect(inOrder(harbours.flatMap((h) => h.good ?? []))).toEqual([0, 1, 2, 3, 4]);
      const ends = harbours.flatMap((h) => edgeOf(SMALL, h.edge).ends);
      expect(new Set(ends).size).toBe(18);
      for (const { edge } of harbours) expect(edgeOf(SMALL, edge).hexes).toHaveLength(1);
    }
  });

  it('has the harbours of the first flight where its coast has them', () => {
    const places = first.board.harbours.map((h) => [SMALL.coast.indexOf(h.edge), h.good]);
    expect(places).toEqual([
      [2, 4],
      [6, 3],
      [9, null],
      [12, 0],
      [16, 1],
      [19, null],
      [22, null],
      [26, 2],
      [29, null],
    ]);
  });

  it('puts the coast together in any order, two harbours to every other piece or not', () => {
    const onPiece = ({ harbours }: Board) =>
      [0, 1, 2, 3, 4, 5].map(
        (piece) =>
          harbours.filter((h) => Math.floor(SMALL.coast.indexOf(h.edge) / 5) === piece)
            .length,
      );
    const seen = new Set(laid(false).map((board) => onPiece(board).join('')));
    expect(seen.size).toBeGreaterThan(15);
    for (const counts of seen) expect([...counts].sort().join('')).toBe('111222');
    // Joined by their own ends, the pieces with one and with two take turns.
    expect(
      onPiece({
        gardens: [],
        harbours: harboursOf([], boxFor(4), { long: [0, 1, 2, 3, 4, 5], short: [] }),
      }),
    ).toEqual([1, 2, 1, 2, 1, 2]);
  });
});

describe('a balanced island', () => {
  it('has no three alike together, and fair numbers for every good', () => {
    for (const { gardens } of laid(true)) {
      for (const { hexes } of SMALL.corners)
        if (hexes.length === 3)
          expect(new Set(hexes.map((h) => gardens[h]?.good)).size).toBeGreaterThan(1);
      for (const good of [0, 1, 2, 3, 4] as const) {
        expect(averageDots(gardens, good)).toBeGreaterThanOrEqual(2.5);
        expect(averageDots(gardens, good)).toBeLessThanOrEqual(4);
      }
    }
  });

  it('is not what the dice of chance usually lay', () => {
    const fair = laid(false).filter((b) => isBalanced(b.gardens)).length;
    expect(fair).toBeLessThan(150);
  });
});

describe('the first flight', () => {
  it('is a fair island', () => {
    expect(isBalanced(first.board.gardens)).toBe(true);
    expect(redsTouch(first.board)).toBe(false);
  });

  it('starts everyone with the same chances and all five goods', () => {
    const homes = first.homes;
    expect(homes).toHaveLength(4);
    const cottages = homes.flat().map((h) => h.cottage);
    const bridges = homes.flat().map((h) => h.bridge);
    expect(new Set(bridges).size).toBe(8);
    for (const at of cottages)
      expect(cornerOf(SMALL, at).next.some((n) => cottages.includes(n))).toBe(false);
    for (const own of homes) {
      const around = own.flatMap(({ cottage }) => cornerOf(SMALL, cottage).hexes);
      const all = around.reduce(
        (sum, hex) => sum + dots(first.board.gardens[hex]?.number ?? null),
        0,
      );
      expect(all).toBe(20);
      expect(new Set(around.map((hex) => first.board.gardens[hex]?.good)).size).toBe(5);
      expect(new Set(growsAt({ board: first.board }, own[1].cottage)).size).toBe(3);
      for (const { cottage, bridge } of own)
        expect(edgeOf(SMALL, bridge).ends).toContain(cottage);
    }
  });
});

it('has 14 Stormcallers, two of each other card and five landmarks, and more for six', () => {
  const counts = (players: number) => {
    const { deck } = boxFor(players);
    const kinds = ['stormcaller', 'builders', 'windfall', 'gathering'];
    return [deck.length, ...kinds.map((kind) => deck.filter((c) => c === kind).length)];
  };
  expect(counts(3)).toEqual([25, 14, 2, 2, 2]);
  expect(counts(4)).toEqual([25, 14, 2, 2, 2]);
  expect(counts(5)).toEqual([34, 20, 3, 3, 3]);
  expect(counts(6)).toEqual([34, 20, 3, 3, 3]);
  expect([boxFor(4).supply, boxFor(5).supply]).toEqual([19, 24]);
});

describe('the island for five or six', () => {
  const large = (balanced: boolean, count = 200) => [
    ...laid(balanced, count, 5),
    ...laid(balanced, count, 6),
  ];

  it('has thirty gardens in rows of 3, 4, 5, 6, 5, 4 and 3, around the middle', () => {
    const rows = Map.groupBy(LARGE.hexes, ({ r }) => r);
    expect([...rows.values()].map((row) => row.length)).toEqual([3, 4, 5, 6, 5, 4, 3]);
    expect([LARGE.corners.length, LARGE.edges.length]).toEqual([80, 109]);
    expect(new Set(LARGE.coast).size).toBe(38);
    for (const axis of ['x', 'y'] as const)
      expect(LARGE.corners.reduce((sum, corner) => sum + corner[axis], 0)).toBe(0);
  });

  it('goes round to the middle from each corner, past every garden once', () => {
    const pairs = pairsOf(LARGE);
    expect(LARGE.inwards).toHaveLength(6);
    for (const path of LARGE.inwards) {
      expect(inOrder(path)).toEqual(LARGE.hexes.map((_, i) => i));
      path.slice(1).forEach((hex, i) => {
        const before = path[i] ?? -1;
        expect(pairs.some((p) => p.includes(hex) && p.includes(before))).toBe(true);
      });
    }
    const corners = LARGE.inwards.map(([corner]) => corner);
    expect(corners).toEqual([2, 0, 12, 27, 29, 17]);
  });

  it('is six of three goods, five of two, and two Hollow Isles', () => {
    for (const { gardens } of large(false, 20)) {
      const count = (good: number | null) =>
        gardens.filter((g) => g.good === good).length;
      expect([0, 1, 2, 3, 4, null].map(count)).toEqual([6, 5, 6, 6, 5, 2]);
      expect(gardens.filter((g) => g.number === null).map((g) => g.good)).toEqual([
        null,
        null,
      ]);
      expect(inOrder(gardens.flatMap((g) => g.number ?? []))).toEqual(
        [2, 3, 4, 5, 6, 8, 9, 10, 11, 12].flatMap((n) =>
          Array.from({ length: n === 2 || n === 12 ? 2 : 3 }, () => n),
        ),
      );
    }
  });

  it('has its numbers in their order from one of the corners, past the Hollow Isles', () => {
    const { numbers } = boxFor(6);
    const corners = large(false).map(({ gardens }) =>
      LARGE.inwards.findIndex((path) =>
        path
          .flatMap((hex) => gardens[hex]?.number ?? [])
          .every((n, i) => n === numbers[i]),
      ),
    );
    expect(new Set(corners)).toEqual(new Set([0, 1, 2, 3, 4, 5]));
  });

  it('has a coast of eleven harbours, of which two may meet at a corner', () => {
    const coast = boxFor(6).coast.reduce((sum, kind) => sum + COASTS[kind].length, 0);
    expect(coast).toBe(LARGE.coast.length);
    const together = new Set<number>();
    for (const { harbours } of large(false)) {
      const goods = harbours.map((h) => h.good);
      expect(goods.filter((good) => good === null)).toHaveLength(5);
      expect(inOrder(goods.filter((good) => good !== null))).toEqual([0, 1, 2, 2, 3, 4]);
      expect(new Set(harbours.map((h) => h.edge)).size).toBe(11);
      for (const { edge } of harbours) expect(edgeOf(LARGE, edge).hexes).toHaveLength(1);
      // Only a short piece may begin right where a long one ends.
      const ends = harbours.flatMap((h) => edgeOf(LARGE, h.edge).ends);
      together.add(22 - new Set(ends).size);
    }
    expect(together).toEqual(new Set([0, 1, 2]));
  });

  it('is fair when it is balanced', () => {
    expect(large(true).every(({ gardens }) => isBalanced(gardens))).toBe(true);
  });

  it('is on the first flight as it is drawn', () => {
    const { board, homes } = firstFlight(6);
    expect(firstFlight(5).board).toBe(board);
    expect(redsTouch(board)).toBe(false);
    const { gardens, numbers } = boxFor(6);
    expect(inOrder(board.gardens.map((g) => g.good ?? -1))).toEqual(
      inOrder(gardens.map((good) => good ?? -1)),
    );
    expect(inOrder(board.gardens.flatMap((g) => g.number ?? []))).toEqual(
      inOrder(numbers),
    );
    expect(board.harbours.map((h) => [LARGE.coast.indexOf(h.edge), h.good])).toEqual([
      [4, 4],
      [7, null],
      [10, 3],
      [13, null],
      [16, 0],
      [19, 2],
      [22, 1],
      [25, null],
      [30, null],
      [34, 2],
      [37, null],
    ]);
    // Everyone's first goods, one for each garden at their second cottage.
    const goods = homes.map(([, { cottage }]) => inOrder(growsAt({ board }, cottage)));
    expect(goods).toEqual([
      [2, 3, 4],
      [1, 2, 4],
      [0, 3, 4],
      [2, 3, 4],
      [0, 1, 2],
      [0, 3, 4],
    ]);
    const cottages = homes.flat().map((h) => h.cottage);
    expect(new Set(homes.flat().map((h) => h.bridge)).size).toBe(12);
    for (const { cottage, bridge } of homes.flat()) {
      expect(edgeOf(LARGE, bridge).ends).toContain(cottage);
      expect(cornerOf(LARGE, cottage).next.some((n) => cottages.includes(n))).toBe(false);
    }
  });
});
