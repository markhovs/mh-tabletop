/** How everything in the garden sounds: a little different every time. */
import { type Echo, type Mixer, Take } from '@mh-tabletop/ui';
import type { SideId } from '../../content/people';
import { PACE } from '../../pace';
import { FLARE } from '../flare';
import { HITS } from '../storm';
import type { FileName } from './files';

type Sound = Take<FileName>;

/** Open air, with hills far away. */
const GARDEN: Echo = { length: 2.4, level: 0.4, bright: 0.35, fall: 3.2 };

const chance = (least: number, most: number) => least + Math.random() * (most - least);
/** Close to a number: up to this part of it more or less. */
const near = (value: number, by = 0.04) => value * chance(1 - by, 1 + by);
const any = <T>(...all: readonly [T, ...T[]]): T =>
  all[Math.floor(Math.random() * all.length)] ?? all[0];

/** Five notes that go together in any order. */
const SCALE = [0, 2, 4, 7, 9] as const;
/** A step of the scale, from a first note; the sixth is the first again, higher. */
export const note = (degree: number, base = 392) =>
  base * 2 ** (((SCALE[degree % 5] ?? 0) + 12 * Math.floor(degree / 5)) / 12);

/** Lightning close by: a dry tear, a crack, and the thunder that rolls off. */
const crack = (take: Sound, at: number, loud: number) => {
  take.hiss(at, {
    type: 'highpass',
    from: 5200,
    to: 2200,
    q: 0.5,
    up: 0.002,
    down: 0.07,
    level: 0.22 * loud,
    wet: 0.25,
  });
  take.hiss(at + 0.03, {
    type: 'lowpass',
    from: 2600,
    to: 180,
    q: 0.5,
    up: 0.004,
    down: 0.42,
    level: 0.45 * loud,
    wet: 0.5,
  });
  take.tone(74, at + 0.02, {
    to: 31,
    up: 0.006,
    down: 0.9,
    level: 0.45 * loud,
    wet: 0.3,
  });
  take.hiss(at + 0.2, {
    type: 'lowpass',
    from: 300,
    to: 70,
    q: 0.4,
    up: 0.12,
    down: 1.8,
    level: 0.24 * loud,
    wet: 0.7,
  });
};

/** A small bell, as of glass. */
export const bell = (
  take: Sound,
  hz: number,
  delay: number,
  level = 0.16,
  down = 1.6,
) => {
  for (const [part, loud, long] of [
    [1, 1, 1],
    [2.01, 0.42, 0.6],
    [3.02, 0.16, 0.35],
    [5.4, 0.08, 0.18],
  ] as const)
    take.tone(hz * part, delay, { down: down * long, level: level * loud, wet: 0.5 });
};

const pluck = (take: Sound, hz: number, delay: number, level = 0.2) => {
  take.tone(hz, delay, { type: 'triangle', down: 0.9, level, wet: 0.45 });
  take.tone(hz * 2, delay, { down: 0.35, level: level * 0.3, wet: 0.3 });
  take.hiss(delay, {
    from: 2600,
    to: 2600,
    q: 1,
    up: 0.002,
    down: 0.03,
    level: level * 0.25,
    wet: 0,
  });
};

const times = (count: number, what: (i: number) => void) => {
  for (let i = 0; i < count; i++) what(i);
};

const RECIPES = {
  /** Blossom orchards: leaves, wood, three notes on a flute. */
  garden0(take: Sound) {
    times(7, (i) => {
      const hz = near(4200, 0.3);
      take.hiss(i * near(0.09, 0.4), {
        from: hz,
        to: hz,
        up: 0.03,
        down: 0.16,
        level: 0.09,
        wet: 0.25,
      });
    });
    take.file(any('wood-1', 'wood-2'), 0.06, { level: 0.4, rate: 0.8, wet: 0.3 });
    const first = any(2, 4, 5);
    [0, 2, 4].forEach((step, i) => {
      take.tone(note(first + step, 294), 0.12 + i * 0.13, {
        type: 'triangle',
        up: 0.006,
        down: 0.5,
        level: 0.13,
        wet: 0.5,
      });
    });
  },
  /** Amber cliffs: picks, and drops that ring. */
  garden1(take: Sound) {
    take.file(any('pick-1', 'pick-2'), 0, { level: 0.42, rate: 1.25, wet: 0.35 });
    take.file(any('pick-1', 'pick-2'), near(0.24, 0.15), {
      level: 0.3,
      rate: 1.45,
      wet: 0.35,
    });
    times(4, (i) => {
      bell(
        take,
        near(note(any(5, 6, 8, 9), 330), 0.01),
        0.3 + i * near(0.07, 0.4),
        0.06,
        0.5,
      );
    });
    take.tone(near(196), 0.22, { to: 165, up: 0.03, down: 0.9, level: 0.16, wet: 0.4 });
  },
  /** Moth meadows: wings, then three soft calls. */
  garden2(take: Sound) {
    const beats = near(17, 0.15);
    times(11, (i) => {
      const hz = near(620, 0.15);
      take.hiss(i / beats, {
        from: hz,
        to: hz,
        q: 1.4,
        up: 0.012,
        down: 0.035,
        level: 0.2 * Math.sin(((i + 1) / 12) * Math.PI) + 0.01,
        wet: 0.15,
      });
    });
    const first = any(5, 7, 8);
    [0, 1, 3].forEach((step, i) => {
      take.tone(note(first + step, 262), 0.15 + i * 0.2, {
        up: 0.12,
        down: 0.9,
        level: 0.14,
        wet: 0.7,
      });
    });
  },
  /** Sun terraces: water running down, and a harp. */
  garden3(take: Sound) {
    times(9, (i) => {
      const hz = near(900, 0.45);
      take.tone(hz, i * near(0.075, 0.5), {
        to: hz * 1.7,
        up: 0.008,
        down: 0.07,
        level: 0.07,
        wet: 0.35,
      });
    });
    take.hiss(0, {
      from: 1800,
      to: 1800,
      q: 0.5,
      up: 0.15,
      down: 0.8,
      level: 0.035,
      wet: 0.2,
    });
    const first = any(3, 5);
    [0, 2, 4, 7].forEach((step, i) => {
      pluck(take, note(first + step, 262), 0.1 + i * 0.085, 0.11);
    });
  },
  /** Crystal peaks. */
  garden4(take: Sound) {
    const first = any(5, 7, 9);
    [0, 2, 5, 7].forEach((step, i) => {
      bell(take, note(first + step, 523), i * near(0.07, 0.3), 0.085, 2.2);
    });
    take.tone(note(first, 523), 0, { up: 0.4, down: 1.6, level: 0.03, wet: 0.8 });
  },

  /** Golden gardens: a shimmer that rises, and four bells. */
  golden(take: Sound) {
    times(9, (i) => {
      take.tone(note(10 + (i % 5), 392), i * near(0.06, 0.3), {
        up: 0.01,
        down: 0.35,
        level: 0.03,
        wet: 0.7,
      });
    });
    [5, 7, 9, 12].forEach((step, i) => {
      bell(take, note(step, 392), 0.12 + i * 0.12, 0.1, 2);
    });
  },

  dice(take: Sound) {
    take.file(any('dice-1', 'dice-2', 'dice-3'), 0, { level: 0.95, wet: 0.12 });
  },
  bridge(take: Sound) {
    take.file('creak', 0, { level: 0.22, rate: 1.2, wet: 0.12 });
    (['plank-1', 'plank-2', 'plank-3'] as const).forEach((plank, i) => {
      take.file(plank, 0.02 + i * 0.1, { level: 0.5, rate: 1 + i * 0.09, wet: 0.15 });
    });
  },
  /** An airship is built: cloth fills with air, and it lifts off. */
  airship(take: Sound) {
    take.file('cloth-1', 0, { level: 0.6, rate: 0.85, wet: 0.15 });
    take.file('creak', 0.12, { level: 0.25, rate: 0.9, wet: 0.15 });
    take.hiss(0.05, {
      from: 320,
      to: 900,
      q: 0.8,
      up: 0.25,
      down: 0.4,
      level: 0.14,
      wet: 0.3,
    });
    [4, 7].forEach((step, i) => {
      take.tone(note(step, 262), 0.2 + i * 0.13, {
        type: 'triangle',
        up: 0.03,
        down: 0.7,
        level: 0.1,
        wet: 0.5,
      });
    });
  },
  /** An airship flies to another place. */
  sail(take: Sound) {
    take.file('cloth-2', 0, { level: 0.5, rate: 0.8, wet: 0.15 });
    take.hiss(0, {
      from: 400,
      to: 1300,
      q: 0.9,
      up: 0.5,
      down: 0.7,
      level: 0.2,
      wet: 0.35,
    });
    take.file('creak', 0.95, { level: 0.22, rate: 1.1, wet: 0.15 });
    [5, 7, 8].forEach((step, i) => {
      take.tone(note(step, 262), 0.15 + i * 0.3, {
        type: 'triangle',
        up: 0.05,
        down: 0.6,
        level: 0.08,
        wet: 0.6,
      });
    });
  },
  /** Clouds blow away from a garden, and it rises. */
  clouds(take: Sound) {
    take.hiss(0, {
      from: 1500,
      to: 350,
      q: 0.6,
      up: 0.3,
      down: 1.2,
      level: 0.22,
      wet: 0.5,
    });
    take.tone(98, 0.1, { to: 147, up: 0.5, down: 0.9, level: 0.2, wet: 0.4 });
    [3, 5, 7, 9, 10].forEach((step, i) => {
      bell(take, note(step), 0.5 + i * 0.14, 0.07, 1.6);
    });
  },
  /** The raiders and the stormships are at each other: two cracks and splintering wood. */
  clash(take: Sound) {
    crack(take, 0, 0.32);
    take.file('wood-2', 0.05, { level: 0.8, rate: 0.7, wet: 0.2 });
    take.file('plank-2', 0.22, { level: 0.6, rate: 0.75, wet: 0.2 });
    crack(take, 0.36, 0.2);
  },
  /** An airship is charged: a rising hum, sparks, and a small crack. */
  armed(take: Sound) {
    take.tone(92, 0, {
      type: 'sawtooth',
      to: 370,
      up: 0.35,
      down: 0.4,
      level: 0.07,
      wet: 0.4,
    });
    for (let i = 0; i < 5; i++)
      take.hiss(0.1 + i * 0.09, {
        type: 'highpass',
        from: 4200 + i * 500,
        to: 3000,
        q: 0.8,
        up: 0.002,
        down: 0.05,
        level: 0.12,
        wet: 0.3,
      });
    crack(take, 0.55, 0.24);
  },
  /** Another step of a wonder: stones are set, and three bells climb. */
  raised(take: Sound) {
    (['place', 'plank-1', 'place'] as const).forEach((file, i) => {
      take.file(file, i * 0.16, { level: 0.8, rate: 0.72 + i * 0.06, wet: 0.2 });
    });
    [3, 5, 8].forEach((step, i) => {
      bell(take, note(step), 0.5 + i * 0.13, 0.11, 1.7);
    });
  },
  /** The raider flies on: a low horn, torn cloth and chains. */
  raider(take: Sound) {
    for (const [hz, level] of [
      [73, 0.2],
      [110, 0.12],
      [116, 0.07],
    ] as const)
      take.tone(hz, 0, {
        type: 'sawtooth',
        to: hz * 0.94,
        up: 0.12,
        down: 1.3,
        level,
        wet: 0.5,
      });
    take.hiss(0, {
      from: 260,
      to: 800,
      q: 0.9,
      up: 0.5,
      down: 0.8,
      level: 0.22,
      wet: 0.4,
    });
    take.file('cloth-2', 0.35, { level: 0.6, rate: 0.6, wet: 0.2 });
    times(4, (i) => {
      take.file(any('pick-1', 'pick-2'), 0.6 + i * near(0.13, 0.3), {
        level: 0.16,
        rate: 1.7,
        wet: 0.3,
      });
    });
  },
  cottage(take: Sound) {
    take.file('plank-1', 0, { level: 0.6, rate: 0.8, wet: 0.12 });
    take.file(any('wood-1', 'wood-2'), 0.11, { level: 0.6, rate: 0.95, wet: 0.12 });
    take.file(any('wood-1', 'wood-2'), 0.22, { level: 0.5, rate: 1.15, wet: 0.12 });
    bell(take, note(any(5, 7), 523), 0.36, 0.11, 1.1);
  },
  windmill(take: Sound) {
    take.file('plank-2', 0, { level: 0.7, rate: 0.65, wet: 0.12 });
    take.file('plank-3', 0.14, { level: 0.55, rate: 0.8, wet: 0.12 });
    take.file('cloth-1', 0.3, { level: 0.5, rate: 0.8, wet: 0.12 });
    times(3, (i) => {
      take.hiss(0.35 + i * 0.3, {
        from: 420,
        to: 700,
        up: 0.1,
        down: 0.22,
        level: 0.12,
        wet: 0.3,
      });
    });
    [5, 7, 9].forEach((step, i) => {
      bell(take, note(step, 440), 0.38 + i * 0.12, 0.1, 1.6);
    });
  },
  /** A card is drawn. */
  card(take: Sound) {
    take.file('slide', 0, { level: 0.8, wet: 0.12 });
    take.hiss(0.08, { from: 2200, to: 5000, up: 0.1, down: 0.3, level: 0.05, wet: 0.5 });
  },
  /** A card is played. */
  flip(take: Sound) {
    take.file('place', 0, { level: 0.8, wet: 0.12 });
    [7, 9, 12].forEach((step, i) => {
      take.tone(note(step), 0.08 + i * 0.07, {
        up: 0.01,
        down: 0.8,
        level: 0.06,
        wet: 0.7,
      });
    });
  },
  /** A good reaches your hand. */
  gain(take: Sound) {
    pluck(take, note(any(5, 6, 7, 8, 9)), 0, 0.07);
  },
  offer(take: Sound) {
    pluck(take, note(5), 0, 0.17);
    pluck(take, note(7), 0.13, 0.17);
  },
  trade(take: Sound) {
    take.file('slide', 0, { level: 0.5, rate: 1.15, wet: 0.1 });
    take.file('slide', 0.13, { level: 0.5, rate: 1.25, wet: 0.1 });
    pluck(take, note(5), 0.16, 0.15);
    pluck(take, note(8), 0.26, 0.15);
  },
  /** Someone turns an offer down. */
  no(take: Sound) {
    take.tone(294, 0, { type: 'triangle', up: 0.01, down: 0.22, level: 0.17, wet: 0.2 });
    take.tone(247, 0.13, {
      type: 'triangle',
      up: 0.01,
      down: 0.3,
      level: 0.17,
      wet: 0.2,
    });
  },
  turn(take: Sound) {
    bell(take, note(5), 0, 0.15, 1.4);
    bell(take, note(8), 0.17, 0.15, 1.9);
  },
  tap(take: Sound) {
    take.tone(near(700), 0, {
      type: 'triangle',
      up: 0.002,
      down: 0.05,
      level: 0.06,
      wet: 0.08,
    });
  },
  /** Thunder: a 7. */
  seven(take: Sound) {
    crack(take, 0, 0.45);
    take.tone(62, 0, { to: 38, up: 0.05, down: 1.8, level: 0.5, wet: 0.3 });
    take.hiss(0, {
      type: 'lowpass',
      from: 900,
      to: 200,
      q: 0.4,
      up: 0.03,
      down: 0.35,
      level: 0.32,
      wet: 0.6,
    });
    take.hiss(0.25, {
      type: 'lowpass',
      from: 260,
      to: 80,
      q: 0.4,
      up: 0.1,
      down: 2.2,
      level: 0.26,
      wet: 0.7,
    });
    take.tone(147, 0, {
      type: 'sawtooth',
      to: 139,
      up: 0.1,
      down: 1.6,
      level: 0.07,
      wet: 0.5,
    });
  },
  /** The storm flies to another garden. */
  storm(take: Sound) {
    take.hiss(0, {
      from: 300,
      to: 1100,
      q: 0.9,
      up: 0.55,
      down: 0.9,
      level: 0.28,
      wet: 0.5,
    });
    take.hiss(0.35, {
      type: 'highpass',
      from: 2400,
      to: 2400,
      q: 0.5,
      up: 0.5,
      down: 1.1,
      level: 0.16,
      wet: 0.3,
    });
    crack(take, (PACE.storm / 1000) * HITS, 1);
  },
  /** A gust out of the storm that carries something off. */
  gust(take: Sound) {
    take.hiss(0, {
      from: 380,
      to: 2300,
      q: 1.3,
      up: 0.28,
      down: 0.16,
      level: 0.26,
      wet: 0.3,
    });
    take.hiss(0.34, {
      from: 1900,
      to: 500,
      q: 0.9,
      up: 0.1,
      down: 0.7,
      level: 0.15,
      wet: 0.4,
    });
    // What it carries flutters.
    for (let i = 0; i < 9; i++)
      take.hiss(0.34 + i * 0.085, {
        from: 1500 + (i % 2) * 900,
        to: 900,
        q: 1.8,
        up: 0.015,
        down: 0.07,
        level: 0.13 * (1 - i * 0.06),
        wet: 0.25,
      });
    take.file('slide', 0.3, { level: 0.7, rate: 1.25, wet: 0.1 });
  },
  steal(take: Sound) {
    take.hiss(0, {
      from: 700,
      to: 3000,
      q: 1.2,
      up: 0.12,
      down: 0.2,
      level: 0.2,
      wet: 0.2,
    });
    take.file('slide', 0.18, { level: 0.7, rate: 1.2, wet: 0.1 });
    take.tone(330, 0.2, {
      type: 'triangle',
      to: 220,
      up: 0.01,
      down: 0.4,
      level: 0.08,
      wet: 0.4,
    });
  },
  /** A lost lantern: its flame wakes, and four warm bells rise. */
  lantern(take: Sound) {
    take.hiss(0, {
      from: 900,
      to: 2400,
      q: 0.8,
      up: 0.12,
      down: 0.3,
      level: 0.1,
      wet: 0.4,
    });
    [2, 4, 5, 7].forEach((step, i) => {
      bell(take, note(step, 523), 0.06 + i * 0.13, 0.1, 1.9);
    });
  },
  /** Kites leave their string: cloth in the wind, and a whistle that climbs. */
  kite(take: Sound) {
    take.file(any('cloth-1', 'cloth-2'), 0, { level: 0.5, rate: 1.35, wet: 0.2 });
    times(6, (i) => {
      take.hiss(0.05 + i * 0.07, {
        from: near(1500, 0.2),
        to: 2300,
        q: 1.6,
        up: 0.015,
        down: 0.05,
        level: 0.11 * (1 - i * 0.1),
        wet: 0.25,
      });
    });
    const first = any(5, 7);
    [0, 2, 4].forEach((step, i) => {
      take.tone(note(first + step), 0.12 + i * 0.12, {
        type: 'triangle',
        up: 0.02,
        down: 0.45,
        level: 0.08,
        wet: 0.55,
      });
    });
  },
  /** The longest route, or the storm circle. */
  prize(take: Sound) {
    [5, 7, 8, 10, 12].forEach((step, i) => {
      bell(take, note(step), i * 0.1, 0.1, 1.7);
    });
    take.file('cloth-2', 0, { level: 0.4, rate: 0.9, wet: 0.12 });
  },
  win(take: Sound) {
    (
      [
        [0, 2, 4],
        [1, 3, 5],
        [2, 4, 7],
      ] as const
    ).forEach((chord, bar) => {
      chord.forEach((step, i) => {
        pluck(take, note(step, 262), bar * 0.42 + i * 0.06, 0.2);
        take.tone(note(step, 131), bar * 0.42, {
          type: 'triangle',
          up: 0.2,
          down: 1.1,
          level: 0.06,
          wet: 0.6,
        });
      });
    });
    [5, 7, 9, 10, 12, 14, 15].forEach((step, i) => {
      bell(take, note(step), 1.4 + i * 0.11, 0.1, 2.4);
    });
    for (const step of [5, 9, 12])
      take.tone(note(step, 196), 1.35, {
        type: 'triangle',
        up: 0.3,
        down: 3.2,
        level: 0.07,
        wet: 0.8,
      });
  },
  /** Little time is left. */
  clock(take: Sound) {
    take.tone(1046.5, 0, { up: 0.008, down: 0.07, level: 0.14, wet: 0.3 });
  },
} satisfies Record<string, (take: Sound) => void>;

export type SoundName = keyof typeof RECIPES;
export const SOUNDS = Object.keys(RECIPES) as SoundName[];

export type SoundMixer = Mixer<FileName>;

/** Plays a sound `at` a time on the mixer's clock, in seconds. */
export const perform = (name: SoundName, mixer: SoundMixer, at: number) =>
  RECIPES[name](new Take(mixer, at, GARDEN));

/** Two bells, one step of the scale higher with every point. */
export function performPoint(points: number, mixer: SoundMixer, at: number) {
  const take: Sound = new Take(mixer, at, GARDEN);
  bell(take, note(points), 0, 0.2, 1.8);
  bell(take, note(points + 2), 0.09, 0.14, 1.8);
}

/** A flare: it rushes up, opens with a knock, and rings two bells of its side's own. */
export function performFlare(side: SideId, mixer: SoundMixer, at: number) {
  const take: Sound = new Take(mixer, at, GARDEN);
  const { climbs } = FLARE;
  take.hiss(0, {
    from: 700,
    to: 3600,
    q: 1.4,
    up: 0.3,
    down: 0.14,
    level: 0.11,
    wet: 0.3,
  });
  take.tone(130, climbs, { to: 60, down: 0.22, level: 0.2, wet: 0.5 });
  bell(take, note(3 + side * 2), climbs, 0.17, 1.7);
  bell(take, note(5 + side * 2), climbs + 0.11, 0.12, 1.9);
  times(5, (i) => {
    take.hiss(climbs + 0.15 + i * 0.13, {
      from: 6500,
      to: 6500,
      q: 3,
      up: 0.002,
      down: 0.04,
      level: 0.025,
      wet: 0.3,
    });
  });
}
