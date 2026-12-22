/** The things in a saloon, and outside its doors, that the cards sound like. */
import type { FileName } from './files';
import { hzOf, jitter, pick, type Take } from './take';

/** A bullet tears past from one side to the other. */
export function whiz(take: Take, loud = 0.55, hz = 5200) {
  const sweep = take.filter('bandpass', hz, 8, take.fading(loud, 0, 0.37));
  sweep.frequency.setValueAtTime(hz, take.at);
  sweep.frequency.exponentialRampToValueAtTime(hz / 4, take.at + 0.32);
  take.noise(0, 0.4, sweep);
}

/** One that misses, higher or lower each time. */
export const near = (take: Take, loud: number) =>
  whiz(take, loud, pick(5200, 4300, 6000));

/** A bullet glances off iron and sings away. */
export function ricochet(take: Take, delay: number, loud: number) {
  const start = take.at + delay;
  const song = take.tone('sine', 2900, delay, 0.6, take.fading(loud, delay, 0.6));
  song.frequency.setValueAtTime(2900 + jitter(300), start);
  song.frequency.exponentialRampToValueAtTime(1150, start + 0.55);
  take.shake(song.frequency, 34, 90, delay, 0.6);
  const spark = take.fading(loud * 2.5, delay, 0.05);
  take.noise(delay, 0.05, take.filter('highpass', 3000, 0.7, spark));
}

/** A dull blow, from `hz` down. */
export function blow(take: Take, delay: number, loud: number, hz: number) {
  const start = take.at + delay;
  const body = take.tone('sine', hz, delay, 0.3, take.fading(loud, delay, 0.28));
  body.frequency.setValueAtTime(hz + jitter(8), start);
  body.frequency.exponentialRampToValueAtTime(42, start + 0.25);
  const slap = take.fading(loud * 0.7, delay, 0.08);
  take.noise(delay, 0.08, take.filter('lowpass', 500, 0.7, slap));
}

/** A fist lands. */
export function punch(take: Take, delay: number, loud: number) {
  take.file(pick<FileName>('punch-heavy-1', 'punch-heavy-2'), delay, 0.9 * loud);
  take.file(
    pick<FileName>('punch-quick-1', 'punch-quick-2'),
    delay + 0.008,
    0.6 * loud,
    1.3,
  );
}

/** A cork leaves a bottle. */
export function cork(take: Take) {
  const pop = take.tone('sine', 420, 0, 0.07, take.fading(0.6, 0, 0.07));
  pop.frequency.setValueAtTime(420, take.at);
  pop.frequency.exponentialRampToValueAtTime(1300, take.at + 0.04);
  take.noise(0, 0.04, take.filter('bandpass', 1800, 1.2, take.fading(0.5, 0, 0.04)));
}

/** A bottle pours: each gulp a bubble, a little higher than the last. */
export function glug(
  take: Take,
  delay: number,
  gulps: number,
  { hz, gap, loud }: { hz: number; gap: number; loud: number },
) {
  for (let i = 0; i < gulps; i++) {
    const at = delay + i * gap * (1 + jitter(0.12));
    const pitch = hz * (1 + i * 0.06 + jitter(0.05));
    const bubble = take.tone('sine', pitch, at, 0.1, take.fading(loud, at, 0.1));
    bubble.frequency.setValueAtTime(pitch, take.at + at);
    bubble.frequency.exponentialRampToValueAtTime(pitch * 1.9, take.at + at + 0.08);
    const splash = take.fading(loud * 0.25, at, 0.06);
    take.noise(at, 0.06, take.filter('bandpass', pitch * 4, 3, splash));
  }
}

/**
 * Water: many small bubbles, each a tiny rising note, `rate` of them a second.
 * They are drawn into one buffer: as many tones at once would be too much for
 * a slow phone.
 */
export function water(
  take: Take,
  delay: number,
  length: number,
  { loud, from, to, rate }: { loud: number; from: number; to: number; rate: number },
) {
  const { sampleRate } = take.context;
  const bubbles = take.context.createBuffer(
    1,
    Math.ceil(sampleRate * (length + 0.1)),
    sampleRate,
  );
  const data = bubbles.getChannelData(0);
  for (let t = 0; t < length; t += (0.5 + Math.random()) / rate) {
    const hz = from * (to / from) ** (Math.random() ** 1.5);
    const samples = Math.floor(sampleRate * (0.02 + Math.random() * 0.05));
    const swell = Math.sin(Math.PI * Math.min(0.97, t / length + 0.06));
    const peak = loud * (0.3 + Math.random() * 0.7) * swell;
    const start = Math.floor(t * sampleRate);
    // Each sample turns a little faster, and is a little softer, than the last.
    const rises = 1.35 ** (1 / samples);
    const fades = (0.0001 / peak) ** (1 / samples);
    let step = (2 * Math.PI * hz) / sampleRate;
    let level = peak;
    let turn = 0;
    for (let i = start; i < start + samples; i++) {
      data[i] = (data[i] ?? 0) + Math.sin(turn) * level;
      turn += step;
      step *= rises;
      level *= fades;
    }
  }
  const source = take.context.createBufferSource();
  source.buffer = bubbles;
  source.connect(take.gain(1));
  source.start(take.at + delay);
  const wash = take.swelling(loud * 0.35, delay, length * 0.3, length);
  take.noise(delay, length, take.filter('bandpass', 900, 0.8, wash));
}

/** Two glasses touch, and the thin ring goes on; larger ones ring lower. */
export function toast(take: Take, delay: number, pitch: number, loud: number) {
  take.file(
    pick<FileName>('glass-thin-1', 'glass-thin-2'),
    delay,
    0.5 * loud,
    1.25 * pitch,
    { above: 900 },
  );
  take.ring(
    [
      [2350, 1, 0.8],
      [3910, 0.6, 0.55],
      [5720, 0.35, 0.3],
    ],
    delay,
    0.05 * loud,
    pitch,
  );
}

/** A thick mug set down: low and short, with wood under it. */
export function mug(take: Take, delay: number, loud: number) {
  take.file('glass-thick-1', delay, 0.7 * loud, 0.8);
  take.file('wood-medium', delay, 0.45 * loud, 0.8);
}

/** A tray of glasses goes: the crash first, then the pieces. */
export function shatter(take: Take, delay: number, loud: number) {
  take.file('glass-thick-2', delay, 0.8 * loud, 1.1);
  const crash = take.fading(0.25 * loud, delay, 0.1);
  take.noise(delay, 0.1, take.filter('highpass', 3500, 0.7, crash));
  for (let i = 0; i < 9; i++) {
    take.file(
      pick<FileName>('glass-thin-1', 'glass-thin-2', 'glass-1', 'glass-2'),
      delay + 0.05 + Math.random() ** 1.6 * 0.6,
      (0.45 - i * 0.03) * loud,
      1.3 + Math.random() * 0.9,
      { above: 700 },
    );
  }
}

/** Hooves: three beats and a breath, `strides` times; `nearing` ones grow louder. */
export function gallop(
  take: Take,
  delay: number,
  strides: number,
  {
    pace,
    loud,
    rate,
    below,
    nearing = false,
  }: { pace: number; loud: number; rate: number; below: number; nearing?: boolean },
) {
  for (let i = 0; i < strides; i++) {
    const close = nearing ? 0.35 + 0.65 * (i / Math.max(1, strides - 1)) : 1;
    for (const [beat, level, pitch] of [
      [0, 0.65, 1.05],
      [0.27, 0.65, 1.05],
      [0.5, 1, 0.92],
    ] as const) {
      take.file(
        pick<FileName>('hoof-1', 'hoof-2', 'hoof-3'),
        delay + (i + beat) * pace + jitter(0.006),
        loud * level * close,
        rate * pitch,
        { below },
      );
    }
  }
}

/** Wheels: a low rumble, louder and softer as they turn, `turns` times a second. */
export function wheels(
  take: Take,
  delay: number,
  length: number,
  { loud, turns }: { loud: number; turns: number },
) {
  const level = take.gain(0);
  const start = take.at + delay;
  level.gain.setValueAtTime(0, start);
  for (let half = 0; half / turns / 2 < length; half++) {
    const t = half / turns / 2;
    const far = Math.sin(Math.PI * Math.min(1, t / length + 0.08));
    level.gain.linearRampToValueAtTime(loud * (0.5 + 0.5 * (half % 2)) * far, start + t);
  }
  level.gain.linearRampToValueAtTime(0, start + length);
  take.noise(delay, length, take.filter('lowpass', 260, 1.2, level));
}

/** A boot on the boards, and its spur. */
export function spur(take: Take, delay: number, loud: number) {
  take.file(pick<FileName>('boot-1', 'boot-2'), delay, loud * 2, 0.9);
  take.file('coins-2', delay + 0.03, loud * 0.6, 1.9, { above: 3500 });
}

const plucked = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();

/** How long a guitar's string rings, in seconds. */
const RINGS = 1.6;

/** A guitar string's sound: a burst of hiss going round and round it, duller each time. */
function stringOf(context: BaseAudioContext, midi: number): AudioBuffer {
  const strings = plucked.get(context) ?? new Map<number, AudioBuffer>();
  plucked.set(context, strings);
  const made = strings.get(midi);
  if (made !== undefined) return made;
  const { sampleRate } = context;
  const round = Math.round(sampleRate / hzOf(midi));
  const buffer = context.createBuffer(1, Math.floor(sampleRate * RINGS), sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < round; i++) {
    last = 0.5 * last + 0.5 * jitter(1);
    data[i] = last;
  }
  for (let i = round; i < data.length; i++) {
    data[i] = 0.4975 * ((data[i - round] ?? 0) + (data[i - round - 1] ?? 0));
  }
  const peak = data.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  for (let i = 0; i < data.length; i++) {
    const ending = Math.min(1, (data.length - i) / (sampleRate * 0.2));
    data[i] = ((data[i] ?? 0) * 0.8 * ending) / peak;
  }
  strings.set(midi, buffer);
  return buffer;
}

/** A guitar string, plucked. */
export function pluck(take: Take, midi: number, delay: number, loud: number) {
  const source = take.context.createBufferSource();
  source.buffer = stringOf(take.context, midi);
  source.connect(take.filter('lowpass', 3800, 0.6, take.gain(loud)));
  source.start(take.at + delay);
}

/** Notes on something: when, which keys, and how long, in seconds. */
type Played = readonly [at: number, keys: readonly number[], length: number];

/** The piano right beside you, brighter than the one across the room. */
export function honkyTonk(take: Take, notes: readonly Played[], loud: number) {
  for (const [time, keys, length] of notes) {
    for (const midi of keys) {
      const at = time + Math.random() * 0.008;
      const hz = hzOf(midi);
      const rings = length * 2.2;
      const level = take.fading(loud, at, Math.max(0.25, rings));
      const tone = take.filter('lowpass', Math.min(7000, hz * 7), 0.7, level);
      for (const cents of [-9, 10]) {
        const string = take.tone('sawtooth', hz, at, rings + 0.25, take.gain(0.35, tone));
        string.detune.value = cents + jitter(3);
      }
    }
  }
}

/** The mail rider's horn. */
export function postHorn(take: Take, notes: readonly Played[], loud: number) {
  for (const [time, keys, length] of notes) {
    const start = take.at + time;
    for (const midi of keys) {
      const level = take.gain(0);
      level.gain.setValueAtTime(0, start);
      level.gain.linearRampToValueAtTime(loud, start + 0.03);
      level.gain.setTargetAtTime(0, start + length, 0.05);
      const bell = take.filter('lowpass', 600, 2, level);
      bell.frequency.setValueAtTime(600, start);
      bell.frequency.exponentialRampToValueAtTime(2800, start + 0.05);
      take.tone('sawtooth', hzOf(midi), time, length + 0.4, bell);
    }
  }
}
