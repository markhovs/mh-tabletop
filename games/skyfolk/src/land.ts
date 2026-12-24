/** The corners of a hex counterclockwise from its top, in half widths and quarter heights. */
const CORNERS = [
  [0, -2],
  [-1, -1],
  [-1, 1],
  [0, 2],
  [1, 1],
  [1, -1],
] as const;

/** The neighbours of a hex, counterclockwise from its upper right. */
const AROUND = [
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
  [1, 0],
] as const;

export interface Hex {
  q: number;
  r: number;
  /** Its middle, in half widths and quarter heights of a hex. */
  x: number;
  y: number;
  /** Counterclockwise from its top; the first edge runs from the first corner to the second. */
  corners: number[];
  edges: number[];
}

/** Where homes stand. */
export interface Corner {
  x: number;
  y: number;
  hexes: number[];
  edges: number[];
  next: number[];
}

/** Where bridges lie. */
export interface Edge {
  ends: [number, number];
  hexes: number[];
}

/** Everything about the shape of an island, which never changes. */
export interface Land {
  hexes: Hex[];
  corners: Corner[];
  edges: Edge[];
  /** The edges along the open sky, counterclockwise from the left of the first hex. */
  coast: number[];
}

const at = <T>(list: readonly T[], i: number): T => {
  const found = list[i];
  if (found === undefined) throw new Error(`nothing at ${i} of ${list.length}`);
  return found;
};

/** Works out the corners, edges and coast of any island of hexes. */
export function layOut(places: readonly (readonly [q: number, r: number])[]): Land {
  const corners: Corner[] = [];
  const edges: Edge[] = [];
  const cornerAt = new Map<string, number>();
  const edgeAt = new Map<string, number>();

  const hexes = places.map(([q, r], hex): Hex => {
    const [x, y] = [2 * q + r, 3 * r];
    const own = CORNERS.map(([dx, dy]) => {
      const key = `${x + dx},${y + dy}`;
      const known = cornerAt.get(key);
      const id = known ?? corners.length;
      if (known === undefined) {
        corners.push({ x: x + dx, y: y + dy, hexes: [], edges: [], next: [] });
        cornerAt.set(key, id);
      }
      at(corners, id).hexes.push(hex);
      return id;
    });
    const sides = own.map((a, i) => {
      const b = at(own, (i + 1) % 6);
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      const known = edgeAt.get(key);
      const id = known ?? edges.length;
      if (known === undefined) {
        edges.push({ ends: a < b ? [a, b] : [b, a], hexes: [] });
        edgeAt.set(key, id);
        at(corners, a).edges.push(id);
        at(corners, b).edges.push(id);
        at(corners, a).next.push(b);
        at(corners, b).next.push(a);
      }
      at(edges, id).hexes.push(hex);
      return id;
    });
    return { q, r, x, y, corners: own, edges: sides };
  });

  // Along the coast counterclockwise, every edge starts at a corner of its own.
  const from = new Map<number, { edge: number; to: number }>();
  for (const hex of hexes) {
    hex.edges.forEach((edge, i) => {
      if (at(edges, edge).hexes.length === 1)
        from.set(at(hex.corners, i), { edge, to: at(hex.corners, (i + 1) % 6) });
    });
  }
  const coast: number[] = [];
  const start = at(at(hexes, 0).corners, 1);
  for (let corner = start; coast.length < from.size; ) {
    const side = from.get(corner);
    if (side === undefined) throw new Error('the coast is broken');
    coast.push(side.edge);
    corner = side.to;
  }
  return { hexes, corners, edges, coast };
}

const RADIUS = 2;
const rows = Array.from({ length: 2 * RADIUS + 1 }, (_, i) => i - RADIUS);

/** The island of nineteen gardens, row by row. */
export const ISLAND: Land = layOut(
  rows.flatMap((r) =>
    rows.filter((q) => Math.abs(q + r) <= RADIUS).map((q) => [q, r] as const),
  ),
);

/** The hexes round and round to the middle, counterclockwise from one of the six corners. */
export function inwards(corner: number): number[] {
  const step = (i: number) => at(AROUND, i % 6);
  const path: number[] = [];
  for (let ring = RADIUS; ring > 0; ring--) {
    let [q, r] = [step(corner)[0] * ring, step(corner)[1] * ring];
    for (let side = 0; side < 6; side++) {
      const [dq, dr] = step(corner + 2 + side);
      for (let i = 0; i < ring; i++) {
        path.push(ISLAND.hexes.findIndex((h) => h.q === q && h.r === r));
        [q, r] = [q + dq, r + dr];
      }
    }
  }
  path.push(ISLAND.hexes.findIndex((h) => h.q === 0 && h.r === 0));
  return path;
}

export const cornerOf = (id: number): Corner => at(ISLAND.corners, id);
export const edgeOf = (id: number): Edge => at(ISLAND.edges, id);
export const hexOf = (id: number): Hex => at(ISLAND.hexes, id);
