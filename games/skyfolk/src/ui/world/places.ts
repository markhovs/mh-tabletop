/** Where the places of the island lie in the world. */
import { cornerOf, edgeOf, hexOf, type Land } from '../../land';
import { isGround, landOf } from '../../maps';
import type { Board, Gift } from '../../types';

/** A hex reaches 1 from its middle to its corners. */
const [HALF_WIDTH, QUARTER_HEIGHT] = [Math.sqrt(3) / 2, 0.5];
/** How far out a harbour floats, in steps from the middle of its hex to the edge. */
const HARBOUR = 0.62;
/** How much of that way what lies there keeps off the coast, for the airship to have its edge. */
const GIFT = 0.3;

export interface Spot {
  x: number;
  z: number;
}

const toWorld = ({ x, y }: { x: number; y: number }): Spot => ({
  x: x * HALF_WIDTH,
  z: y * QUARTER_HEIGHT,
});

export const gardenAt = (land: Land, hex: number): Spot => toWorld(hexOf(land, hex));
export const homeAt = (land: Land, corner: number): Spot =>
  toWorld(cornerOf(land, corner));

/** The garden that a spot lies in, or `null` off the coast. */
export function gardenNear(land: Land, { x, z }: Spot): number | null {
  let found: number | null = null;
  // No corner is further from the middle.
  let closest = 1;
  land.hexes.forEach((_, hex) => {
    const middle = gardenAt(land, hex);
    const distance = Math.hypot(middle.x - x, middle.z - z);
    if (distance >= closest) return;
    closest = distance;
    found = hex;
  });
  return found;
}

/** The middle of an edge, and how a bridge across it is turned. */
export function bridgeAt(land: Land, edge: number): Spot & { turn: number } {
  const [a, b] = edgeOf(land, edge).ends.map((corner) => homeAt(land, corner)) as [
    Spot,
    Spot,
  ];
  return {
    x: (a.x + b.x) / 2,
    z: (a.z + b.z) / 2,
    turn: -Math.atan2(b.z - a.z, b.x - a.x),
  };
}

/** The gardens beside an edge: one of them, and it is a coast. */
export const groundAt = (board: Board, edge: number): number[] =>
  edgeOf(landOf(board), edge).hexes.filter((hex) => isGround(board, hex));

/** Off the coast, in front of the edge it belongs to. */
export function harbourAt(board: Board, edge: number): Spot {
  const land = landOf(board);
  const middle = bridgeAt(land, edge);
  const garden = gardenAt(land, groundAt(board, edge)[0] ?? 0);
  return {
    x: middle.x + (middle.x - garden.x) * HARBOUR,
    z: middle.z + (middle.z - garden.z) * HARBOUR,
  };
}

/** Beside the edge it lies at; the balloon of a harbour floats where any harbour does. */
export function giftAt(board: Board, edge: number, gift: Gift): Spot {
  const out = harbourAt(board, edge);
  if (gift.kind === 'harbour') return out;
  const { x, z } = bridgeAt(landOf(board), edge);
  return { x: x + (out.x - x) * GIFT, z: z + (out.z - z) * GIFT };
}

/** Whether it is the same island, with clouds that opened or harbours that were placed. */
export const goesOn = (before: Board, board: Board): boolean =>
  before.map !== undefined &&
  before.map === board.map &&
  before.gardens.every(
    ({ good, number, kind }, hex) =>
      kind === 'clouds' ||
      (good === board.gardens[hex]?.good && number === board.gardens[hex]?.number),
  ) &&
  before.harbours.every(
    ({ edge, good }, i) =>
      edge === board.harbours[i]?.edge && good === board.harbours[i]?.good,
  );
