/** How everything in the temple sounds. */
import { type Echo, type Mixer, Take } from '@mh-tabletop/ui';
import type { FileName } from './files';

type Sound = Take<FileName>;

/** Stone all around, which swallows the high notes first. */
const HALL: Echo = { length: 2.4, level: 0.32, bright: 0.32, fall: 3.2 };

const chance = (least: number, most: number) => least + Math.random() * (most - least);

const drum = (take: Sound, delay: number, level = 0.7, hz = 92) => {
  take.tone(hz, delay, { to: hz * 0.45, down: 0.34, level, wet: 0.7 });
  take.hiss(delay, { from: 900, to: 240, up: 0.002, down: 0.06, level: level * 0.3 });
};

const pluck = (take: Sound, hz: number, delay: number, level = 0.16) => {
  take.tone(hz, delay, { type: 'triangle', down: 0.9, level });
  take.tone(hz * 3.01, delay, { down: 0.22, level: level * 0.3 });
};

/** A slab grinding over rock: rough bursts over a rumble. */
function grind(take: Sound, length: number, loud = 1) {
  take.hiss(0, {
    from: 130,
    to: 95,
    q: 0.6,
    up: 0.08,
    down: length,
    level: 0.5 * loud,
    type: 'lowpass',
  });
  for (let at = 0; at < length; at += chance(0.045, 0.095)) {
    take.hiss(at, {
      from: chance(420, 920),
      to: 260,
      q: 1.6,
      up: 0.008,
      down: chance(0.05, 0.1),
      level: 0.26 * loud * (1 - (at / length) * 0.5),
      wet: 0.5,
    });
  }
}

const RECIPES = {
  /** A door is put down. */
  deal(take: Sound) {
    take.file(Math.random() < 0.5 ? 'stone-1' : 'stone-2', 0, {
      level: 0.26,
      rate: chance(0.62, 0.78),
      wet: 0.5,
    });
  },
  /** Your chambers close. */
  ready(take: Sound) {
    grind(take, 0.35, 0.6);
    take.file('stone-1', 0.36, { level: 0.45, rate: 0.55 });
  },
  /** The key is yours. */
  turn(take: Sound) {
    pluck(take, 293.7, 0, 0.14);
    pluck(take, 440, 0.16, 0.14);
  },
  /** The key flies to a door. */
  key(take: Sound) {
    take.file('click', 0, { level: 0.5, rate: 1.1 });
    take.hiss(0.03, { from: 900, to: 2600, up: 0.16, down: 0.3, level: 0.06 });
  },
  lock(take: Sound) {
    take.file('latch', 0, { level: 0.75, rate: 0.72 });
    take.file('stone-2', 0.22, { level: 0.4, rate: 0.5 });
  },
  /** Everyone holds their breath. */
  wait(take: Sound) {
    drum(take, 0, 0.5, 70);
    drum(take, 0.2, 0.34, 64);
    drum(take, 0.75, 0.6, 70);
    drum(take, 0.95, 0.42, 64);
  },
  slab(take: Sound) {
    grind(take, 0.95);
    take.file('stone-1', 1, { level: 0.6, rate: 0.45 });
  },
  gold(take: Sound) {
    for (const [i, hz] of [523.3, 659.3, 784, 1046.5, 1318.5].entries()) {
      pluck(take, hz, i * 0.07, 0.13);
    }
    take.file('coins-1', 0.12, { level: 0.6 });
    take.file('coins-2', 0.5, { level: 0.35 });
    take.tone(261.6, 0, { type: 'triangle', up: 0.05, down: 1.4, level: 0.1 });
  },
  fire(take: Sound) {
    drum(take, 0, 0.8, 80);
    take.hiss(0, { from: 220, to: 1500, q: 0.4, up: 0.14, down: 1.7, level: 1.5 });
    take.hiss(0.05, {
      from: 160,
      to: 80,
      up: 0.06,
      down: 1.9,
      level: 1.7,
      type: 'lowpass',
    });
    for (const hz of [110, 116.5]) {
      take.tone(hz, 0, { type: 'sawtooth', up: 0.03, down: 1.2, level: 0.07 });
    }
    for (let i = 0; i < 16; i++) {
      take.hiss(chance(0.2, 1.8), {
        from: 3000,
        to: 1400,
        q: 3,
        up: 0.001,
        down: 0.02,
        level: 0.22,
        wet: 0.3,
      });
    }
  },
  /** Only a draught, and pebbles. */
  empty(take: Sound) {
    take.hiss(0, { from: 520, to: 210, q: 5, up: 0.35, down: 1.1, level: 0.8 });
    take.tone(196, 0.1, { to: 174, down: 0.7, level: 0.09 });
    for (const [i, delay] of [0.5, 0.66, 0.77].entries()) {
      take.file('stone-2', delay, {
        level: 0.3 - i * 0.07,
        rate: 1.7 + i * 0.2,
        wet: 1.4,
      });
    }
  },
  /** A torch goes out. */
  torch(take: Sound) {
    take.hiss(0, { from: 2600, to: 300, q: 0.5, up: 0.02, down: 0.7, level: 0.3 });
    drum(take, 0.1, 0.45, 60);
    take.file('bell', 0.1, { level: 0.16, rate: 0.5, wet: 1.4 });
  },
  /** You learn who you are. */
  role(take: Sound) {
    drum(take, 0, 0.6);
    pluck(take, 220, 0.2);
    pluck(take, 329.6, 0.42);
    pluck(take, 311.1, 0.72);
  },
  /** The adventurers win. */
  adventurers(take: Sound) {
    const tune = [
      [392, 0],
      [523.3, 0.2],
      [587.3, 0.4],
      [659.3, 0.6],
      [784, 0.9],
      [659.3, 1.2],
      [784, 1.35],
      [1046.5, 1.6],
    ] as const;
    for (const [hz, delay] of tune) {
      pluck(take, hz, delay, 0.17);
      pluck(take, hz / 2, delay, 0.1);
      if (delay !== 0.2) drum(take, delay, 0.4, 96);
    }
    for (const hz of [523.3, 659.3, 784]) {
      take.tone(hz, 1.6, { type: 'triangle', up: 0.05, down: 2.2, level: 0.08 });
    }
    take.file('coins-1', 1.7, { level: 0.5 });
  },
  /** The guardians win. */
  guardians(take: Sound) {
    for (const delay of [0, 0.5, 1, 1.25, 1.5]) drum(take, delay, 0.75, 74);
    const tune = [
      [220, 0],
      [207.7, 0.5],
      [174.6, 1],
      [164.8, 1.5],
    ] as const;
    for (const [hz, delay] of tune) {
      pluck(take, hz, delay, 0.2);
      take.tone(hz / 2, delay, { type: 'triangle', up: 0.02, down: 1.1, level: 0.14 });
    }
    take.hiss(1.5, { from: 300, to: 120, up: 0.2, down: 2, level: 0.4 });
  },
  /** An owl somewhere in the dark. */
  owls(take: Sound) {
    for (const [delay, down] of [
      [0, 0.28],
      [0.42, 0.16],
      [0.62, 0.16],
    ] as const) {
      take.tone(330, delay, { to: 294, up: 0.05, down, level: 0.13, wet: 1.6 });
    }
  },
  /** Something stirs below. */
  deep(take: Sound) {
    for (const [hz, level] of [
      [55, 0.16],
      [58.3, 0.1],
      [82.4, 0.06],
    ] as const) {
      take.tone(hz, 0, { up: 2.2, down: 2.6, level, wet: 1.2 });
    }
    take.hiss(0, { from: 260, to: 420, q: 6, up: 1.8, down: 2.4, level: 0.12, wet: 1.6 });
  },
  /** One spark of a torch. */
  crackle(take: Sound) {
    take.hiss(0, {
      from: chance(2400, 3900),
      to: 1200,
      q: 4,
      up: 0.001,
      down: 0.015,
      level: 0.05,
      wet: 0.4,
    });
  },
} satisfies Record<string, (take: Sound) => void>;

export type SoundName = keyof typeof RECIPES;
export const SOUNDS = Object.keys(RECIPES) as SoundName[];

/** Plays a sound `at` a time on the mixer's clock, in seconds. */
export const perform = (name: SoundName, mixer: Mixer<FileName>, at: number) =>
  RECIPES[name](new Take(mixer, at, HALL));
