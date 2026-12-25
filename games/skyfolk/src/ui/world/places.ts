/** Where the places of the island lie in the world. */
import { cornerOf, edgeOf, hexOf } from '../../land';

/** A hex reaches 1 from its middle to its corners. */
const [HALF_WIDTH, QUARTER_HEIGHT] = [Math.sqrt(3) / 2, 0.5];
/** How far out a harbour floats, in steps from the middle of its hex to the edge. */
const HARBOUR = 0.62;

export interface Spot {
  x: number;
  z: number;
}

const toWorld = ({ x, y }: { x: number; y: number }): Spot => ({
  x: x * HALF_WIDTH,
  z: y * QUARTER_HEIGHT,
});

export const gardenAt = (hex: number): Spot => toWorld(hexOf(hex));
export const homeAt = (corner: number): Spot => toWorld(cornerOf(corner));

/** The middle of an edge, and how a bridge across it is turned. */
export function bridgeAt(edge: number): Spot & { turn: number } {
  const [a, b] = edgeOf(edge).ends.map(homeAt) as [Spot, Spot];
  return {
    x: (a.x + b.x) / 2,
    z: (a.z + b.z) / 2,
    turn: -Math.atan2(b.z - a.z, b.x - a.x),
  };
}

/** Off the coast, in front of the edge it belongs to. */
export function harbourAt(edge: number): Spot {
  const middle = bridgeAt(edge);
  const garden = gardenAt(edgeOf(edge).hexes[0] ?? 0);
  return {
    x: middle.x + (middle.x - garden.x) * HARBOUR,
    z: middle.z + (middle.z - garden.z) * HARBOUR,
  };
}
