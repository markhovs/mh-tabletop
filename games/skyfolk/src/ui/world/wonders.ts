/** The wonders of the sky: a rock of its own for each, with four steps that rise on it. */
import {
  type BufferGeometry,
  ConeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  TorusGeometry,
} from 'three';

import { SIDES, type SideId } from '../../content/people';
import { cornerAt, landOf, placeOf, planOf } from '../../maps';
import { type Board, WONDERS, type Wonder } from '../../types';
import { add } from './garden';
import type { Materials } from './materials';
import { LAMP } from './pieces';
import { gardenAt, homeAt, type Spot } from './places';
import { at, ball, box, carve, limb, lump, paint, rod, TAU, turned, vec } from './sculpt';

const [ROCK, STONE, GOLD, WOOD, SHELL] = [
  '#7d6a78',
  '#e9dcc6',
  '#f0b840',
  '#8a5a34',
  '#fff3dc',
];
const RAINBOW = ['#ff5a5f', '#ff9f40', '#ffe04a', '#63d486', '#54a8ff', '#a77bff'];

type Parts = BufferGeometry[];

/** Parts along a circle, or along a piece of it. */
function ring(
  count: number,
  radius: number,
  part: (x: number, z: number, turn: number, i: number) => BufferGeometry | Parts,
  from = 0,
  to = TAU,
): Parts {
  // The last of a whole circle would be the first again.
  const apart = (to - from) / (to - from >= TAU ? count : count - 1);
  return Array.from({ length: count }, (_, i) => {
    const turn = from + i * apart;
    return part(Math.sin(turn) * radius, Math.cos(turn) * radius, turn, i);
  }).flat();
}
const pillar = (x: number, z: number, high: number): Parts => [
  at(paint(rod(0.026, 0.03, high, 8), SHELL), x, high / 2 + 0.06, z),
  at(paint(box(0.075, 0.03, 0.075), SHELL), x, high + 0.07, z),
];

/** Seats that rise around a stage. */
const theatre = (): Parts[] => [
  [
    at(paint(rod(0.36, 0.38, 0.05, 26), STONE), 0, 0.06),
    ...ring(
      9,
      0.33,
      (x, z, turn) =>
        at(paint(box(0.16, 0.1, 0.09), '#d9b48a', 0.1), x, 0.13, z, 0, turn),
      1.75,
      4.55,
    ),
  ],
  [
    ...ring(
      11,
      0.4,
      (x, z, turn) =>
        at(paint(box(0.17, 0.2, 0.09), '#e3c49c', 0.1), x, 0.18, z, 0, turn),
      1.7,
      4.6,
    ),
    ...ring(
      13,
      0.47,
      (x, z, turn) =>
        at(paint(box(0.17, 0.32, 0.08), '#efd9b8', 0.1), x, 0.24, z, 0, turn),
      1.66,
      4.64,
    ),
  ],
  [
    ...[-0.27, -0.09, 0.09, 0.27].flatMap((x) => pillar(x, 0.24, 0.34)),
    at(paint(box(0.68, 0.055, 0.16), SHELL), 0, 0.47, 0.24),
    at(paint(rod(0, 0.39, 0.17, 3).scale(1, 1, 0.28), '#d9574a'), 0, 0.58, 0.24),
  ],
  [
    ...ring(
      9,
      0.47,
      (x, z) => [
        at(paint(rod(0.008, 0.008, 0.2, 5), WOOD), x, 0.5, z),
        at(paint(ball(0.042, 1), LAMP), x, 0.62, z),
      ],
      1.7,
      4.6,
    ),
    at(paint(ball(0.07, 2), GOLD), 0, 0.72, 0.24),
    ...[-0.18, 0.18].map((x) => at(paint(box(0.13, 0.3, 0.02), '#c23b4a'), x, 0.3, 0.22)),
  ],
];

const tower = (x: number, high: number): Parts => [
  at(paint(rod(0.1, 0.12, high, 10), '#d8c3a4', 0.1), x, high / 2 + 0.04),
  ...ring(6, 0.095, (a, b) =>
    at(paint(box(0.045, 0.06, 0.045), '#c9ae88'), x + a, high + 0.07, b),
  ),
];
const wall = (): Parts[] => [
  [
    ...tower(-0.4, 0.3),
    ...tower(0.4, 0.3),
    at(paint(box(0.7, 0.12, 0.13), '#cdb592', 0.1), 0, 0.1),
  ],
  [at(paint(box(0.7, 0.3, 0.12), '#e0cba9', 0.1), 0, 0.19), ...tower(0, 0.44)],
  [
    ...[-0.3, -0.2, -0.1, 0.1, 0.2, 0.3].map((x) =>
      at(paint(box(0.055, 0.07, 0.12), '#c9ae88'), x, 0.375),
    ),
    ...tower(-0.4, 0.5),
    ...tower(0.4, 0.5),
  ],
  [
    ...(
      [
        [-0.4, 0.55],
        [0, 0.5],
        [0.4, 0.55],
      ] as const
    ).flatMap(([x, y]) => [
      at(paint(rod(0, 0.15, 0.2, 10), '#3d8f8a', 0.1, '#7fd1c4'), x, y + 0.13),
      at(paint(rod(0.008, 0.008, 0.2, 5), WOOD), x, y + 0.3),
      at(paint(box(0.12, 0.07, 0.01), GOLD), x + 0.06, y + 0.36),
    ]),
    ...[-0.2, 0.2].map((x) => at(paint(box(0.05, 0.08, 0.13), LAMP), x, 0.2)),
  ],
];

const bow = (radius: number, colour: string, from: number, to: number, thick: number) =>
  limb(
    Array.from({ length: 9 }, (_, i) => {
      const turn = from + ((to - from) * i) / 8;
      return vec(-Math.cos(turn) * radius, 0.1 + Math.sin(turn) * radius * 0.95);
    }),
    thick,
    thick,
    colour,
    7,
    26,
  );
const rainbow = (): Parts[] => [
  [-0.44, 0.44].flatMap((x) => [
    at(paint(rod(0.11, 0.14, 0.16, 9), STONE, 0.1), x, 0.1),
    at(paint(rod(0.07, 0.1, 0.16, 9), SHELL), x, 0.24),
  ]),
  [bow(0.42, STONE, 0.1, 1.2, 0.06), bow(0.42, STONE, 1.94, 3.04, 0.06)],
  [
    bow(0.42, '#fff0cf', 0.1, 3.04, 0.066),
    ...[0.5, 0.95, 1.4, 1.75, 2.2, 2.65].map((turn) =>
      at(
        paint(rod(0.012, 0.012, 0.13, 5), WOOD),
        -Math.cos(turn) * 0.45,
        0.1 + Math.sin(turn) * 0.45,
      ),
    ),
  ],
  [
    ...RAINBOW.map((colour, i) => bow(0.74 - i * 0.04, colour, 0.12, 3.02, 0.024)),
    ...[-0.44, 0.44].map((x) => at(paint(ball(0.06, 1), LAMP), x, 0.4, 0.02)),
  ],
];

const owl = (): Parts[] => [
  [
    at(paint(rod(0.3, 0.36, 0.14, 8), STONE, 0.1), 0, 0.1),
    at(paint(rod(0.23, 0.27, 0.1, 8), '#d3bd9c', 0.1), 0, 0.22),
  ],
  [
    at(
      paint(lump(ball(0.24, 3), 0.015, 6).scale(1, 1.2, 0.9), '#b78552', 0.12, '#d9a86c'),
      0,
      0.5,
    ),
    ...ring(
      5,
      0.2,
      (x, z) => at(paint(ball(0.055, 1).scale(1, 0.7, 0.6), SHELL), x, 0.4, z + 0.04),
      -0.7,
      0.7,
    ),
    ...[-0.09, 0.09].map((x) =>
      at(paint(ball(0.05, 1).scale(1, 0.6, 1.4), '#f2a33c'), x, 0.285, 0.17),
    ),
  ],
  [
    at(paint(ball(0.205, 3).scale(1.1, 0.92, 1), '#c5925c', 0.1, '#e2b57c'), 0, 0.84),
    ...[-1, 1].flatMap((side) => [
      at(
        paint(rod(0, 0.055, 0.17, 6), '#9a6a3c'),
        side * 0.15,
        1.02,
        0,
        0,
        0,
        -side * 0.35,
      ),
      at(
        paint(ball(0.17, 2).scale(0.36, 1.35, 0.8), '#96673a', 0.14),
        side * 0.25,
        0.52,
        -0.01,
        0,
        0,
        side * 0.16,
      ),
      at(paint(ball(0.09, 2).scale(1, 1, 0.4), SHELL), side * 0.085, 0.86, 0.17),
    ]),
    at(paint(rod(0, 0.035, 0.09, 5).rotateX(1.9), '#f2a33c'), 0, 0.8, 0.215),
  ],
  [
    ...[-0.085, 0.085].flatMap((x) => [
      at(paint(ball(0.055, 2).scale(1, 1, 0.5), '#ffc21f'), x, 0.86, 0.2),
      at(paint(ball(0.026, 1), '#2a1c30'), x, 0.86, 0.228),
    ]),
    at(paint(rod(0.13, 0.11, 0.07, 9), GOLD), 0, 1.05),
    ...ring(6, 0.12, (x, z) => at(paint(rod(0, 0.03, 0.1, 5), GOLD), x, 1.12, z)),
    ...ring(
      4,
      0.3,
      (x, z) => [
        at(paint(rod(0.01, 0.012, 0.14, 5), WOOD), x, 0.23, z),
        at(paint(ball(0.04, 1), LAMP), x, 0.33, z),
      ],
      0.6,
      0.6 + TAU,
    ),
  ],
];

/** Where the small towers of the palace stand; those behind are higher. */
const TOWERS = [
  { x: -0.27, z: -0.2, high: 0.72 },
  { x: 0.27, z: -0.2, high: 0.72 },
  { x: -0.27, z: 0.22, high: 0.5 },
  { x: 0.27, z: 0.22, high: 0.5 },
] as const;
const spire = (x: number, z: number, radius: number, high: number) =>
  at(paint(rod(radius, radius * 1.12, high, 12), SHELL, 0.05), x, high / 2 + 0.06, z);
const dome = (x: number, y: number, z: number, radius: number, colour: string) =>
  at(
    paint(
      turned(
        [
          [radius * 1.15, 0],
          [radius * 1.2, radius * 0.5],
          [radius * 0.8, radius * 1.2],
          [radius * 0.2, radius * 1.75],
          [0, radius * 2.3],
        ],
        14,
      ),
      colour,
      0.06,
      '#bfe6ff',
    ),
    x,
    y,
    z,
  );
const palace = (): Parts[] => [
  [
    at(paint(box(0.66, 0.16, 0.56), '#e6d6bf', 0.08), 0, 0.12),
    ...TOWERS.map(({ x, z }) => spire(x, z, 0.075, 0.22)),
  ],
  [
    at(paint(box(0.42, 0.34, 0.36), SHELL, 0.05), 0, 0.34),
    at(paint(box(0.12, 0.17, 0.02), '#7a4a6a'), 0, 0.27, 0.19),
    ...[-0.13, 0.13].map((x) => at(paint(box(0.055, 0.1, 0.02), LAMP), x, 0.4, 0.185)),
  ],
  [
    ...TOWERS.map(({ x, z, high }) => spire(x, z, 0.07, high)),
    spire(0, -0.04, 0.13, 0.8),
  ],
  [
    ...TOWERS.map(({ x, z, high }) => dome(x, high + 0.06, z, 0.085, '#5aa9e6')),
    dome(0, 0.84, -0.04, 0.155, GOLD),
    at(paint(rod(0.008, 0.008, 0.2, 5), WOOD), 0, 1.28, -0.04),
    at(paint(box(0.13, 0.075, 0.01), '#ff7a8a'), 0.065, 1.34, -0.04),
  ],
];

/** A tower with stripes, a gallery, and a star for its light. */
const lighthouse = (): Parts[] => [
  [
    at(paint(rod(0.3, 0.36, 0.12, 12), STONE, 0.1), 0, 0.09),
    ...ring(7, 0.33, (x, z, turn) =>
      at(paint(box(0.1, 0.09, 0.07), '#d3bd9c', 0.1), x, 0.18, z, 0, turn),
    ),
  ],
  [
    at(paint(rod(0.17, 0.21, 0.26, 14), SHELL, 0.05), 0, 0.28),
    at(paint(rod(0.15, 0.17, 0.16, 14), '#e2604f', 0.05), 0, 0.49),
    at(paint(box(0.1, 0.15, 0.02), '#7a4a6a'), 0, 0.24, 0.2),
  ],
  [
    at(paint(rod(0.13, 0.15, 0.18, 14), SHELL, 0.05), 0, 0.66),
    at(paint(rod(0.115, 0.13, 0.16, 14), '#e2604f', 0.05), 0, 0.83),
    at(paint(rod(0.19, 0.17, 0.04, 14), WOOD), 0, 0.93),
    ...ring(8, 0.17, (x, z) => at(paint(rod(0.008, 0.008, 0.09, 5), GOLD), x, 0.99, z)),
  ],
  [
    at(paint(rod(0.09, 0.09, 0.15, 10), LAMP), 0, 1.02),
    at(paint(rod(0, 0.14, 0.13, 10), '#3d6f9f', 0.06, '#8fc4ea'), 0, 1.16),
    ...ring(5, 0.055, (x, y, turn) =>
      at(paint(rod(0, 0.035, 0.1, 4), '#ffe27a'), x, 1.31 + y, 0, 0, 0, -turn),
    ),
    at(paint(ball(0.045, 1), '#fff6cf'), 0, 1.31),
  ],
];

const BOOKS = ['#c2504f', '#3d8f8a', '#e0a53a', '#6a5aa8', '#5b8f4a'];
/** Round rooms full of books, one on the other, under a dome that is an open book. */
const library = (): Parts[] => [
  [
    at(paint(box(0.74, 0.1, 0.56), STONE, 0.08), 0, 0.09),
    at(paint(box(0.3, 0.05, 0.14), '#d3bd9c'), 0, 0.065, 0.33),
  ],
  [
    at(paint(box(0.62, 0.3, 0.42), '#c99a68', 0.08), 0, 0.29),
    ...Array.from({ length: 11 }, (_, i) =>
      at(
        paint(box(0.036, 0.13 + (i % 3) * 0.018, 0.03), BOOKS[i % BOOKS.length] ?? GOLD),
        -0.25 + i * 0.05,
        0.36,
        0.215,
      ),
    ),
    at(paint(box(0.1, 0.17, 0.02), '#6a3d4a'), 0, 0.21, 0.222),
  ],
  [
    ...[-0.27, -0.09, 0.09, 0.27].flatMap((x) => pillar(x, 0.27, 0.4)),
    at(paint(box(0.7, 0.05, 0.54), SHELL), 0, 0.5),
    at(paint(rod(0.2, 0.22, 0.22, 12), '#d9b48a', 0.08), 0, 0.62),
    ...ring(6, 0.205, (x, z, turn) =>
      at(paint(box(0.05, 0.1, 0.02), LAMP), x, 0.63, z, 0, turn),
    ),
  ],
  [
    dome(0, 0.73, 0, 0.17, '#6a5aa8'),
    // Two pages that lie open, and what falls out of them.
    ...[-1, 1].flatMap((side) => [
      at(paint(box(0.2, 0.022, 0.26), SHELL), side * 0.095, 1.17, 0, 0.5, 0, side * 0.28),
      at(
        paint(box(0.215, 0.015, 0.28), '#c2504f'),
        side * 0.1,
        1.15,
        -0.004,
        0.5,
        0,
        side * 0.28,
      ),
    ]),
    ...[
      [-0.16, 1.36],
      [0.02, 1.43],
      [0.18, 1.34],
    ].map(([x = 0, y = 0]) => at(paint(ball(0.026, 1), LAMP), x, y)),
  ],
];

const MAKERS: Record<Wonder, () => Parts[]> = {
  theatre,
  wall,
  bridge: rainbow,
  owl,
  palace,
  lighthouse,
  library,
};

/** A few stones and a post with a board, until somebody builds there. */
const bare = (): BufferGeometry =>
  carve(
    [
      ...ring(7, 0.27, (x, z, turn, i) => {
        const stone = lump(ball(0.05 + (i % 3) * 0.014, 1), 0.02, 3).scale(1, 0.7, 1);
        return at(paint(stone, STONE, 0.14), x, 0.06, z, 0, turn);
      }),
      at(paint(rod(0.012, 0.014, 0.34, 6), WOOD), 0, 0.2),
      at(paint(box(0.24, 0.13, 0.02), '#d9b078'), 0, 0.36),
    ],
    0.6,
  );
const rock = (): BufferGeometry =>
  carve(
    [
      at(
        paint(
          lump(new ConeGeometry(0.52, 0.62, 11, 3).rotateX(Math.PI), 0.07, 4),
          ROCK,
          0.16,
          '#a38f8c',
        ),
        0,
        -0.33,
      ),
      paint(lump(rod(0.53, 0.5, 0.07, 22), 0.02, 4), '#86b25a', 0.12),
    ],
    0.6,
  );

/** What a stone shows where a home lets its owner build something. */
const EMBLEMS: Partial<Record<Wonder, () => Parts>> = {
  wall: () => [
    at(paint(box(0.17, 0.15, 0.1), '#d8b58a'), 0, 0.14),
    ...[-0.06, 0.06].map((x) => at(paint(box(0.045, 0.05, 0.1), '#c9ae88'), x, 0.24)),
  ],
  bridge: () =>
    (
      [
        [0.1, 0.06, 0.19, 0.03, '#ff8a5f'],
        [0.05, 0.03, 0.12, 0.022, '#54a8ff'],
      ] as const
    ).map(([foot, bend, high, thick, colour]) =>
      limb(
        [vec(-foot, 0.06), vec(-bend, high), vec(bend, high), vec(foot, 0.06)],
        thick,
        thick,
        colour,
        6,
        12,
      ),
    ),
  lighthouse: () => [
    at(paint(rod(0.035, 0.055, 0.17, 10), '#e2604f'), 0, 0.15),
    at(paint(ball(0.045, 1), '#ffe27a'), 0, 0.27),
  ],
};
const stone = (emblem: Parts): BufferGeometry =>
  carve([at(paint(rod(0.14, 0.16, 0.05, 8), STONE, 0.1), 0, 0.05), ...emblem], 0.6);

/** How far a rock floats up and down, and how large it and the stones are. */
const FLOATS = { y: 0.02, by: 0.035, size: 1.18, stone: 1.2, ground: 0.1 };
/** How long a new step takes to rise. */
const RISES = 1_100;

interface Work {
  group: Group;
  /** All that turns to whoever looks. */
  top: Group;
  bare: Mesh;
  steps: Mesh[];
  band: Mesh<BufferGeometry, MeshBasicMaterial>;
  level: number | null;
}
/** Who builds a wonder, by their colour, and how far it is. */
export interface Built {
  side: SideId | null;
  level: number;
}

/** All the wonders of a map, and the stones that some of them need a home at. */
export class Works {
  readonly group = new Group();
  readonly #materials: Materials;
  readonly #works = new Map<Wonder, Work>();
  readonly #stones = new Map<number, { mesh: Mesh; wonder: Wonder }>();
  readonly #shapes: BufferGeometry[] = [];
  readonly #spots = new Map<Wonder, Spot & { hex: number }>();

  constructor(materials: Materials, board: Board) {
    this.#materials = materials;
    const { map } = board;
    const wonders = planOf(map)?.wonders;
    if (map === undefined || wonders === undefined) return;
    const land = landOf(board);
    const [ground, plot] = [this.#keep(rock()), this.#keep(bare())];
    const rim = this.#keep(new TorusGeometry(0.5, 0.035, 7, 36).rotateX(Math.PI / 2));
    for (const wonder of WONDERS) {
      const site = wonders.sites[wonder];
      if (site === undefined) continue;
      const hex = placeOf(map, site);
      const spot = gardenAt(land, hex);
      this.#spots.set(wonder, { ...spot, hex });
      const [group, top] = [new Group(), new Group()];
      group.position.set(spot.x, FLOATS.y, spot.z);
      group.scale.setScalar(FLOATS.size);
      add(group, ground, materials.piece);
      const band = new Mesh(rim, new MeshBasicMaterial());
      band.position.y = 0.045;
      group.add(top, band);
      this.group.add(group);
      const empty = add(top, plot, materials.piece);
      this.#works.set(wonder, { group, top, bare: empty, steps: [], band, level: null });
    }
    for (const [name, sides] of Object.entries(wonders.stones)) {
      const wonder = name as Wonder;
      const shape = this.#keep(stone(EMBLEMS[wonder]?.() ?? []));
      for (const side of sides) {
        const corner = cornerAt(map, side);
        const mesh = add(this.group, shape, materials.piece);
        const { x, z } = homeAt(land, corner);
        mesh.position.set(x, FLOATS.ground, z);
        mesh.scale.setScalar(FLOATS.stone);
        this.#stones.set(corner, { mesh, wonder });
      }
    }
  }

  #keep<T extends BufferGeometry>(shape: T): T {
    this.#shapes.push(shape);
    return shape;
  }

  get spots(): ReadonlyMap<Wonder, Spot & { hex: number }> {
    return this.#spots;
  }
  /** The corners with a stone that no home stands on yet. */
  get stones(): number[] {
    return [...this.#stones].flatMap(([corner, { mesh }]) =>
      mesh.visible ? [corner] : [],
    );
  }

  /** No stone is seen where a home stands. */
  settle(homes: ReadonlySet<number>) {
    for (const [corner, { mesh }] of this.#stones) mesh.visible = !homes.has(corner);
  }

  /**
   * Shows how far everyone is. Returns what lets the new steps rise from 0 to 1, and
   * how long that takes.
   */
  show(
    built: Partial<Record<Wonder, Built>>,
  ): { lasts: number; go: (k: number) => void } | null {
    const rising: Mesh[] = [];
    for (const [wonder, work] of this.#works) {
      const { side = null, level = 0 } = built[wonder] ?? {};
      const before = work.level;
      work.level = level;
      work.bare.visible = level === 0;
      work.band.visible = side !== null;
      if (side !== null) work.band.material.color.set(SIDES[side].colour);
      // Nobody may ever build some of them: each is made when it is begun.
      if (level > 0 && work.steps.length === 0)
        work.steps = MAKERS[wonder]().map((parts) =>
          add(work.top, this.#keep(carve(parts, 0.6)), this.#materials.piece),
        );
      work.steps.forEach((step, i) => {
        step.visible = i < level;
        step.scale.setScalar(1);
        if (before !== null && i >= before && i < level) rising.push(step);
      });
    }
    if (rising.length === 0) return null;
    return {
      lasts: RISES,
      go: (k) => {
        const high = k < 1 ? 1 - (1 - k) ** 3 * Math.cos(k * 7) : 1;
        for (const step of rising) step.scale.y = Math.max(0.01, high);
      },
    };
  }

  /** They turn to whoever looks, from this way around the island. */
  face(around: number) {
    for (const { top } of this.#works.values()) top.rotation.y = around;
    for (const { mesh } of this.#stones.values()) mesh.rotation.y = around;
  }

  tick(seconds: number) {
    let i = 0;
    for (const { group } of this.#works.values())
      group.position.y = FLOATS.y + Math.sin(seconds * 0.7 + i++ * 1.7) * FLOATS.by;
  }

  dispose() {
    this.group.removeFromParent();
    for (const shape of this.#shapes) shape.dispose();
    for (const { band } of this.#works.values()) band.material.dispose();
  }
}
