/**
 * How each sound is made: recordings, played a little differently every time,
 * and sounds made on the spot. Everything plays into one room, so it all
 * sounds like the same saloon.
 */
import type { CardKind } from '../../types';
import type { FileName } from './files';
import type { Note } from './score';

/** Where sounds are made and played, and the recordings that are ready. */
export interface Mixer {
  context: BaseAudioContext;
  out: AudioNode;
  file(name: FileName): AudioBuffer | null;
}

const jitter = (amount: number) => (Math.random() * 2 - 1) * amount;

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

  /** A level that starts at `level`, for nodes to play into. */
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

  noise(delay: number, length: number, into: AudioNode) {
    const source = this.context.createBufferSource();
    source.buffer = noiseOf(this.context);
    source.connect(into);
    source.start(this.at + delay, Math.random() * (HISS - length), length);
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

/** The recording for each weapon; the first one for anything else. */
const GUNS: Partial<Record<CardKind, FileName>> = {
  range2: 'revolver',
  range3: 'shotgun',
  range4: 'carbine',
  range5: 'rifle',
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

/** Plays `note` at `at` seconds on the context's clock, from `pan` (-1 left, 1 right). */
export function perform(note: Note, mixer: Mixer, at: number, pan: number) {
  const { file } = mixer;
  const take = new Take(
    mixer,
    at,
    pan,
    note.sound === 'bell' || note.sound === 'duel' ? 0.4 : 0.15,
  );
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
    case 'shot': {
      if (note.gun === 'repeater') {
        for (let i = 0; i < 3; i++)
          take.file(file('colt'), i * 0.075, i === 0 ? 0.8 : 0.6, 1.08);
        return;
      }
      const gun = (note.gun === null ? undefined : GUNS[note.gun]) ?? 'colt';
      return take.file(file(gun), 0, 0.85);
    }
    case 'whiz':
      return whiz(take);
    case 'thud':
      return thud(take);
    case 'clink':
      return clink(take);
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
  }
}
