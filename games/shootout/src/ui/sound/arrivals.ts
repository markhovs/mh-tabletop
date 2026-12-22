/** What is heard as an event arrives: it is nailed up, unless it has a sound of its own. */
import type { EventId } from '../../types';
import type { FileName } from './files';
import { gallop, punch } from './saloon';
import type { Signature } from './signatures';
import { hzOf, pick, type Take } from './take';

/** A handbill is slapped on the wall, and nailed there with two blows. */
function nailed(take: Take) {
  take.file('page-1', 0, 0.8, 0.9);
  take.file('book-down', 0.16, 0.6, 1.1);
  for (const [at, loud] of [
    [0.42, 0.8],
    [0.66, 1],
  ] as const) {
    take.file('wood-heavy', at, 0.75 * loud, 1.25);
    take.file('metal-light', at, 0.3 * loud, 1.5);
  }
}

/** What a large bell rings with: each tone beside its note, how loud, and for how long. */
const PARTIALS = [
  [0.5, 0.1, 3.4],
  [1, 0.16, 2.8],
  [1.19, 0.08, 2.1],
  [1.5, 0.06, 1.7],
  [2, 0.08, 1.5],
  [2.66, 0.04, 0.9],
  [4.1, 0.03, 0.4],
] as const;

function strike(take: Take, delay: number, hz: number, loud: number) {
  for (const [ratio, level, length] of PARTIALS) {
    take.tone(
      'sine',
      hz * ratio,
      delay,
      length,
      take.fading(level * loud, delay, length),
    );
  }
}

/** The church bells ring. */
function church(take: Take) {
  strike(take, 0, 294, 1);
  strike(take, 0.95, 247, 0.9);
  strike(take, 1.9, 294, 0.75);
}

/** A clock ticks, and then strikes. */
function clock(take: Take) {
  for (let i = 0; i < 4; i++) {
    const tock = i % 2 === 1;
    take.file('click', i * 0.42, tock ? 0.5 : 0.8, tock ? 0.8 : 0.95, { vary: 0 });
  }
  [1.7, 2.75, 3.8].forEach((at, i) => {
    strike(take, at, 165, 1.1 - i * 0.15);
    take.file('metal-heavy', at, 0.18, 0.7);
  });
}

/** One breath of a steam whistle: a chord that slides up as it begins, and down as it ends. */
function steam(take: Take, delay: number, length: number) {
  const start = take.at + delay;
  for (const [midi, level] of [
    [63, 0.05],
    [66, 0.05],
    [70, 0.045],
    [75, 0.03],
  ] as const) {
    const hz = hzOf(midi);
    const out = take.swelling(level, delay, 0.09, length);
    const { frequency } = take.tone('triangle', hz, delay, length, out);
    frequency.setValueAtTime(hz * 0.96, start);
    frequency.linearRampToValueAtTime(hz, start + 0.12);
    frequency.setValueAtTime(hz, start + length * 0.7);
    frequency.linearRampToValueAtTime(hz * 0.93, start + length);
    const reed = take.swelling(level * 0.35, delay, 0.09, length);
    take.tone('sawtooth', hz, delay, length, take.filter('lowpass', 1500, 0.7, reed));
  }
  const hiss = take.swelling(0.06, delay, 0.06, length);
  take.noise(delay, length, take.filter('bandpass', 2600, 0.8, hiss));
}

/** A train whistles twice, and pulls away. */
function train(take: Take) {
  steam(take, 0, 0.5);
  steam(take, 0.62, 1.25);
  for (let i = 0; i < 6; i++) {
    const at = 1.5 + i * (0.27 - i * 0.012);
    const puff = take.fading(0.4, at, 0.16);
    take.noise(at, 0.16, take.filter('bandpass', i % 2 === 1 ? 420 : 560, 0.9, puff));
  }
}

/** The wind howls, and a door creaks in it. */
function wind(take: Take) {
  for (const [at, length, hz, loud] of [
    [0, 2.9, 520, 0.42],
    [0.7, 2.2, 830, 0.22],
  ] as const) {
    const start = take.at + at;
    const swell = take.swelling(loud, at, length * 0.45, length);
    const air = take.filter('bandpass', hz, 7, swell);
    air.frequency.setValueAtTime(hz * 0.8, start);
    air.frequency.linearRampToValueAtTime(hz * 1.5, start + length * 0.4);
    air.frequency.linearRampToValueAtTime(hz * 0.75, start + length);
    take.noise(at, length, air);
  }
  take.file('door-creak', 1.15, 0.4, 0.75);
}

/** The cylinder of a revolver is spun, slows down, and stops. */
function cylinder(take: Take) {
  take.file('latch', 0, 0.6, 1.2);
  let at = 0.2;
  for (let i = 0; i < 17; i++) {
    take.file('click', at, 0.55 - i * 0.012, 1.55 - i * 0.03, { vary: 0.02 });
    at += 0.032 + i * i * 0.00075;
  }
  take.file('iron-latch', at + 0.12, 0.8, 1.2);
}

/** Three knocks of the gavel. */
function gavel(take: Take) {
  for (const [at, loud] of [
    [0, 1],
    [0.27, 0.8],
    [0.62, 1.1],
  ] as const) {
    take.file('wood-heavy', at, 0.9 * loud, 1.45);
    take.file('plank-1', at, 0.35 * loud, 1.2);
  }
}

/** Hooves come closer. */
const horses = (take: Take) =>
  gallop(take, 0, 5, { pace: 0.34, loud: 0.8, rate: 1, below: 2200, nearing: true });

/** Two cuffs click shut, and the chain between them rattles. */
function cuffs(take: Take) {
  for (const [start, pitch, latch, loud, shut] of [
    [0, 1.7, 0.3, 0.8, 1.35],
    [0.62, 1.6, 0.92, 0.9, 1.25],
  ] as const) {
    for (let i = 0; i < 6; i++) {
      take.file('click', start + i * 0.045, 0.6, pitch + i * 0.05);
    }
    take.file('iron-latch', latch, loud, shut);
  }
  take.file('rattle', 1.05, 0.35, 1.2);
}

/** Riders stop outside, the door flies open, and boots walk in. */
function gang(take: Take) {
  gallop(take, 0, 5, { pace: 0.31, loud: 0.6, rate: 0.85, below: 1500, nearing: true });
  take.file('door-open', 1.55, 0.8, 0.9);
  punch(take, 1.72, 0.4);
  for (const at of [1.95, 2.25]) {
    take.file(pick<FileName>('boot-1', 'boot-2', 'boot-3'), at, 0.8, 0.85);
  }
}

export const ARRIVALS = {
  nailed: { make: nailed, echo: 0.2, loud: 0.8 },
  train: { make: train, echo: 0.6, loud: 2.6 },
  church: { make: church, echo: 0.45, loud: 0.8 },
  clock: { make: clock, echo: 0.4, loud: 0.85 },
  wind: { make: wind, echo: 0.5, loud: 1.1 },
  cylinder: { make: cylinder, echo: 0.15, loud: 1 },
  gavel: { make: gavel, echo: 0.35, loud: 0.8 },
  horses: { make: horses, echo: 0.15, loud: 0.8 },
  cuffs: { make: cuffs, echo: 0.15, loud: 1 },
  gang: { make: gang, echo: 0.25, loud: 0.8 },
} satisfies Record<string, Signature>;

const OWN: Partial<Record<EventId, Signature>> = {
  train: ARRIVALS.train,
  preacher: ARRIVALS.church,
  sermon: ARRIVALS.church,
  twelve: ARRIVALS.clock,
  'ghost-town': ARRIVALS.wind,
  'back-from-grave': ARRIVALS.wind,
  'who-flinches': ARRIVALS.cylinder,
  judge: ARRIVALS.gavel,
  'fresh-horses': ARRIVALS.horses,
  handcuffs: ARRIVALS.cuffs,
  gang: ARRIVALS.gang,
};

export const arrivalOf = (event: EventId): Signature => OWN[event] ?? ARRIVALS.nailed;
