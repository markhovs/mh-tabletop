import { createRng } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { averageDots, harboursOf, isBalanced, layBoard } from './board';
import { DECK, dots, GARDENS, NUMBERS } from './content';
import { firstFlight, firstHomes } from './first-flight';
import { growsAt } from './island';
import { cornerOf, edgeOf, ISLAND, inwards } from './land';
import type { Board } from './types';

const laid = (balanced: boolean, count = 300) =>
  Array.from({ length: count }, (_, i) => layBoard(createRng(`board-${i}`), balanced));

const inOrder = (list: readonly (number | null)[]) =>
  [...list].map(Number).sort((a, b) => a - b);

/** Pairs of gardens side by side. */
const pairs = ISLAND.edges.filter((e) => e.hexes.length === 2).map((e) => e.hexes);
const redsTouch = ({ gardens }: Board) =>
  pairs.some((pair) =>
    pair.every((hex) => gardens[hex]?.number === 6 || gardens[hex]?.number === 8),
  );

describe('the island', () => {
  it('has nineteen gardens, 54 corners, 72 edges and a coast of 30', () => {
    expect(ISLAND.hexes).toHaveLength(19);
    expect(ISLAND.corners).toHaveLength(54);
    expect(ISLAND.edges).toHaveLength(72);
    expect(new Set(ISLAND.coast).size).toBe(30);
  });

  it('goes round to the middle from each corner, past every garden once', () => {
    for (let corner = 0; corner < 6; corner++) {
      const path = inwards(corner);
      expect(inOrder(path)).toEqual(ISLAND.hexes.map((_, i) => i));
      expect(path.at(-1)).toBe(9);
      const together = path.slice(1).map((hex, i) => [hex, path[i] ?? -1]);
      for (const [a, b] of together)
        expect(
          pairs.some((pair) => pair.includes(a ?? -1) && pair.includes(b ?? -1)),
        ).toBe(true);
    }
    // Counterclockwise from the upper right.
    expect(inwards(0).slice(0, 5)).toEqual([2, 1, 0, 3, 7]);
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
    expect(GARDENS).toHaveLength(19);
  });

  it('has its numbers in their order from one of the corners', () => {
    const corners = laid(false).map(({ gardens }) =>
      [0, 1, 2, 3, 4, 5].findIndex((corner) => {
        const numbers = inwards(corner).flatMap((hex) => gardens[hex]?.number ?? []);
        return numbers.every((n, i) => n === NUMBERS[i]);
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
      const ends = harbours.flatMap((h) => edgeOf(h.edge).ends);
      expect(new Set(ends).size).toBe(18);
      for (const { edge } of harbours) expect(edgeOf(edge).hexes).toHaveLength(1);
    }
  });

  it('has the harbours of the first flight where its coast has them', () => {
    const places = firstFlight.harbours.map((h) => [
      ISLAND.coast.indexOf(h.edge),
      h.good,
    ]);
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
          harbours.filter((h) => Math.floor(ISLAND.coast.indexOf(h.edge) / 5) === piece)
            .length,
      );
    const seen = new Set(laid(false).map((board) => onPiece(board).join('')));
    expect(seen.size).toBeGreaterThan(15);
    for (const counts of seen) expect([...counts].sort().join('')).toBe('111222');
    // Joined by their own ends, the pieces with one and with two take turns.
    expect(onPiece({ gardens: [], harbours: harboursOf([0, 1, 2, 3, 4, 5]) })).toEqual([
      1, 2, 1, 2, 1, 2,
    ]);
  });
});

describe('a balanced island', () => {
  it('has no three alike together, and fair numbers for every good', () => {
    for (const { gardens } of laid(true)) {
      for (const { hexes } of ISLAND.corners)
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
    expect(isBalanced(firstFlight.gardens)).toBe(true);
    expect(redsTouch(firstFlight)).toBe(false);
  });

  it('starts everyone with the same chances and all five goods', () => {
    const homes = firstHomes(4);
    expect(homes).toHaveLength(4);
    const cottages = homes.flat().map((h) => h.cottage);
    const bridges = homes.flat().map((h) => h.bridge);
    expect(new Set(bridges).size).toBe(8);
    for (const at of cottages)
      expect(cornerOf(at).next.some((n) => cottages.includes(n))).toBe(false);
    for (const own of homes) {
      const around = own.flatMap(({ cottage }) => cornerOf(cottage).hexes);
      const all = around.reduce(
        (sum, hex) => sum + dots(firstFlight.gardens[hex]?.number ?? null),
        0,
      );
      expect(all).toBe(20);
      expect(new Set(around.map((hex) => firstFlight.gardens[hex]?.good)).size).toBe(5);
      expect(new Set(growsAt({ board: firstFlight }, own[1].cottage)).size).toBe(3);
      for (const { cottage, bridge } of own)
        expect(edgeOf(bridge).ends).toContain(cottage);
    }
  });
});

it('has 14 Stormcallers, two of each other card and five landmarks', () => {
  const count = (kind: string) => DECK.filter((card) => card === kind).length;
  expect(DECK).toHaveLength(25);
  expect(['stormcaller', 'builders', 'windfall', 'gathering'].map(count)).toEqual([
    14, 2, 2, 2,
  ]);
});
