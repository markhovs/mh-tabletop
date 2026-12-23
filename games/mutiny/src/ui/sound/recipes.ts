/** How everything on the station sounds. */
import { type Echo, type Mixer, Take } from '@mh-tabletop/ui';
import type { Character } from '../../types';
import type { FileName } from './files';

type Sound = Take<FileName>;

/** Metal all around. */
const STATION: Echo = { length: 1.9, level: 0.3, bright: 0.5, fall: 3 };

const chance = (least: number, most: number) => least + Math.random() * (most - least);

const thud = (take: Sound, delay: number, level = 0.7, hz = 80) => {
  take.tone(hz, delay, { to: hz * 0.4, down: 0.4, level, wet: 0.7 });
  take.hiss(delay, { from: 700, to: 160, up: 0.002, down: 0.08, level: level * 0.4 });
};

const bell = (take: Sound, hz: number, delay: number, level = 0.12, down = 1) => {
  take.tone(hz, delay, { down, level });
  take.tone(hz * 2.76, delay, { down: down * 0.35, level: level * 0.3 });
  take.tone(hz * 5.4, delay, { down: down * 0.12, level: level * 0.14 });
};

/** Each character has a short call of their own. */
const CALLS: Readonly<Record<Character, readonly number[]>> = {
  quartermaster: [261.6, 392, 523.3],
  saboteur: [233.1, 220, 164.8],
  smuggler: [392, 493.9, 440],
  envoy: [440, 554.4, 659.3],
  engineer: [329.6, 415.3, 622.3],
};

/** A hologram stands up, crackling, and calls. */
const hologram = (who: Character) => (take: Sound) => {
  take.hiss(0, { from: 300, to: 3400, q: 2.2, up: 0.32, down: 0.3, level: 0.16 });
  for (let i = 0; i < 7; i++) {
    take.hiss(chance(0, 0.45), {
      from: 4200,
      to: 2600,
      q: 5,
      up: 0.001,
      down: 0.025,
      level: 0.18,
      wet: 0.4,
    });
  }
  for (const [i, hz] of CALLS[who].entries()) {
    const delay = 0.28 + i * 0.09;
    take.tone(hz, delay, { type: 'triangle', down: 0.6, level: 0.12, waver: 7 });
    take.tone(hz * 2, delay, { down: 0.3, level: 0.03 });
  }
};

const RECIPES = {
  card(take: Sound) {
    take.file('card', 0, { level: 0.5 });
  },
  press(take: Sound) {
    take.tone(880, 0, { down: 0.06, level: 0.13, wet: 0.2 });
    take.file('click', 0, { level: 0.3, rate: 1.7, wet: 0.2 });
  },
  /** It is your turn. */
  turn(take: Sound) {
    bell(take, 587.3, 0, 0.13);
    bell(take, 880, 0.13, 0.13);
  },
  /** Something is asked of you. */
  asked(take: Sound) {
    bell(take, 740, 0, 0.1, 0.5);
    bell(take, 740, 0.16, 0.1, 0.7);
  },
  quartermaster: hologram('quartermaster'),
  saboteur: hologram('saboteur'),
  smuggler: hologram('smuggler'),
  envoy: hologram('envoy'),
  engineer: hologram('engineer'),
  challenge(take: Sound) {
    take.tone(196, 0, { type: 'sawtooth', down: 0.3, level: 0.1 });
    take.tone(207.7, 0, { type: 'sawtooth', down: 0.3, level: 0.1 });
    thud(take, 0, 0.55, 90);
  },
  /** The light goes over a hologram. */
  scan(take: Sound) {
    for (let i = 0; i < 14; i++) {
      take.tone(900 + i * 70, i * 0.075, { down: 0.05, level: 0.05, wet: 0.7 });
    }
    take.hiss(0, { from: 500, to: 5200, q: 7, up: 0.95, down: 0.12, level: 0.35 });
    take.tone(110, 0, { to: 220, up: 0.9, down: 0.15, level: 0.16 });
  },
  /** It was true. */
  solid(take: Sound) {
    thud(take, 0, 0.55, 70);
    for (const [i, hz] of [392, 523.3, 659.3, 784].entries())
      bell(take, hz, i * 0.055, 0.1, 1.3);
  },
  /** It was a bluff. */
  static(take: Sound) {
    take.hiss(0, { from: 5200, to: 700, q: 0.4, down: 0.75, level: 0.5 });
    for (let i = 0; i < 16; i++) {
      take.hiss(chance(0, 0.7), {
        from: chance(900, 5900),
        to: 500,
        q: 3,
        up: 0.001,
        down: 0.03,
        level: 0.4,
        wet: 0.3,
      });
    }
    take.tone(520, 0, { type: 'square', to: 48, down: 0.55, level: 0.07 });
    take.tone(1300, 0.05, { type: 'sawtooth', to: 90, down: 0.35, level: 0.04 });
  },
  block(take: Sound) {
    take.tone(150, 0, { type: 'triangle', to: 120, down: 0.5, level: 0.26 });
    bell(take, 311.1, 0, 0.15, 0.9);
    take.hiss(0, { from: 1800, to: 500, q: 2, up: 0.01, down: 0.3, level: 0.2 });
  },
  cell(take: Sound) {
    take.file('glass', 0, { level: 0.35, rate: 1.25, wet: 0.4 });
    take.tone(1174, 0.02, { to: 1480, down: 0.14, level: 0.06 });
  },
  pay(take: Sound) {
    take.file('latch', 0, { level: 0.45, rate: 1.2 });
    take.tone(700, 0, { to: 320, down: 0.2, level: 0.07 });
  },
  supply(take: Sound) {
    take.hiss(0, {
      from: 260,
      to: 120,
      q: 0.6,
      up: 0.25,
      down: 0.6,
      level: 0.6,
      type: 'lowpass',
    });
    take.file('plate', 0.55, { level: 0.5, rate: 0.7 });
    take.file('latch', 0.75, { level: 0.4 });
  },
  steal(take: Sound) {
    take.hiss(0, { from: 700, to: 3000, q: 3, up: 0.09, down: 0.16, level: 0.5 });
    take.hiss(0.22, { from: 3000, to: 600, q: 3, up: 0.05, down: 0.2, level: 0.4 });
    take.tone(329.6, 0.1, { type: 'triangle', down: 0.16, level: 0.18 });
    take.tone(277.2, 0.24, { type: 'triangle', down: 0.24, level: 0.18 });
  },
  /** It ticks faster and faster. */
  fuse(take: Sound) {
    for (let i = 0; i < 6; i++) {
      take.tone(1244, 1.178 * (1 - 0.72 ** i), {
        type: 'square',
        down: 0.05,
        level: 0.09 + i * 0.012,
        wet: 0.5,
      });
    }
  },
  blast(take: Sound) {
    thud(take, 0, 1, 72);
    take.hiss(0, {
      from: 1500,
      to: 90,
      q: 0.4,
      down: 1.3,
      level: 1.5,
      type: 'lowpass',
    });
    take.file('metal-1', 0, { level: 0.7, rate: 0.6 });
    for (let i = 0; i < 9; i++) {
      take.hiss(chance(0.15, 0.95), {
        from: 5000,
        to: 2400,
        q: 4,
        up: 0.001,
        down: 0.03,
        level: 0.25,
      });
    }
  },
  repair(take: Sound) {
    for (let i = 0; i < 4; i++)
      take.file('click', i * 0.085, { level: 0.45, rate: 0.9 + i * 0.12 });
    take.hiss(0.38, { from: 6000, to: 3200, q: 2, up: 0.01, down: 0.3, level: 0.14 });
    for (const [i, hz] of [415.3, 622.3, 830.6].entries())
      bell(take, hz, 0.5 + i * 0.09, 0.11);
  },
  exchange(take: Sound) {
    for (const [i, hz] of [440, 554.4, 659.3, 880].entries()) {
      take.file('card', i * 0.13, { level: 0.4, rate: 0.9 + i * 0.08 });
      take.tone(hz, i * 0.13, { type: 'triangle', down: 0.35, level: 0.06 });
    }
  },
  /** A crew member is lost. */
  lost(take: Sound) {
    take.tone(220, 0, { type: 'triangle', to: 146.8, up: 0.02, down: 0.9, level: 0.2 });
    take.tone(174.6, 0.12, {
      type: 'triangle',
      to: 116.5,
      up: 0.02,
      down: 1,
      level: 0.14,
    });
    take.file('card', 0, { level: 0.4, rate: 0.7 });
  },
  alarm(take: Sound) {
    for (let i = 0; i < 3; i++) {
      take.tone(466.2, i * 0.5, { type: 'sawtooth', up: 0.03, down: 0.22, level: 0.15 });
      take.tone(349.2, 0.25 + i * 0.5, {
        type: 'sawtooth',
        up: 0.03,
        down: 0.22,
        level: 0.15,
      });
    }
  },
  /** The airlock opens, everything is sucked out, and it shuts. */
  hatch(take: Sound) {
    take.file('latch', 0, { level: 0.7, rate: 0.6 });
    take.hiss(0.1, { from: 2600, to: 900, q: 0.7, up: 0.03, down: 0.4, level: 0.3 });
    take.file('metal-2', 0.35, { level: 0.5, rate: 0.55 });
  },
  vacuum(take: Sound) {
    take.hiss(0, { from: 380, to: 2600, q: 0.6, up: 0.7, down: 0.35, level: 1.1 });
    take.hiss(0, { from: 140, to: 60, up: 0.1, down: 1.2, level: 0.9, type: 'lowpass' });
    take.tone(320, 0.2, { to: 60, down: 0.9, level: 0.07 });
  },
  shut(take: Sound) {
    take.file('metal-1', 0, { level: 0.95, rate: 0.5, wet: 1.2 });
    thud(take, 0, 0.9, 58);
    take.file('latch', 0.26, { level: 0.5, rate: 0.7 });
  },
  /** Someone leaves the station. */
  pod(take: Sound) {
    take.file('latch', 0, { level: 0.6, rate: 0.8 });
    thud(take, 0.15, 0.8, 64);
    take.hiss(0.15, { from: 240, to: 1500, q: 0.4, up: 0.12, down: 1.5, level: 0.9 });
    take.tone(196, 0.2, { type: 'triangle', to: 784, down: 1.7, level: 0.1 });
  },
  win(take: Sound) {
    const tune = [
      [196, 0],
      [293.7, 0.22],
      [392, 0.44],
      [587.3, 0.8],
      [784, 1.12],
    ] as const;
    for (const [hz, delay] of tune) {
      bell(take, hz, delay, 0.17, 2);
      take.tone(hz / 2, delay, { type: 'triangle', up: 0.03, down: 1.3, level: 0.13 });
    }
    for (const hz of [392, 493.9, 587.3, 784]) {
      take.tone(hz, 1.12, {
        type: 'triangle',
        up: 0.35,
        down: 2.6,
        level: 0.06,
        waver: 5,
      });
    }
    thud(take, 0, 0.5, 60);
    thud(take, 1.12, 0.7, 60);
  },
  /** Little time is left. */
  clock(take: Sound) {
    take.tone(1046.5, 0, { up: 0.008, down: 0.07, level: 0.14, wet: 0.3 });
  },
} satisfies Record<string, (take: Sound) => void>;

export type SoundName = keyof typeof RECIPES;
export const SOUNDS = Object.keys(RECIPES) as SoundName[];

/** Plays a sound `at` a time on the mixer's clock, in seconds. */
export const perform = (name: SoundName, mixer: Mixer<FileName>, at: number) =>
  RECIPES[name](new Take(mixer, at, STATION));
