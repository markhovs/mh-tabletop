/**
 * The sound each card has of its own, as it lands: what stays on the table is
 * readied, what is played does what it says. And what stops a bullet, stopping it.
 */
import type { CardKind } from '../../types';
import type { How } from '../script';
import type { FileName } from './files';
import {
  cork,
  gallop,
  glug,
  honkyTonk,
  mug,
  near,
  postHorn,
  punch,
  ricochet,
  shatter,
  spur,
  toast,
  water,
  wheels,
} from './saloon';
import { pick, type Take } from './take';

export interface Signature {
  /** How loud all of it is, so no card drowns out another. */
  loud: number;
  /** How much of it is heard by its echo. */
  echo: number;
  make(take: Take): void;
}

const heard = (loud: number, make: Signature['make'], echo = 0.15): Signature => ({
  loud,
  echo,
  make,
});

/** What is laid on the table. */
const LAID = {
  barrel: heard(0.44, (take) => {
    take.file('wood-heavy', 0, 1, 0.8);
    take.ring(
      [
        [120, 1, 0.35],
        [215, 0.5, 0.25],
      ],
      0,
      0.25,
    );
    wheels(take, 0.08, 0.6, { loud: 0.45, turns: 5 });
    take.file('creak-2', 0.15, 0.25, 0.8);
  }),
  mustang: heard(0.64, (take) => {
    gallop(take, 0, 3, { pace: 0.4, loud: 0.8, rate: 0.95, below: 2400 });
    // It snorts.
    const breath = take.swelling(0.3, 1.12, 0.06, 0.5);
    take.noise(1.12, 0.5, take.filter('bandpass', 700, 1.5, breath));
    take.shake(breath.gain, 27, 0.18, 1.14, 0.35);
  }),
  scope: heard(1.16, (take) => {
    take.file('steel-slide', 0, 0.3, 0.7, { below: 3000 });
    take.file('iron-latch', 0.24, 0.35, 1.6);
    take.file('steel-slide', 0.32, 0.25, 0.85, { below: 3000 });
    take.file('iron-latch', 0.52, 0.4, 1.9);
  }),
  // The door falls shut besides: here is the lock, and the keys.
  jail: heard(1.75, (take) => {
    take.file('iron-latch', 0.45, 0.4, 0.7);
    take.file('coins-2', 0.6, 0.4, 0.75);
  }),
  // A match; the fuse burns after it.
  dynamite: heard(1.7, (take) => {
    take.noise(0, 0.28, take.filter('bandpass', 3600, 1, take.fading(0.5, 0, 0.28)));
  }),
  repeater: heard(1.6, (take) => {
    take.file('belt-1', 0, 0.6);
    for (const time of [0.16, 0.24, 0.32]) take.file('click', time, 0.35, 1.7);
  }),
  range2: heard(1.78, (take) => {
    take.file('belt-1', 0, 0.6);
    take.file('shake', 0.14, 0.25, 2.6, { above: 2000 });
    take.file('click', 0.5, 0.55, 1.1);
  }),
  range3: heard(0.57, (take) => {
    take.file('cloth-belt', 0, 0.35, 1.2);
    take.file('iron-latch', 0.2, 0.75, 0.68);
    take.file('iron-latch', 0.38, 0.8, 0.55);
  }),
  range4: heard(1.09, (take) => {
    take.file('belt-2', 0, 0.5);
    lever(take, 0.18, 1.15);
  }),
  range5: heard(0.81, (take) => {
    take.file('cloth-belt', 0, 0.4);
    take.file('click', 0.22, 0.5, 0.75);
    take.file('steel-slide', 0.34, 0.22, 1.3);
    take.file('iron-latch', 0.52, 0.65, 0.85);
  }),
  'buffalo-rifle': heard(0.72, (take) => {
    take.file('cloth-belt', 0, 0.5, 0.75);
    take.file('click', 0.3, 0.7, 0.55);
    take.file('wood-medium', 0.42, 0.7, 0.75);
  }),
  binoculars: heard(1.17, (take) => {
    take.file('leather-case', 0, 0.7, 0.85);
    take.file('click', 0.26, 0.3, 1.9);
    take.file('click', 0.42, 0.22, 2.1);
  }),
  hideout: heard(0.46, (take) => {
    take.file('boot-1', 0, 0.7, 0.9);
    take.file('boot-2', 0.2, 0.55, 0.9);
    take.file('creak-1', 0.3, 0.4, 0.85);
    take.file('door-shut', 0.85, 0.75, 0.9);
  }),
  bible: heard(0.74, (take) => {
    take.file('book-open', 0, 0.6);
    take.file('page-1', 0.1, 0.6);
    take.file('book-shut', 0.72, 0.9, 0.85);
  }),
  'iron-plate': heard(0.67, (take) => {
    take.file('iron-plate', 0, 0.8, 0.75);
    take.file('belt-1', 0.24, 0.4);
  }),
  sombrero: heard(1, (take) => {
    for (let i = 0; i < 4; i++) {
      take.file('cloth-2', i * 0.1, 0.5 - i * 0.09, 1.7 + i * 0.12);
    }
    take.file('shake', 0.1, 0.14, 1.5, { above: 3000 });
  }),
  'ten-gallon-hat': heard(0.56, (take) => {
    take.file('cloth-1', 0, 0.6, 0.8);
    take.file('soft', 0.3, 0.8, 0.9);
  }),
} satisfies Partial<Record<CardKind, Signature>>;

/** What is played, from the hand or from the table. */
const PLAYED = {
  beer: heard(0.72, (take) => {
    take.file('card-slide-1', 0, 0.35, 0.6, { below: 1500 });
    mug(take, 0.22, 1);
    // The foam settles.
    take.noise(
      0.25,
      0.9,
      take.filter('highpass', 5200, 0.7, take.fading(0.08, 0.25, 0.9)),
    );
  }),
  saloon: heard(
    0.81,
    (take) => {
      for (const [time, pitch] of [
        [0, 1],
        [0.13, 1.09],
        [0.21, 0.93],
        [0.36, 1.16],
        [0.5, 1.02],
      ] as const) {
        toast(take, time, pitch, 1);
      }
      mug(take, 0.3, 0.6);
      honkyTonk(
        take,
        [
          [0.1, [60, 64, 67], 0.3],
          [0.45, [65, 69, 72], 0.3],
          [0.8, [67, 71, 74, 79], 0.6],
        ],
        0.07,
      );
    },
    0.25,
  ),
  stagecoach: heard(0.62, (take) => {
    gallop(take, 0, 4, { pace: 0.33, loud: 0.65, rate: 0.8, below: 1500 });
    take.file('belt-2', 0.05, 0.4, 1.2);
    wheels(take, 0, 1.5, { loud: 0.5, turns: 9 });
    take.file('creak-2', 0.7, 0.35, 1.3);
  }),
  payday: heard(0.54, (take) => {
    take.file('leather-drop', 0, 0.6, 0.8);
    take.file('coins-1', 0.08, 0.9, 0.95);
    take.file('coins-2', 0.55, 0.8, 1.1);
    take.file('coins-1', 0.75, 0.5, 1.25);
  }),
  store: heard(0.74, (take) => {
    // The bell above the door, swinging to a stop.
    for (const [time, level] of [
      [0, 1],
      [0.11, 0.7],
      [0.2, 0.45],
      [0.31, 0.25],
    ] as const) {
      take.ring(
        [
          [2093, 1, 0.5],
          [5480, 0.4, 0.25],
          [3300, 0.3, 0.3],
        ],
        time,
        0.12 * level,
      );
    }
    take.file('door-open', 0.05, 0.55, 1.05);
  }),
  steal: heard(0.91, (take) => {
    take.file('cloth-3', 0, 0.7, 1.35);
    take.file('leather-case', 0.14, 0.7, 1.2);
    take.file('coins-2', 0.26, 0.3, 1.5);
  }),
  drop: heard(0.62, (take) => {
    take.file('cloth-2', 0, 0.4, 1.5);
    take.file('metal-heavy', 0.16, 0.6, 1.1);
    take.file('wood-medium', 0.16, 0.7);
    take.file('click', 0.34, 0.35, 0.8);
    take.file('wood-light', 0.36, 0.4, 1.2);
  }),
  ambush: heard(
    0.66,
    (take) => {
      const riders = { nearing: true };
      gallop(take, 0, 4, { ...riders, pace: 0.3, loud: 0.6, rate: 0.7, below: 900 });
      gallop(take, 0.11, 4, {
        ...riders,
        pace: 0.29,
        loud: 0.5,
        rate: 0.85,
        below: 1300,
      });
      lever(take, 1.15, 1);
    },
    0.35,
  ),
  // Someone whistles besides: here they walk up to each other.
  duel: heard(0.63, (take) => {
    spur(take, 0.35, 0.3);
    spur(take, 0.95, 0.3);
    spur(take, 1.5, 0.36);
  }),
  whisky: heard(0.66, (take) => {
    cork(take);
    glug(take, 0.22, 6, { hz: 230, gap: 0.13, loud: 0.3 });
    toast(take, 1.12, 0.85, 2);
  }),
  tequila: heard(0.73, (take) => {
    glug(take, 0, 2, { hz: 420, gap: 0.1, loud: 0.22 });
    take.file('glass-1', 0.34, 0.8, 1.35);
    take.file('wood-medium', 0.34, 0.6, 1.1);
  }),
  canteen: heard(1.87, (take) => {
    take.file('click', 0, 0.35, 1.7);
    for (const [i, time] of [0.2, 0.52, 0.84].entries()) {
      water(take, time, 0.2, {
        loud: 0.14,
        from: 260 + i * 40,
        to: 620 + i * 60,
        rate: 60,
      });
      take.file('soft', time + 0.12, 0.25, 1.6);
    }
  }),
  brawl: heard(0.3, (take) => {
    punch(take, 0, 1);
    punch(take, 0.24, 0.8);
    take.file('plank-1', 0.46, 0.95, 0.85);
    take.file('plank-2', 0.52, 0.7, 1.1);
    shatter(take, 0.6, 0.8);
    punch(take, 0.98, 1);
  }),
  'honky-tonk': heard(
    1.12,
    (take) =>
      honkyTonk(
        take,
        [
          [0, [43, 60], 0.12],
          [0.13, [63], 0.05],
          [0.18, [64], 0.12],
          [0.31, [67], 0.12],
          [0.44, [48, 69], 0.12],
          [0.57, [72], 0.12],
          [0.7, [43, 70], 0.1],
          [0.83, [69], 0.1],
          [0.96, [48, 64, 67, 72], 0.5],
        ],
        0.17,
      ),
    0.3,
  ),
  'can-can': heard(
    1.94,
    (take) => {
      const beat = 0.105;
      honkyTonk(
        take,
        (
          [
            [0, [48, 72], 0.18],
            [2, [74], 0.09],
            [3, [77], 0.09],
            [4, [43, 76], 0.09],
            [5, [74], 0.09],
            [6, [48, 79], 0.18],
            [8, [43, 79], 0.18],
            [10, [79], 0.09],
            [11, [81], 0.09],
            [12, [48, 76], 0.09],
            [13, [77], 0.09],
            [14, [43, 74], 0.18],
          ] as const
        ).map(([at, keys, length]) => [at * beat, keys, length] as const),
        0.13,
      );
      // Heels on the stage.
      for (let i = 0; i < 8; i++) {
        take.file(pick<FileName>('hoof-1', 'hoof-3'), i * 2 * beat, 0.3, 1.4);
      }
    },
    0.3,
  ),
  'covered-wagon': heard(0.42, (take) => {
    wheels(take, 0, 1.7, { loud: 0.8, turns: 3 });
    take.file('creak-1', 0.1, 0.55, 0.7);
    take.file('creak-2', 0.95, 0.5, 0.65);
    for (const time of [0.3, 0.75, 1.2]) take.file('step', time, 0.45, 0.7);
  }),
  'mail-rider': heard(
    0.69,
    (take) => {
      gallop(take, 0, 4, { pace: 0.25, loud: 0.6, rate: 1.05, below: 2000 });
      postHorn(
        take,
        [
          [0.25, [72], 0.09],
          [0.38, [72], 0.09],
          [0.51, [79], 0.35],
        ],
        0.12,
      );
      take.file('page-2', 0.95, 0.6, 1.1);
    },
    0.3,
  ),
} satisfies Partial<Record<CardKind, Signature>>;

/** What stops a bullet, or steps out of its way. */
const saved = {
  // The bullet goes into the wood, and what was in there runs out.
  barrel: heard(0.36, (take) => {
    take.file('plank-2', 0, 1, 1.15);
    take.ring(
      [
        [145, 1, 0.3],
        [262, 0.5, 0.2],
      ],
      0,
      0.25,
    );
    water(take, 0.18, 0.9, { loud: 0.09, from: 700, to: 2200, rate: 70 });
  }),
  bible: heard(0.41, (take) => {
    take.file('punch-quick-1', 0, 0.6, 0.8, { below: 1800 });
    take.file('book-shut', 0, 0.9, 0.75);
    for (let i = 0; i < 4; i++) {
      take.file('page-1', 0.14 + i * 0.09, 0.4 - i * 0.07, 1.5 + i * 0.1);
    }
  }),
  'iron-plate': heard(0.64, (take) => {
    take.file('iron-plate', 0, 0.7, 1.15);
    take.file('metal-light', 0, 0.5, 0.9);
    ricochet(take, 0.02, 0.16);
  }),
  // Shot off, and it spins.
  sombrero: heard(0.94, (take) => {
    near(take, 0.3);
    for (let i = 0; i < 5; i++) {
      take.file('cloth-2', 0.08 + i * 0.09, 0.55 - i * 0.09, 1.9);
    }
  }),
  'ten-gallon-hat': heard(1.1, (take) => {
    near(take, 0.3);
    take.file('book-down', 0.04, 0.6, 1.3, { below: 1500 });
    take.file('cloth-1', 0.32, 0.55, 0.75);
  }),
  sidestep: heard(0.6, (take) => {
    near(take, 0.4);
    take.file('boot-2', 0, 0.9, 1.25);
    take.file('boot-3', 0.1, 0.9, 1.35);
    spur(take, 0.22, 0.25);
  }),
} satisfies Partial<Record<CardKind, Signature>>;

/** A lever, down and up. */
function lever(take: Take, delay: number, rate: number) {
  take.file('iron-latch', delay, 0.5, 1.25 * rate);
  take.file('iron-latch', delay + 0.17, 0.6, rate);
}

export type HeardKind = keyof typeof LAID | keyof typeof PLAYED;
export type SavingKind = keyof typeof saved;

export const CARDS: Record<HeardKind, Signature> = { ...LAID, ...PLAYED };
export const SAVED: Record<SavingKind, Signature> = saved;
export const heardKinds = Object.keys(CARDS) as HeardKind[];
export const savingKinds = Object.keys(SAVED) as SavingKind[];

/** Whether a card of this kind has a sound of its own when it arrives like this. */
export const heardAs = (kind: CardKind, how: How): kind is HeardKind =>
  kind in (how === 'laid' ? LAID : PLAYED);
export const isSaving = (kind: CardKind): kind is SavingKind => kind in SAVED;
