/** What every sound is made with: recordings, hiss and tones, in one room. */
import type { FileName } from './files';

/** Where sounds are made and played, and the recordings that are ready. */
export interface Mixer {
  context: BaseAudioContext;
  out: AudioNode;
  file(name: FileName): AudioBuffer | null;
}

export const jitter = (amount: number) => (Math.random() * 2 - 1) * amount;
/** One of these, by chance. */
export const pick = <T>(first: T, ...others: readonly T[]): T =>
  [first, ...others][Math.floor(Math.random() * (others.length + 1))] ?? first;
export const hzOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
/** The echo of the effects, and that of the music: each is switched off with its own. */
const rooms = new WeakMap<AudioNode, ConvolverNode>();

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

/** The saloon's echo, made once for wherever sounds are played into. */
function roomOf(context: BaseAudioContext, out: AudioNode) {
  let room = rooms.get(out);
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
    rooms.set(out, room);
  }
  return room;
}

/** One sound being made: where it goes, when it starts, and from which side. */
export class Take {
  readonly context: BaseAudioContext;
  private readonly into: AudioNode;
  private readonly recorded: Mixer['file'];

  constructor(
    { context, out, file }: Mixer,
    readonly at: number,
    pan: number,
    echo: number,
    loud = 1,
  ) {
    this.context = context;
    this.recorded = file;
    const side = context.createStereoPanner();
    side.pan.value = pan;
    side.connect(out);
    const wet = context.createGain();
    wet.gain.value = echo;
    side.connect(wet).connect(roomOf(context, out));
    this.into = this.gain(loud, side);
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

  /**
   * A recording, a little higher or lower and louder or softer each time;
   * nothing while it is still on its way. `below` and `above` keep only what
   * is under or over that many Hz.
   */
  file(
    name: FileName,
    delay: number,
    level: number,
    rate = 1,
    { vary = 0.05, below, above }: { vary?: number; below?: number; above?: number } = {},
  ) {
    const buffer = this.recorded(name);
    if (buffer === null) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate * (1 + jitter(vary));
    let into: AudioNode = this.gain(level * (1 - Math.random() * 0.15));
    if (below !== undefined) into = this.filter('lowpass', below, 0.7, into);
    if (above !== undefined) into = this.filter('highpass', above, 0.7, into);
    source.connect(into);
    source.start(Math.max(0, this.at + delay));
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

  /** Makes `what` tremble by `depth`, `hz` times a second. */
  shake(what: AudioParam, hz: number, depth: number, delay: number, length: number) {
    const by = this.context.createGain();
    by.gain.value = depth;
    by.connect(what);
    this.tone('sine', hz, delay, length, by);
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

  /** A level that grows to `peak` over `up`, and is gone after `length`. */
  swelling(peak: number, delay: number, up: number, length: number) {
    const node = this.gain(0);
    const start = this.at + delay;
    node.gain.setValueAtTime(0.0001, start);
    node.gain.exponentialRampToValueAtTime(peak, start + up);
    node.gain.exponentialRampToValueAtTime(0.0001, start + length);
    return node;
  }

  /** Something struck that rings: each of its notes in Hz, how loud, and for how long. */
  ring(
    notes: readonly (readonly [hz: number, level: number, length: number])[],
    delay: number,
    level: number,
    stretch = 1,
  ) {
    for (const [hz, part, length] of notes) {
      const pitch = hz * stretch * (1 + jitter(0.006));
      this.tone('sine', pitch, delay, length, this.fading(level * part, delay, length));
    }
  }
}
