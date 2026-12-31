import type { Good, MapId, Wonder } from '../types';

/** A place by its half widths from the middle and its row. */
export type Spot = readonly [x: number, row: number];
/** An edge or a corner of a garden, by its row and its place there. */
export type Side = readonly [row: number, place: number, side: number];

/** How a map can be laid differently each time. */
export interface Mix {
  /** The main island by itself, and all the others together. */
  apart?: true;
  /** A 6 or an 8 may lie beside another one. */
  crowded?: true;
  /** No 2, 3, 11 or 12 for bloomwood and silk. */
  fair?: true;
  /** No 6 or 8 for golden gardens. */
  modest?: true;
  /** No 5, 6, 8 or 9 for these. */
  quiet?: readonly Spot[];
  /** No 6 or 8 for these. */
  mild?: readonly Spot[];
  /** Only the main island, without its Hollow Isles; all the rest stays. */
  main?: true;
}

/** What the raiders took from one player, and how they can get it back. */
export interface Crew {
  /** Where they have a home and an airship from the start. */
  home: Side;
  ship: Side;
  landing: Side;
  roost: Side;
}

export interface Plan {
  /**
   * Row by row: `~` open sky, `?` clouds, `m` the main island as five or six have
   * it, `x` anything, G a golden garden, D a Hollow Isle, and otherwise the good (F
   * bloomwood, H amber, P silk, W sunseed, M skyglass); with its number.
   */
  rows: readonly string[];
  /**
   * Which island each place belongs to, `.` for none; the first cottages stand on
   * `a`. Without it, gardens side by side are an island, and one can begin anywhere.
   */
  regions: readonly string[] | null;
  /** Points for the first home on an island where someone did not begin. */
  prize: number;
  goal: number;
  /** Over the 12, over a Hollow Isle, in one place, or nowhere. */
  storm: 'twelve' | 'hollow' | 'none' | Spot;
  /** Where the raider begins, on a map that has one. */
  raider: Spot | null;
  /** Row, place, side of the garden, and good. */
  harbours: readonly (readonly [number, number, number, Good | null])[];
  /** Whether what the harbours trade is always shuffled. */
  shuffled?: true;
  mix?: Mix;
  /** Laid anew, the storm begins over a 12 that the host chooses. */
  choice?: true;
  /** Nobody lives at gardens without a number, and the storm never goes there. */
  bare?: true;
  /** Lanterns and cards that lie at the small islands, and with them all the harbours. */
  lost?: { lanterns: readonly Side[]; cards: readonly Side[] };
  /** Where the kitemakers live, at the top and the bottom of a garden, and their numbers. */
  villages?: readonly (readonly [
    row: number,
    place: number,
    top: number,
    bottom: number,
  ])[];
  /** Everyone begins with three homes, not two. */
  third?: true;
  /** Nobody gets anything for the longest route. */
  routeless?: true;
  /** The raiders' fleet and the homes they hold. */
  raids?: {
    /** The way of the fleet, round and round, by row and place; it begins at the first. */
    route: readonly (readonly [row: number, place: number])[];
    /** Where it attacks nobody. */
    calm?: readonly [row: number, place: number];
    /** With fewer players the last ones are left out. */
    crews: readonly Crew[];
  };
  wonders?: {
    /** The open sky where each stands. */
    sites: Partial<Record<Wonder, readonly [row: number, place: number]>>;
    /** The corners that some need a home at. */
    stones: Partial<Record<Wonder, readonly Side[]>>;
    /** More corners where nobody may begin. */
    closed: readonly Side[];
  };
  /** What the clouds hide, and the numbers for it. */
  hidden?: { places: string; numbers: readonly number[] };
  /** What lies anywhere, and the harbours that everyone places in turn. */
  loose?: {
    places: readonly (readonly [place: string, count: number])[];
    numbers: readonly number[];
    harbours: readonly (Good | null)[];
  };
}

/** What eleven harbours trade. */
const ELEVEN = [0, 1, 2, 2, 3, 4, null, null, null, null, null] as const;

const NEW_SHORES = { prize: 2, goal: 14, mix: { apart: true } } as const;
const ISLANDS = { regions: null, prize: 2, goal: 13 } as const;
const CLOUDS = { regions: null, prize: 0, goal: 12 } as const;
const HOLLOWS = { prize: 2, goal: 14 } as const;
const LOST = { regions: null, prize: 0, goal: 13, storm: 'hollow', bare: true } as const;
const KITES = {
  ...{ regions: null, prize: 0, goal: 14 },
  ...({ bare: true, third: true, routeless: true, shuffled: true } as const),
};
const ROOST = {
  ...({ prize: 0, goal: 10, storm: 'none', raider: null } as const),
  ...({ routeless: true, shuffled: true } as const),
};
const WONDER = {
  ...({ prize: 1, goal: 10, storm: 'hollow' } as const),
  ...({ raider: null, shuffled: true } as const),
};
const ANYWHERE = { regions: null, prize: 1, goal: 12, harbours: [] } as const;

export const PLANS: Record<MapId, Plan> = {
  'shores-3': {
    ...NEW_SHORES,
    rows: [
      'H12 G5 ~ ~',
      '~ ~ ~ P4 M9',
      '~ W4 P6 ~ W3 ~',
      'P2 M5 F10 ~ G4',
      'H8 P10 P9 F8 ~ ~',
      'W11 M3 H11 ~ M8',
      'W6 F5 ~ H10',
    ],
    regions: [
      'b b . .',
      '. . . c c',
      '. a a . c .',
      'a a a . c',
      'a a a a . .',
      'a a a . d',
      'a a . d',
    ],
    storm: 'twelve',
    raider: [6, 0],
    harbours: [
      [2, 1, 1, 3],
      [2, 2, 4, null],
      [4, 0, 0, 4],
      [4, 0, 2, null],
      [4, 3, 5, 2],
      [6, 0, 1, 1],
      [6, 1, 2, 0],
      [6, 1, 4, null],
    ],
  },
  'shores-4': {
    ...NEW_SHORES,
    rows: [
      'M8 P11 ~ G4 ~',
      '~ ~ ~ ~ H5 M2',
      '~ P5 F6 M4 ~ F9 ~',
      'W12 H11 W3 P9 ~ G10',
      'H6 F10 D W11 F5 ~ ~',
      'M3 P4 H9 P8 ~ H3',
      'W8 F2 M10 ~ W6',
    ],
    regions: [
      'b b . c .',
      '. . . . c c',
      '. a a a . c .',
      'a a a a . c',
      'a a a a a . .',
      'a a a a . d',
      'a a a . d',
    ],
    storm: 'hollow',
    raider: [7, 0],
    harbours: [
      [2, 3, 0, 4],
      [2, 1, 1, null],
      [3, 3, 5, null],
      [4, 0, 0, 2],
      [4, 0, 2, 1],
      [4, 4, 3, 3],
      [6, 0, 1, null],
      [6, 2, 4, null],
      [6, 1, 2, 0],
    ],
  },
  'shores-6': {
    rows: [
      'G9 ~ m m m ~ M6',
      'M11 ~ m m m m ~ ~',
      'P8 ~ m m m m m ~ H12',
      '~ m m m m m m ~',
      'H4 ~ m m m m m ~ W3',
      'F2 ~ m m m m ~ ~',
      'G5 ~ m m m ~ G10',
    ],
    // Two gardens on the right are one island each time, with the sky between them.
    regions: [
      'b . a a a . d',
      'b . a a a a . .',
      'b . a a a a a . d',
      '. a a a a a a .',
      'c . a a a a a . e',
      'c . a a a a . .',
      'c . a a a . e',
    ],
    prize: 2,
    goal: 14,
    storm: 'hollow',
    raider: [9, 0],
    harbours: [
      [0, 3, 5, 0],
      [1, 2, 0, 1],
      [1, 5, 5, 2],
      [2, 2, 1, 2],
      [2, 6, 4, 3],
      [3, 1, 2, 4],
      [3, 6, 3, null],
      [5, 5, 4, null],
      [5, 2, 2, null],
      [6, 3, 2, null],
      [6, 4, 3, null],
    ],
    shuffled: true,
  },
  'islands-3': {
    ...ISLANDS,
    rows: [
      '~ ~ W4 P3',
      'M4 F9 ~ W9 H5',
      'P6 M10 ~ F8 H11 ~',
      '~ ~ ~ ~ ~',
      'W11 M8 F3 ~ H10 H6',
      'F5 P9 ~ M2 W5',
      'P12 ~ ~ ~',
    ],
    storm: 'twelve',
    raider: [0, 4],
    harbours: [
      [1, 4, 5, null],
      [2, 0, 0, null],
      [1, 1, 3, 4],
      [2, 4, 2, 1],
      [4, 0, 5, 0],
      [4, 0, 2, null],
      [5, 1, 3, 2],
      [5, 3, 0, null],
      [4, 5, 3, 3],
    ],
    mix: { fair: true },
  },
  'islands-4': {
    ...ISLANDS,
    rows: [
      'P8 ~ F9 F11',
      'H10 ~ M3 W12 P5',
      'W5 F3 ~ H5 M10 ~',
      '~ ~ F6 ~ ~',
      'H4 P9 ~ ~ F9 P11',
      'W6 M4 H2 ~ M8',
      'P10 W11 ~ W4',
    ],
    storm: 'twelve',
    raider: [0, 4],
    harbours: [
      [1, 0, 1, 3],
      [2, 0, 3, null],
      [3, 2, 0, null],
      [1, 4, 3, 0],
      [4, 5, 0, 4],
      [5, 1, 5, null],
      [4, 5, 3, null],
      [4, 0, 2, 1],
      [6, 0, 1, 2],
    ],
    mix: { fair: true },
  },
  'islands-6': {
    ...ISLANDS,
    rows: [
      'P12 M4 ~ F6 ~ M9 P6',
      'F8 M10 ~ M11 H10 ~ W3 H10',
      'H11 W9 ~ P3 F4 ~ ~ F4 ~',
      '~ ~ ~ ~ ~ ~ ~ ~',
      '~ H4 ~ ~ P8 F10 ~ F5 W6',
      'F9 W12 ~ W5 M3 ~ H8 P9',
      'P5 M6 ~ P2 ~ H5 W2',
    ],
    storm: [-6, -3],
    raider: [-9, 0],
    harbours: [
      [0, 1, 0, 0],
      [0, 3, 5, 1],
      [0, 6, 5, 2],
      [1, 1, 3, 2],
      [1, 6, 2, 3],
      [2, 1, 2, 4],
      [5, 0, 1, null],
      [6, 1, 5, null],
      [5, 3, 2, null],
      [5, 7, 4, null],
      [6, 5, 2, null],
    ],
    shuffled: true,
  },
  'fog-3': {
    ...CLOUDS,
    rows: [
      '? ? ~ H6 F11',
      '? ? ? ~ F5 W3',
      '~ ~ ~ ? ~ P8 P9',
      'F6 P5 ~ ? ~ M4',
      '~ H11 F9 ~ ? ~ ~',
      '~ M8 W10 ~ ? ?',
      '~ P12 ~ ? ?',
    ],
    storm: 'twelve',
    raider: [6, 3],
    harbours: [
      [0, 3, 5, null],
      [0, 4, 4, 2],
      [2, 6, 5, 3],
      [3, 5, 4, null],
      [3, 0, 2, 4],
      [4, 1, 2, 0],
      [5, 2, 3, 1],
      [6, 1, 1, null],
    ],
    mix: { crowded: true },
    hidden: {
      places: '~ ~ G G H H F P W W M M',
      numbers: [3, 3, 4, 5, 6, 8, 9, 10, 11, 12],
    },
  },
  'fog-4': {
    ...CLOUDS,
    rows: [
      '? ~ H4 W10 M3',
      '? ? ~ P9 F6 H12',
      '~ ~ ? ~ ~ P10 M8',
      'M3 ~ ? ? ~ W11',
      'W6 F4 ~ ? ? ~ F5',
      'H9 P8 ~ ? ? ~',
      'P2 F5 ~ ? ?',
    ],
    storm: 'twelve',
    raider: [3, 4],
    harbours: [
      [0, 2, 5, 2],
      [0, 4, 0, 3],
      [0, 4, 4, null],
      [2, 6, 5, 1],
      [4, 6, 5, null],
      [3, 0, 1, 0],
      [4, 0, 2, 4],
      [6, 0, 1, null],
      [6, 0, 3, null],
    ],
    mix: { crowded: true },
    hidden: {
      places: '~ ~ G G H H F P W W M M',
      numbers: [3, 4, 5, 6, 8, 9, 10, 11, 11, 12],
    },
  },
  'fog-6': {
    ...CLOUDS,
    rows: [
      'F10 ~ ? ? ~ F9 W2',
      'P6 ~ ? ? ? ~ W5 M12',
      'W12 H4 ~ ? ? ? ~ P4 H8',
      'M11 P5 ~ ? ? ~ F6 P3',
      'W6 F3 ~ ? ? ? ~ M9 W4',
      'H9 P8 ~ ? ? ? ~ H10',
      'H11 M10 ~ ? ? ~ F8',
    ],
    storm: [-8, -1],
    raider: [1, 4],
    harbours: [
      [1, 0, 0, null],
      [0, 5, 5, 0],
      [2, 1, 4, 2],
      [3, 0, 1, 4],
      [5, 0, 1, null],
      [6, 1, 5, null],
      [1, 6, 2, 2],
      [2, 8, 5, null],
      [4, 8, 5, 1],
      [4, 8, 3, 3],
      [5, 7, 1, null],
    ],
    hidden: {
      places: '~ ~ ~ G G G H H F F P P W W M M M D',
      numbers: [2, 2, 3, 3, 4, 5, 5, 6, 8, 9, 10, 11, 11, 12],
    },
  },
  'desert-3': {
    ...HOLLOWS,
    rows: [
      'G4 D ~ M8',
      'F3 D F4 ~ P12',
      'W6 D H5 P6 ~ ~',
      '~ M3 F10 ~ G5',
      'F11 H6 W2 H9 ~ ~',
      'M10 W9 F8 ~ W9',
      'P8 P4 ~ M5',
    ],
    regions: [
      'b . . c',
      'b . a . c',
      'b . a a . .',
      '. a a . d',
      'a a a a . .',
      'a a a . e',
      'a a . e',
    ],
    storm: [-2, -2],
    raider: [-2, -4],
    harbours: [
      [1, 2, 5, 0],
      [4, 1, 0, 3],
      [4, 3, 5, null],
      [4, 0, 2, 2],
      [4, 3, 3, null],
      [6, 0, 1, 4],
      [6, 0, 3, 1],
      [6, 1, 4, null],
    ],
    mix: { apart: true, modest: true },
  },
  'desert-4': {
    ...HOLLOWS,
    rows: [
      'G10 D F5 ~ M9',
      'M11 D H3 P6 ~ W4',
      'W8 D M8 W10 F4 ~ H2',
      '~ F10 H11 P9 ~ ~',
      'H12 H6 W5 F8 ~ G5 P3',
      'P3 P11 M4 ~ ~ ~',
      '~ F9 ~ M6 W12',
    ],
    regions: [
      'b . a . c',
      'b . a a . c',
      'b . a a a . c',
      '. a a a . .',
      'a a a a . d d',
      'a a a . . .',
      '. a . e e',
    ],
    storm: [-3, -2],
    raider: [-3, -4],
    harbours: [
      [0, 2, 4, 1],
      [2, 4, 5, null],
      [2, 4, 3, null],
      [3, 1, 1, 2],
      [4, 3, 3, null],
      [5, 0, 1, 3],
      [5, 0, 3, 4],
      [6, 1, 4, 0],
      [6, 1, 2, null],
    ],
    mix: { apart: true, modest: true },
  },
  'desert-6': {
    ...HOLLOWS,
    rows: [
      'G4 M6 H11 ~ F12 W5 M3 H6',
      'F5 P2 D D D D D ~ ~',
      '~ ~ ~ W2 F8 P9 F10 ~ ~ G10',
      'M4 F5 W10 H5 P10 F4 H8 ~ ~',
      'P12 W3 H12 M6 H11 M3 W9 ~ ~ M8',
      'H9 M11 ~ ~ ~ ~ ~ P11 F3',
      'P6 ~ P8 W2 ~ G4 ~ W9',
    ],
    regions: [
      'b b b . c c c c',
      'b b . . . . . . .',
      '. . . a a a a . . d',
      'a a a a a a a . .',
      'a a a a a a a . . e',
      'a a . . . . . e e',
      'a . f f . g . e',
    ],
    storm: 'hollow',
    raider: [5, 3],
    harbours: [
      [3, 0, 0, 0],
      [3, 2, 0, 1],
      [4, 0, 0, 2],
      [2, 6, 4, 2],
      [3, 6, 3, 3],
      [5, 0, 1, 4],
      [4, 2, 3, null],
      [4, 4, 2, null],
      [4, 6, 2, null],
      [5, 1, 3, null],
      [6, 0, 2, null],
    ],
    shuffled: true,
  },
  'world-4': {
    ...ANYWHERE,
    rows: [
      'x x x x x',
      'x x x x x x',
      'x x x x x x x',
      'x x x x x x',
      'x x x x x x x',
      'x x x x x x',
      'x x x x x',
    ],
    storm: [8, 1],
    raider: [-7, 0],
    loose: {
      places: [
        ['~', 19],
        ['H', 4],
        ['F', 5],
        ['P', 5],
        ['W', 5],
        ['M', 4],
      ],
      numbers: [
        2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 12,
      ],
      harbours: [0, 1, 2, 3, 4, null, null, null, null, null],
    },
  },
  'world-6': {
    ...ANYWHERE,
    rows: [
      'x x x x x x x x',
      'x x x x x x x x x',
      'x x x x x x x x x x',
      'x x x x x x x x x',
      'x x x x x x x x x x',
      'x x x x x x x x x',
      'x x x x x x x x',
    ],
    storm: [11, 1],
    raider: [-10, 0],
    loose: {
      places: [
        ['~', 21],
        ['G', 4],
        ['H', 7],
        ['F', 7],
        ['P', 7],
        ['W', 7],
        ['M', 7],
        ['D', 3],
      ],
      numbers: [
        2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 8, 8, 8, 8, 8, 9, 9, 9,
        9, 9, 10, 10, 10, 10, 11, 11, 11, 11, 12, 12,
      ],
      harbours: ELEVEN,
    },
  },
  'lanterns-4': {
    ...LOST,
    rows: [
      'G M ~ D M W',
      '~ ~ ~ ~ ~ ~ ~',
      'W6 F9 M11 H5 F6 M4 ~ P',
      'P10 H8 P4 W12 F5 P2 ~',
      'F11 W9 M3 P8 H10 W3 ~ F',
      '~ ~ ~ ~ ~ ~ ~',
      'D H ~ H D G',
    ],
    raider: [-1, -3],
    harbours: [
      [0, 0, 0, 0],
      [0, 3, 0, 1],
      [2, 7, 5, 2],
      [4, 7, 3, 3],
      [6, 0, 2, 4],
      [6, 3, 3, null],
    ],
    lost: {
      lanterns: [
        [0, 0, 5],
        [0, 3, 5],
        [0, 5, 5],
        [2, 7, 4],
        [4, 7, 4],
        [6, 0, 3],
        [6, 3, 2],
        [6, 5, 3],
      ],
      cards: [
        [0, 0, 1],
        [0, 5, 4],
        [6, 0, 1],
        [6, 5, 4],
      ],
    },
    shuffled: true,
    mix: {
      crowded: true,
      quiet: [
        [3, -1],
        [4, 0],
        [3, 1],
      ],
    },
  },
  'lanterns-6': {
    ...LOST,
    rows: [
      'D D ~ G G ~ P P',
      '~ ~ ~ ~ ~ ~ ~ ~ ~',
      'W3 H5 M11 P8 H4 F10 W4 H3 F8 M5',
      'F11 P12 F5 W10 P5 H9 W2 P9 H10',
      'F6 M4 W9 H8 F11 M3 P4 W6 F3 M6',
      '~ ~ ~ ~ ~ ~ ~ ~ ~',
      'D D ~ M H ~ W G',
    ],
    raider: [-3, 3],
    harbours: [
      [0, 1, 5, 3],
      [0, 3, 0, null],
      [0, 6, 5, 0],
      [0, 7, 5, null],
      [6, 0, 2, 1],
      [6, 1, 3, 2],
      [6, 4, 3, 4],
      [6, 6, 2, null],
    ],
    lost: {
      lanterns: [
        [0, 0, 0],
        [0, 1, 0],
        [0, 3, 5],
        [0, 4, 0],
        [0, 6, 0],
        [6, 1, 2],
        [6, 3, 3],
        [6, 4, 2],
        [6, 6, 3],
        [6, 7, 3],
      ],
      cards: [
        [0, 0, 1],
        [0, 4, 5],
        [0, 7, 4],
        [6, 0, 1],
        [6, 3, 2],
        [6, 7, 4],
      ],
    },
  },
  'kites-4': {
    ...KITES,
    rows: [
      'F4 P6 H5 P11 W8',
      'W3 F12 ~ ~ F3 M9',
      'W12 ~ ~ G ~ ~ ~',
      '~ D ~ ~ D ~',
      '~ ~ ~ G ~ ~ M2',
      'H9 W2 ~ ~ P11 M4',
      'P10 F6 M5 W10 H8',
    ],
    storm: [-6, -1],
    raider: [7, 0],
    harbours: [
      [0, 0, 5, 0],
      [0, 3, 0, 1],
      [1, 0, 1, 2],
      [1, 5, 4, 3],
      [4, 6, 4, 4],
      [5, 0, 1, null],
      [5, 5, 3, null],
      [6, 1, 2, null],
      [6, 3, 3, null],
    ],
    villages: [
      [2, 3, 11, 8],
      [3, 1, 10, 9],
      [3, 4, 4, 5],
      [4, 3, 6, 3],
    ],
    mix: { crowded: true },
    choice: true,
  },
  'kites-6': {
    ...KITES,
    rows: [
      'F4 P6 H5 W12 H3 P11 W8',
      'W3 F12 ~ ~ ~ ~ F3 M9',
      'W11 ~ ~ D ~ D ~ ~ P3',
      '~ G ~ ~ ~ ~ G ~',
      'M8 ~ ~ D ~ D ~ ~ M2',
      'H9 W2 ~ ~ ~ ~ P11 M4',
      'P10 F6 M5 F11 F8 W10 H6',
    ],
    storm: [-8, -1],
    raider: [9, 0],
    harbours: [
      [0, 0, 5, 0],
      [0, 3, 0, 1],
      [0, 5, 0, 2],
      [1, 0, 1, 2],
      [1, 7, 4, 3],
      [4, 8, 4, 4],
      [5, 0, 1, null],
      [5, 7, 3, null],
      [6, 1, 2, null],
      [6, 2, 3, null],
      [6, 5, 3, null],
    ],
    villages: [
      [2, 3, 2, 5],
      [2, 5, 10, 8],
      [3, 1, 4, 9],
      [3, 6, 4, 5],
      [4, 3, 6, 12],
      [4, 5, 9, 10],
    ],
  },
  'roost-4': {
    ...ROOST,
    rows: [
      'G11 M6 ~ ~ W4 H5',
      'H ~ ~ D ~ M9 F10',
      'W4 ~ ~ D ~ F3 P8 F5',
      '~ M8 ~ ~ W6 H9 P12',
      'W10 ~ ~ D ~ P11 F8 P9',
      'H ~ ~ P ~ M5 F2',
      'G3 M6 ~ ~ W10 H4',
    ],
    regions: [
      'b b . . a a',
      'b . . . . a a',
      'b . . . . a a a',
      '. b . . a a a',
      'b . . . . a a a',
      'b . . b . a a',
      'b b . . a a',
    ],
    harbours: [
      [0, 4, 0, 0],
      [0, 5, 0, 1],
      [0, 5, 4, 2],
      [1, 6, 4, 3],
      [3, 6, 4, 4],
      [4, 7, 3, null],
      [5, 6, 3, null],
      [6, 4, 3, null],
    ],
    raids: {
      route: [
        [6, 3],
        [6, 2],
        [5, 2],
        [4, 2],
        [3, 2],
        [2, 2],
        [1, 2],
        [0, 2],
        [0, 3],
        [1, 4],
        [2, 4],
        [3, 3],
        [4, 4],
        [5, 4],
      ],
      crews: [
        { home: [0, 4, 3], ship: [0, 4, 2], landing: [0, 1, 5], roost: [0, 0, 0] },
        { home: [3, 4, 3], ship: [3, 4, 2], landing: [3, 1, 3], roost: [4, 0, 4] },
        { home: [6, 4, 0], ship: [6, 4, 0], landing: [6, 1, 4], roost: [6, 0, 3] },
        { home: [3, 4, 0], ship: [3, 4, 0], landing: [3, 1, 0], roost: [2, 0, 5] },
      ],
    },
  },
  'roost-6': {
    ...ROOST,
    rows: [
      'G3 ~ M6 ~ ~ P5 W4 H9',
      '~ ~ ~ ~ D ~ M3 H10 F11',
      'G11 D M8 ~ ~ ~ F12 F6 P4 F10',
      '~ ~ ~ D ~ W6 W4 M5 P8',
      'G11 D M6 ~ ~ ~ P2 P10 H3 P5',
      '~ ~ ~ ~ D ~ W11 M9 H8',
      'G3 ~ M8 ~ ~ F9 W5 F4',
    ],
    regions: [
      'b . b . . a a a',
      '. . . . . . a a a',
      'b . b . . . a a a a',
      '. . . . . a a a a',
      'b . b . . . a a a a',
      '. . . . . . a a a',
      'b . b . . a a a',
    ],
    harbours: [
      [0, 6, 0, 0],
      [0, 7, 0, 1],
      [0, 7, 4, 2],
      [1, 8, 4, 3],
      [3, 8, 4, 4],
      [5, 8, 4, null],
      [6, 7, 4, null],
      [6, 7, 2, null],
      [6, 6, 2, null],
    ],
    raids: {
      route: [
        [6, 3],
        [5, 3],
        [4, 3],
        [3, 2],
        [2, 3],
        [1, 3],
        [0, 3],
        [0, 4],
        [1, 5],
        [2, 5],
        [3, 4],
        [4, 5],
        [5, 5],
        [6, 4],
      ],
      calm: [3, 2],
      crews: [
        { home: [0, 5, 1], ship: [0, 4, 5], landing: [0, 2, 5], roost: [0, 0, 1] },
        { home: [0, 5, 3], ship: [0, 5, 2], landing: [0, 2, 3], roost: [0, 0, 3] },
        { home: [3, 5, 0], ship: [3, 5, 0], landing: [2, 2, 4], roost: [2, 0, 4] },
        { home: [3, 5, 3], ship: [3, 5, 2], landing: [4, 2, 5], roost: [4, 0, 5] },
        { home: [6, 5, 0], ship: [6, 5, 0], landing: [6, 2, 0], roost: [6, 0, 0] },
        { home: [6, 5, 2], ship: [6, 4, 3], landing: [6, 2, 4], roost: [6, 0, 2] },
      ],
    },
  },
  'wonders-4': {
    ...WONDER,
    rows: [
      'G8 H2 ~ M10 ~ ~',
      '~ ~ ~ F11 ~ D ~',
      'M12 W6 H11 W10 P3 F9 D ~',
      'M3 W4 M6 P5 H4 D ~',
      'H8 P9 ~ ~ H10 ~ ~ G6',
      '~ F3 ~ F8 W9 ~ F4',
      'M5 ~ P11 P2 ~ W5',
    ],
    regions: [
      'b b . a . .',
      '. . . a . a .',
      'a a a a a a a .',
      'a a a a a a .',
      'a a . . a . . c',
      '. a . a a . c',
      'a . a a . c',
    ],
    harbours: [
      [2, 1, 0, 0],
      [2, 3, 0, 1],
      [2, 4, 5, 2],
      [3, 0, 1, 3],
      [3, 1, 3, 4],
      [5, 1, 1, null],
      [5, 4, 5, null],
      [5, 4, 3, null],
      [6, 2, 3, null],
    ],
    mix: {
      main: true,
      crowded: true,
      mild: [
        [3, -1],
        [2, 0],
      ],
    },
    wonders: {
      sites: {
        theatre: [4, 3],
        wall: [3, 6],
        bridge: [5, 2],
        owl: [1, 1],
        palace: [4, 6],
      },
      stones: {
        wall: [
          [2, 5, 0],
          [2, 5, 5],
          [2, 5, 4],
          [2, 5, 3],
          [3, 4, 4],
        ],
        bridge: [
          [5, 1, 4],
          [6, 2, 1],
        ],
      },
      closed: [
        [5, 1, 5],
        [5, 1, 3],
        [6, 2, 0],
        [6, 2, 2],
      ],
    },
  },
  'wonders-6': {
    ...WONDER,
    rows: [
      'G8 ~ P10 ~ W12 ~ ~ ~',
      '~ ~ H11 ~ F11 ~ ~ D D',
      '~ H2 P5 W6 H5 W3 P8 F11 D ~',
      '~ W9 M3 F4 M6 W10 P9 H10 D',
      '~ ~ H8 P5 ~ H4 F8 M12 ~ ~',
      'G6 ~ F10 M3 ~ M9 W4 ~ F4',
      '~ M5 F9 ~ P2 P11 ~ G6',
    ],
    regions: [
      'b . a . a . . .',
      '. . a . a . . a a',
      '. a a a a a a a a .',
      '. a a a a a a a a',
      '. . a a . a a a . .',
      'c . a a . a a . d',
      '. a a . a a . d',
    ],
    harbours: [
      [2, 2, 0, 0],
      [2, 3, 5, 1],
      [2, 5, 5, 2],
      [2, 1, 1, 2],
      [3, 3, 3, 3],
      [4, 2, 1, 4],
      [5, 2, 1, null],
      [4, 7, 3, null],
      [5, 6, 3, null],
      [6, 1, 3, null],
      [6, 4, 3, null],
    ],
    mix: {
      main: true,
      crowded: true,
      mild: [
        [5, -1],
        [6, 0],
      ],
    },
    wonders: {
      sites: {
        theatre: [3, 0],
        wall: [4, 8],
        bridge: [5, 4],
        owl: [1, 0],
        palace: [0, 6],
        lighthouse: [0, 3],
        library: [4, 9],
      },
      stones: {
        wall: [
          [2, 7, 0],
          [2, 7, 5],
          [2, 7, 4],
          [3, 7, 5],
          [3, 7, 4],
        ],
        bridge: [
          [5, 3, 4],
          [6, 4, 1],
        ],
        lighthouse: [
          [0, 2, 4],
          [1, 4, 1],
        ],
      },
      closed: [
        [5, 3, 5],
        [5, 3, 3],
        [6, 4, 0],
        [6, 4, 2],
        [0, 2, 5],
        [0, 2, 3],
        [1, 4, 0],
        [1, 4, 2],
      ],
    },
  },
};
