/** One great waterfall off the coast of the island, and a thin one beside it. */
import { type BufferGeometry, Group } from 'three';

import { landOf } from '../../../maps';
import type { Board } from '../../../types';
import type { Materials } from '../materials';
import { bridgeAt, gardenAt, groundAt } from '../places';
import { at, ball, carve, chanceFrom, lump, paint } from '../sculpt';
import { add } from './shapes';
import { fall, type Waters } from './water';

/** Where each should be, to the left of where you look from; and how large it is. */
const FALLS = [
  { turn: -0.3, wide: 0.8, deep: 4.4, out: 0.5, misty: true },
  { turn: -0.62, wide: 0.2, deep: 2.3, out: 0.25, misty: false },
] as const;
const STONES = 9;

const between = (a: number, b: number) =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** The edges of the coast without a harbour: where they are, and which way they look. */
function coast(board: Board) {
  const land = landOf(board);
  const taken = new Set(board.harbours.map(({ edge }) => edge));
  return land.edges.flatMap((_, edge) => {
    const [hex, other] = groundAt(board, edge);
    // Where clouds open, there may be land instead of the coast.
    const clouded = land.edges[edge]?.hexes.some(
      (beside) => board.gardens[beside]?.kind === 'clouds',
    );
    if (clouded || other !== undefined || hex === undefined || taken.has(edge)) return [];
    const [{ x, z }, garden] = [bridgeAt(land, edge), gardenAt(land, hex)];
    return [
      { x, z, out: Math.atan2(x - garden.x, z - garden.z), around: Math.atan2(x, z) },
    ];
  });
}

export function makeFalls(
  board: Board,
  around: number,
  puffs: number,
  { land }: Materials,
  waters: Waters,
): Group {
  const all = new Group();
  const chance = chanceFrom(4242);
  let free = coast(board);
  for (const { turn, wide, deep, out, misty } of FALLS) {
    const wish = around + turn;
    const off = (edge: (typeof free)[number]) =>
      between(edge.around, wish) + between(edge.out, wish) * 0.4;
    const [best] = free.toSorted((a, b) => off(a) - off(b));
    if (best === undefined) break;
    free = free.filter((edge) => edge !== best);

    const group = new Group();
    group.position.set(best.x, -0.13, best.z);
    group.rotation.y = best.out;
    all.add(group);
    const stones: BufferGeometry[] = [];
    for (let i = 0; i < STONES; i++) {
      const a = (i / (STONES - 1)) * Math.PI;
      const last = i === 0 || i === STONES - 1;
      stones.push(
        at(
          paint(
            lump(ball(0.1 + chance(0.05), 1), 0.16, 3),
            i % 2 ? '#7d6a62' : '#94806f',
            0.1,
            '#a99a80',
          ),
          Math.cos(a) * wide * 0.62,
          -0.04 + Math.sin(a) * 0.055 - (last ? 0.08 : 0),
          chance(0.04),
        ),
      );
    }
    for (const side of [-1, 1])
      stones.push(
        at(
          paint(lump(ball(0.07, 1), 0.1, 4), '#6f9a4c', 0.1, '#9cc45f'),
          side * wide * 0.66,
          0.02,
          0.05,
        ),
      );
    add(group, carve(stones, 0.8), land);
    fall(group, waters, { wide, deep, out, puffs: misty ? puffs : 0 }, chance);
  }
  return all;
}
