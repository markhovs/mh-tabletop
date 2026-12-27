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
  /** The hexes round and round to the middle, counterclockwise from each of the six corners. */
  inwards: number[][];
}

const at = <T>(list: readonly T[], i: number): T => {
  const found = list[i];
  if (found === undefined) throw new Error(`nothing at ${i} of ${list.length}`);
  return found;
};

/** Works out the corners and edges of any hexes, moved by `shift` half widths. */
function layOut(
  places: readonly (readonly [q: number, r: number])[],
  shift: number,
): Pick<Land, 'hexes' | 'corners' | 'edges'> {
  const corners: Corner[] = [];
  const edges: Edge[] = [];
  const cornerAt = new Map<string, number>();
  const edgeAt = new Map<string, number>();

  const hexes = places.map(([q, r], hex): Hex => {
    const [x, y] = [2 * q + r + shift, 3 * r];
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
  return { hexes, corners, edges };
}

/** The edges around one island, counterclockwise from the left of its first hex. */
function coastOf({ hexes, edges }: ReturnType<typeof layOut>): number[] {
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
  return coast;
}

/** Any hexes at all: islands with the open sky between them have no one coast. */
export const hexagons = (places: readonly (readonly [q: number, r: number])[]): Land => ({
  ...layOut(places, 0),
  coast: [],
  inwards: [],
});

/**
 * An island with six corners: `top` gardens along the top and the bottom, and
 * `side` along each of the other four sides, row by row.
 */
function islandOf(top: number, side: number): Land {
  const down = side - 1;
  const places = Array.from({ length: 2 * down + 1 }, (_, i) => i - down).flatMap((r) =>
    Array.from(
      { length: top + down - Math.abs(r) },
      (_, i) => [i - Math.min(down, down + r), r] as const,
    ),
  );
  const land = layOut(places, side - top);
  const step = (i: number) => at(AROUND, i % 6);
  const last = land.hexes.length - 1;
  const starts = [top - 1, 0, last / 2 - (top + down - 1) / 2];
  const corners = [...starts, last - (top - 1), last, last - (starts[2] ?? 0)];
  const inwards = corners.map((start, corner) => {
    const path: number[] = [];
    let { q, r } = at(land.hexes, start);
    for (let ring = 0; path.length < land.hexes.length; ring++) {
      const visit = () => path.push(land.hexes.findIndex((h) => h.q === q && h.r === r));
      const before = path.length;
      for (let i = 0; i < 6; i++) {
        const along = (corner + i) % 3 === 0 ? top : side;
        const [dq, dr] = step(corner + 2 + i);
        for (let n = 0; n < along - 1 - ring; n++) {
          visit();
          [q, r] = [q + dq, r + dr];
        }
      }
      if (path.length === before) visit();
      const [dq, dr] = step(corner + 3);
      [q, r] = [q + dq, r + dr];
    }
    return path;
  });
  return { ...land, coast: coastOf(land), inwards };
}

/** The island of nineteen gardens. */
export const SMALL: Land = islandOf(3, 3);
/** The island of thirty gardens, for five or six. */
export const LARGE: Land = islandOf(3, 4);

export const cornerOf = (land: Land, id: number): Corner => at(land.corners, id);
export const edgeOf = (land: Land, id: number): Edge => at(land.edges, id);
export const hexOf = (land: Land, id: number): Hex => at(land.hexes, id);
