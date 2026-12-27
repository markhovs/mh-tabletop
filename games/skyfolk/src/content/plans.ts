import type { Good, MapId } from '../types';

/** A place by its half widths from the middle and its row. */
export type Spot = readonly [x: number, row: number];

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
  /** Over the 12, over a Hollow Isle, or in one place. */
  storm: 'twelve' | 'hollow' | Spot;
  raider: Spot;
  /** Row, place, side of the garden, and good. */
  harbours: readonly (readonly [number, number, number, Good | null])[];
  /** Whether what the harbours trade is always shuffled. */
  shuffled?: true;
  mix?: Mix;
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
};
