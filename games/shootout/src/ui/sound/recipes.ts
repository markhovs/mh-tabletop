/**
 * How each sound is made: recordings, played a little differently every time,
 * and sounds made on the spot. Everything plays into one room, so it all
 * sounds like the same saloon.
 */
import { type GunKind, isGun } from '../guns';
import type { FileName } from './files';
import { notesOf, type Tune } from './music';
import type { Playing } from './pianist';
import type { Note } from './score';

/** Where sounds are made and played, and the recordings that are ready. */
export interface Mixer {
  context: BaseAudioContext;
  out: AudioNode;
  file(name: FileName): AudioBuffer | null;
}

const jitter = (amount: number) => (Math.random() * 2 - 1) * amount;
const hzOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
const rooms = new WeakMap<BaseAudioContext, ConvolverNode>();

/** How long the hiss is that sounds are cut from, in seconds. */
const HISS = 3;

function noiseOf(context: BaseAudioContext) {
  let buffer = noises.get(context);
  if (buffer === undefined) {
    buffer = context.createBuffer(1, context.sampleRate * HISS, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = jitter(1);
    noises.set(context, buffer);
  }
  return buffer;
}

/** The saloon's echo, made once for each context and shared by every sound. */
function roomOf(context: BaseAudioContext, out: AudioNode) {
  let room = rooms.get(context);
  if (room === undefined) {
    room = context.createConvolver();
    const length = Math.floor(context.sampleRate * 1.2);
    const echo = context.createBuffer(2, length, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = echo.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = jitter(1) * (1 - i / length) ** 3;
    }
    room.buffer = echo;
    room.connect(out);
    rooms.set(context, room);
  }
  return room;
}

/** One sound being made: where it goes, when it starts, and from which side. */
class Take {
  readonly context: BaseAudioContext;
  private readonly into: AudioNode;

  constructor(
    { context, out }: Mixer,
    readonly at: number,
    pan: number,
    echo: number,
  ) {
    this.context = context;
    const side = context.createStereoPanner();
    side.pan.value = pan;
    side.connect(out);
    const wet = context.createGain();
    wet.gain.value = echo;
    side.connect(wet).connect(roomOf(context, out));
    this.into = side;
  }

  /** A level that starts at `level`, for nodes to play into; the sound's own, by default. */
  gain(level: number, into: AudioNode = this.into) {
    const node = this.context.createGain();
    node.gain.value = level;
    node.connect(into);
    return node;
  }

  filter(type: BiquadFilterType, hz: number, q: number, into: AudioNode) {
    const node = this.context.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    node.connect(into);
    return node;
  }

  /** A recording, a little higher or lower and louder or softer each time. */
  file(buffer: AudioBuffer | null, delay: number, level: number, rate = 1, vary = 0.05) {
    if (buffer === null) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate * (1 + jitter(vary));
    source.connect(this.gain(level * (1 - Math.random() * 0.15)));
    source.start(this.at + delay);
  }

  /** A stretch of hiss, no longer than `HISS`. */
  noise(delay: number, length: number, into: AudioNode) {
    const source = this.context.createBufferSource();
    source.buffer = noiseOf(this.context);
    source.connect(into);
    source.start(this.at + delay, Math.random() * (HISS - length), length);
    return source;
  }

  tone(type: OscillatorType, hz: number, delay: number, length: number, into: AudioNode) {
    const source = this.context.createOscillator();
    source.type = type;
    source.frequency.value = hz;
    source.connect(into);
    source.start(this.at + delay);
    source.stop(this.at + delay + length);
    return source;
  }

  /** A level that jumps to `peak` at `delay` and dies away over `length`. */
  fading(peak: number, delay: number, length: number, into: AudioNode = this.into) {
    const node = this.gain(0, into);
    const start = this.at + delay;
    node.gain.setValueAtTime(peak, start);
    node.gain.exponentialRampToValueAtTime(0.0001, start + length);
    node.gain.setValueAtTime(0, start + length);
    return node;
  }
}

/** How much of a sound is heard by its echo: most sounds are close, these carry. */
const ECHO: Partial<Record<Note['sound'], number>> = {
  bell: 0.4,
  duel: 0.4,
  door: 0.25,
  chime: 0.3,
  law: 0.35,
  outlaws: 0.4,
  renegade: 0.9,
};

/** A bullet tears past from one side to the other. */
function whiz(take: Take, delay = 0) {
  const start = take.at + delay;
  const sweep = take.filter('bandpass', 5200, 8, take.fading(0.55, delay, 0.37));
  sweep.frequency.setValueAtTime(5200, start);
  sweep.frequency.exponentialRampToValueAtTime(1300, start + 0.32);
  take.noise(delay, 0.4, sweep);
}

/** A card cuts through the air. */
function whoosh(take: Take) {
  const level = take.gain(0);
  level.gain.setValueAtTime(0.0001, take.at);
  level.gain.exponentialRampToValueAtTime(0.35, take.at + 0.2);
  level.gain.exponentialRampToValueAtTime(0.0001, take.at + 0.45);
  const air = take.filter('bandpass', 400, 1.2, level);
  air.frequency.setValueAtTime(400, take.at);
  air.frequency.exponentialRampToValueAtTime(2400, take.at + 0.22);
  air.frequency.exponentialRampToValueAtTime(700, take.at + 0.45);
  take.noise(0, 0.45, air);
}

/** A glass set down on the bar. */
function clink(take: Take) {
  for (const [hz, length] of [
    [2950, 0.9],
    [4410, 0.6],
    [6230, 0.35],
  ] as const) {
    take.tone('sine', hz * (1 + jitter(0.01)), 0, length, take.fading(0.12, 0, length));
  }
}

/** Someone takes a hit: a dull blow. */
function thud(take: Take) {
  const body = take.tone('sine', 95, 0, 0.3, take.fading(0.7, 0, 0.28));
  body.frequency.setValueAtTime(95 + jitter(8), take.at);
  body.frequency.exponentialRampToValueAtTime(42, take.at + 0.25);
  take.noise(0, 0.08, take.filter('lowpass', 500, 0.7, take.fading(0.5, 0, 0.08)));
}

/** A shot from a recording: how loud, and how much higher or lower than it was. */
const fire =
  (name: FileName, level = 0.85, rate = 1) =>
  (take: Take, file: Mixer['file']) =>
    take.file(file(name), 0, level, rate);

/** Several shots from one, `gap` seconds apart; the first is the loudest. */
const volley =
  (shots: number, gap: number, rate: number) => (take: Take, file: Mixer['file']) => {
    for (let i = 0; i < shots; i++)
      take.file(file('colt'), i * gap, i === 0 ? 0.8 : 0.6, rate);
  };

/** A fist lands: a slap over a dull blow, and no powder. */
function punch(take: Take) {
  const body = take.tone('sine', 150, 0, 0.18, take.fading(0.6, 0, 0.17));
  body.frequency.exponentialRampToValueAtTime(55, take.at + 0.14);
  take.noise(0, 0.06, take.filter('bandpass', 1400, 0.8, take.fading(0.7, 0, 0.06)));
}

/** A blade cuts the air, and sticks with a ring. */
function blade(take: Take) {
  const air = take.filter('bandpass', 2200, 3, take.fading(0.7, 0, 0.2));
  air.frequency.setValueAtTime(2200, take.at);
  air.frequency.exponentialRampToValueAtTime(7000, take.at + 0.16);
  take.noise(0, 0.2, air);
  take.noise(0.17, 0.04, take.filter('lowpass', 900, 0.7, take.fading(0.6, 0.17, 0.04)));
  for (const hz of [3150, 4870]) {
    take.tone('triangle', hz, 0.17, 0.4, take.fading(0.07, 0.17, 0.4));
  }
}

/** A cannon: low, slow, and rolling away. */
function cannon(take: Take, file: Mixer['file']) {
  take.file(file('shotgun'), 0, 0.5, 0.6, 0);
  const roll = take.filter('lowpass', 500, 0.7, take.fading(0.35, 0, 1.6));
  roll.frequency.setValueAtTime(500, take.at);
  roll.frequency.exponentialRampToValueAtTime(60, take.at + 1.5);
  take.noise(0, 1.6, roll);
  const body = take.tone('sine', 80, 0, 0.7, take.fading(0.4, 0, 0.7));
  body.frequency.exponentialRampToValueAtTime(30, take.at + 0.6);
}

/** How each card with a shot of its own sounds. */
const GUNS: Record<GunKind, (take: Take, file: Mixer['file']) => void> = {
  repeater: volley(3, 0.075, 1.08),
  range2: fire('revolver'),
  range3: fire('shotgun'),
  range4: fire('carbine'),
  range5: fire('rifle'),
  'long-shot': fire('rifle', 0.8, 1.12),
  'buffalo-rifle': fire('rifle', 0.9, 0.8),
  pepperbox: volley(4, 0.06, 1.22),
  derringer: fire('colt', 0.6, 1.4),
  knife: blade,
  punch,
  howitzer: cannon,
};
/** The one everyone starts with. */
const colt = fire('colt');

/** A spent bullet drops on the floorboards, and bounces once. */
function tink(take: Take) {
  for (const [delay, level] of [
    [0, 0.12],
    [0.16, 0.05],
  ] as const) {
    for (const hz of [3720, 5930]) {
      take.tone('sine', hz, delay, 0.3, take.fading(level, delay, 0.3));
    }
  }
}

/** The jail door: struck iron that rings on. */
function clang(take: Take) {
  take.noise(0, 0.08, take.fading(0.45, 0, 0.08));
  for (const [hz, length] of [
    [180, 1.4],
    [431, 1.1],
    [697, 0.8],
    [1183, 0.5],
  ] as const) {
    take.tone('triangle', hz, 0, length, take.fading(0.16, 0, length));
  }
}

/** The fuse burns and spits. */
function fuse(take: Take) {
  const level = take.gain(0);
  for (let t = 0; t < 1.3; t += 0.03) {
    const spit = Math.random() < 0.12 ? 0.5 : 0.1;
    level.gain.setValueAtTime(0.06 + Math.random() * spit, take.at + t);
  }
  level.gain.linearRampToValueAtTime(0, take.at + 1.4);
  take.noise(0, 1.4, take.filter('highpass', 3000, 0.7, level));
}

/** The dynamite goes off: a crack, a deep thump and a long rumble. */
function blast(take: Take, file: Mixer['file']) {
  take.file(file('shotgun'), 0, 0.6, 0.8, 0);
  const rumble = take.filter('lowpass', 900, 0.7, take.fading(0.5, 0, 2.2));
  rumble.frequency.setValueAtTime(900, take.at);
  rumble.frequency.exponentialRampToValueAtTime(70, take.at + 2);
  take.noise(0, 2.2, rumble);
  const body = take.tone('sine', 110, 0, 0.8, take.fading(0.45, 0, 0.8));
  body.frequency.exponentialRampToValueAtTime(32, take.at + 0.7);
}

/** Someone is out: one low toll of a bell. */
function bell(take: Take) {
  const hz = 196;
  for (const [ratio, level, length] of [
    [0.5, 0.1, 3.6],
    [1, 0.14, 3],
    [1.19, 0.07, 2.2],
    [1.56, 0.06, 1.8],
    [2, 0.05, 1.5],
    [2.66, 0.03, 1],
  ] as const) {
    take.tone('sine', hz * ratio, 0, length, take.fading(level, 0, length));
  }
}

/** A duel: a whistle holds a note, and bends down from it. */
function duel(take: Take) {
  const level = take.gain(0);
  level.gain.setValueAtTime(0, take.at);
  level.gain.linearRampToValueAtTime(0.14, take.at + 0.08);
  level.gain.setValueAtTime(0.14, take.at + 1.2);
  level.gain.exponentialRampToValueAtTime(0.0001, take.at + 2);
  const voice = take.tone('sine', 659, 0, 2.1, level);
  voice.frequency.setValueAtTime(659, take.at);
  voice.frequency.setValueAtTime(659, take.at + 0.7);
  voice.frequency.exponentialRampToValueAtTime(622, take.at + 1.1);
  // A whistler's vibrato, growing as the note is held.
  const depth = take.context.createGain();
  depth.gain.setValueAtTime(0, take.at);
  depth.gain.linearRampToValueAtTime(8, take.at + 0.6);
  depth.connect(voice.frequency);
  take.tone('sine', 5.6, 0, 2.1, depth);
}

/** An old upright's string: its overtones, softer the higher they are. */
const STRING = [0, 1, 0.55, 0.32, 0.22, 0.14, 0.1, 0.06, 0.04, 0.02];
const strings = new WeakMap<BaseAudioContext, PeriodicWave>();

function stringOf(context: BaseAudioContext) {
  let wave = strings.get(context);
  if (wave === undefined) {
    wave = context.createPeriodicWave(
      new Float32Array(STRING.length),
      Float32Array.from(STRING),
    );
    strings.set(context, wave);
  }
  return wave;
}

/**
 * One key of a saloon upright: two strings a little out of tune with each
 * other, and the felt of the hammer. Low notes ring longer than high ones.
 */
function key(
  take: Take,
  midi: number,
  delay: number,
  length: number,
  loud: number,
  into: AudioNode,
): AudioScheduledSourceNode[] {
  const start = take.at + delay;
  const hz = hzOf(midi);
  const ring = Math.max(0.25, 1.6 - (midi - 36) * 0.025);
  const level = take.gain(0, into);
  level.gain.setValueAtTime(0, start);
  // Two strings: each half as loud.
  level.gain.linearRampToValueAtTime(loud / 2, start + 0.005);
  level.gain.setTargetAtTime(0, start + 0.005, ring / 3);
  level.gain.setTargetAtTime(0, start + length, 0.07);
  const tone = take.filter('lowpass', Math.min(hz * 7, 7000), 0.7, level);
  const sounding = [-7, 8].map((cents) => {
    const string = take.context.createOscillator();
    string.setPeriodicWave(stringOf(take.context));
    string.frequency.value = hz;
    string.detune.value = cents + jitter(4);
    string.connect(tone);
    string.start(start);
    string.stop(start + length + 0.6);
    return string;
  });
  const felt = take.filter(
    'lowpass',
    2500,
    0.7,
    take.fading(loud * 0.12, delay, 0.02, into),
  );
  return [...sounding, take.noise(delay, 0.02, felt)];
}

/** A whistler: a near-pure note that glides between notes, with breath, and vibrato on long ones. */
function whistle(
  take: Take,
  notes: readonly (readonly [at: number, midi: number, length: number])[],
  loud: number,
) {
  const [first, last] = [notes[0], notes.at(-1)];
  if (first === undefined || last === undefined) return;
  const end = take.at + last[0] + last[2];
  const level = take.gain(0);
  level.gain.setValueAtTime(0, take.at);
  const voice = take.tone('sine', hzOf(first[1]), 0, last[0] + last[2] + 1, level);
  const depth = take.context.createGain();
  depth.gain.value = 0;
  depth.connect(voice.frequency);
  take.tone('sine', 5.6, 0, last[0] + last[2] + 1, depth);
  for (const [time, midi, length] of notes) {
    const start = take.at + time;
    const hz = hzOf(midi);
    voice.frequency.setTargetAtTime(hz, start, 0.025);
    level.gain.setTargetAtTime(loud, start, 0.02);
    level.gain.setTargetAtTime(loud * 0.6, start + length * 0.7, 0.1);
    depth.gain.setTargetAtTime(0, start, 0.01);
    if (length > 0.5) depth.gain.setTargetAtTime(hz * 0.012, start + 0.25, 0.2);
    const air = take.filter('bandpass', hz, 12, take.gain(0.08, level));
    take.noise(time, length + 0.1, air);
  }
  level.gain.setTargetAtTime(0, end, 0.12);
}

/** A bugle: a bright, brassy note whose bell opens as it is blown. */
function bugle(
  take: Take,
  notes: readonly (readonly [at: number, midi: number, length: number])[],
) {
  for (const [time, midi, length] of notes) {
    const start = take.at + time;
    const level = take.gain(0);
    level.gain.setValueAtTime(0, start);
    level.gain.linearRampToValueAtTime(0.16, start + 0.03);
    level.gain.setTargetAtTime(0.12, start + 0.05, 0.1);
    level.gain.setTargetAtTime(0, start + length, 0.06);
    const bell = take.filter('lowpass', 500, 2, level);
    bell.frequency.setValueAtTime(500, start);
    bell.frequency.exponentialRampToValueAtTime(3200, start + 0.05);
    bell.frequency.exponentialRampToValueAtTime(1600, start + Math.min(length, 0.4));
    take.tone('sawtooth', hzOf(midi), time, length + 0.5, bell);
  }
}

/** Chords struck together on the piano, under an ending. */
const struck = (
  take: Take,
  keys: readonly number[],
  delay: number,
  length: number,
  loud: number,
) => {
  for (const midi of keys) key(take, midi, delay, length, loud, take.gain(1));
};

/** The law wins: a bugle call, and the whole piano under its last note. */
function law(take: Take) {
  bugle(take, [
    [0, 67, 0.16],
    [0.2, 72, 0.16],
    [0.4, 76, 0.16],
    [0.6, 79, 0.45],
    [1.15, 76, 0.16],
    [1.35, 79, 0.16],
    [1.55, 84, 1.3],
  ]);
  struck(take, [36, 48, 55, 60, 64, 67, 72], 1.55, 2, 0.13);
}

/** The outlaws win: a whistled tune that falls, and a minor chord under it. */
function outlaws(take: Take) {
  struck(take, [38], 0, 1.6, 0.35);
  struck(take, [45], 0, 1.6, 0.25);
  whistle(
    take,
    [
      [0, 69, 0.35],
      [0.4, 74, 0.6],
      [1.05, 77, 0.3],
      [1.4, 76, 0.3],
      [1.75, 74, 1.4],
    ],
    0.22,
  );
  struck(take, [38, 50, 53, 57, 62], 1.75, 2, 0.2);
}

/** The renegade wins, alone: one slow whistle, far off, over a low note. */
function renegade(take: Take) {
  struck(take, [40], 0, 3, 0.3);
  whistle(
    take,
    [
      [0, 76, 0.9],
      [1, 71, 0.5],
      [1.6, 72, 0.5],
      [2.2, 71, 1.8],
    ],
    0.18,
  );
  struck(take, [40], 2.2, 3, 0.3);
  struck(take, [41], 2.2, 3, 0.12);
}

/** When each flap of the doors knocks, and how hard, as they swing to a stop. */
const SWINGS = [
  [0.62, 0.55],
  [0.98, 0.38],
  [1.26, 0.25],
  [1.46, 0.15],
  [1.6, 0.08],
] as const;

/** Someone pushes through the swinging doors: the hinges creak, and the doors flap until they settle. */
function door(take: Take, file: Mixer['file']) {
  take.file(file('door-creak'), 0, 0.9);
  take.file(file('door-knock-1'), 0.05, 0.35, 1.25);
  SWINGS.forEach(([time, loud], i) => {
    const knock = file(i % 2 === 0 ? 'door-knock-1' : 'door-knock-2');
    take.file(knock, time, loud * 0.9, 1.3 + i * 0.05);
    if (i < 2) take.file(file('creak-short'), time - 0.18, loud, 1.1);
  });
}

/** Your turn: the little bell on the bar, struck once. */
function chime(take: Take) {
  for (const [hz, level, length] of [
    [1568, 0.1, 1.4],
    [3920, 0.04, 0.8],
    [6050, 0.02, 0.4],
  ] as const) {
    take.tone('sine', hz, 0, length, take.fading(level, 0, length));
  }
}

/** How far off the piano is: muffled, quiet, and mostly heard by its echo. */
const PIANO = { level: 0.6, muffle: 1800, echo: 0.7 };

/**
 * Plays `tune` on the piano from `at` seconds on the context's clock, into
 * the mixer's music. A tune can be stopped: it fades out at once.
 */
export function playTune(tune: Tune, mixer: Mixer, at: number): Playing {
  const take = new Take(mixer, at, 0, PIANO.echo);
  const level = take.gain(PIANO.level);
  const muffle = take.filter('lowpass', PIANO.muffle, 0.7, level);
  const notes = notesOf(tune);
  const sounding = notes.flatMap(({ at: delay, midi, length, loud }) =>
    // A player is never quite on the beat, and never early.
    key(take, midi, delay + Math.random() * 0.012, length, loud, muffle),
  );
  return {
    length: Math.max(...notes.map(({ at: start, length }) => start + length)),
    stop() {
      const now = mixer.context.currentTime;
      level.gain.cancelScheduledValues(now);
      level.gain.setTargetAtTime(0, now, 0.2);
      for (const source of sounding) source.stop(now + 1.5);
    },
  };
}

/** Plays `note` at `at` seconds on the context's clock, from `pan` (-1 left, 1 right). */
export function perform(note: Note, mixer: Mixer, at: number, pan: number) {
  const { file } = mixer;
  const take = new Take(mixer, at, pan, ECHO[note.sound] ?? 0.15);
  switch (note.sound) {
    case 'dealt':
      return take.file(file('card-dealt'), 0, 0.7);
    case 'whoosh':
      return whoosh(take);
    case 'down':
      return take.file(
        file(Math.random() < 0.5 ? 'card-down-1' : 'card-down-2'),
        0,
        0.75,
      );
    case 'shot':
      return (note.gun !== null && isGun(note.gun) ? GUNS[note.gun] : colt)(take, file);
    case 'whiz':
      return whiz(take);
    case 'thud':
      return thud(take);
    case 'clink':
      return clink(take);
    case 'tink':
      return tink(take);
    case 'fuse':
      return fuse(take);
    case 'blast':
      return blast(take, file);
    case 'bell':
      return bell(take);
    case 'duel':
      return duel(take);
    case 'shut':
      clang(take);
      return take.file(file('latch'), 0.45, 0.6);
    case 'held':
      return take.file(file('rattle'), 0, 0.7);
    case 'open':
      take.file(file('latch'), 0, 0.6);
      return take.file(file('hinge'), 0.25, 0.7);
    case 'nail':
      return take.file(file('door-knock-1'), 0, 0.3, 1.7);
    case 'star':
      return take.file(file('door-knock-2'), 0, 0.5, 0.8);
    case 'door':
      return door(take, file);
    case 'chime':
      return chime(take);
    case 'law':
      return law(take);
    case 'outlaws':
      return outlaws(take);
    case 'renegade':
      return renegade(take);
  }
}
