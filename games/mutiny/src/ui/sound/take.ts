/** What every sound is made with: recordings, hiss and tones, in the rooms of one station. */
import type { FileName } from './files';

/** Where sounds are made and played, and the recordings that are ready. */
export interface Mixer {
  context: BaseAudioContext;
  out: AudioNode;
  file(name: FileName): AudioBuffer | null;
}

/** Where sounds go: straight out, and into the station's echo. */
interface Room {
  dry: AudioNode;
  echo: AudioNode;
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
/** One room for the effects and one for the hum: each is switched off with its own. */
const rooms = new WeakMap<AudioNode, Room>();

/** How long the hiss is that sounds are cut from, in seconds. */
const HISS = 3;
/** How long the station echoes, in seconds. */
const ECHO = 1.9;
const LOUDNESS = 0.8;
const WET = 0.3;

const chance = (least: number, most: number) => least + Math.random() * (most - least);

/** Hiss, made once for each context. */
export function noiseOf(context: BaseAudioContext) {
  let buffer = noises.get(context);
  if (buffer === undefined) {
    buffer = context.createBuffer(1, context.sampleRate * HISS, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = chance(-1, 1);
    noises.set(context, buffer);
  }
  return buffer;
}

/** Built once for wherever sounds are played into. */
function roomOf(context: BaseAudioContext, out: AudioNode): Room {
  const known = rooms.get(out);
  if (known !== undefined) return known;
  const limit = context.createDynamicsCompressor();
  limit.threshold.value = -9;
  limit.ratio.value = 14;
  limit.attack.value = 0.003;
  limit.connect(out);
  const dry = context.createGain();
  dry.gain.value = LOUDNESS;
  dry.connect(limit);
  const echoes = context.createConvolver();
  const length = Math.floor(context.sampleRate * ECHO);
  const ring = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = ring.getChannelData(channel);
    // Metal rings brighter than stone.
    let low = 0;
    for (let i = 0; i < length; i++) {
      low += (chance(-1, 1) - low) * 0.5;
      data[i] = low * (1 - i / length) ** 3;
    }
  }
  echoes.buffer = ring;
  const echo = context.createGain();
  echo.gain.value = WET;
  echo.connect(echoes).connect(dry);
  const built = { dry, echo };
  rooms.set(out, built);
  return built;
}

interface Swell {
  /** How long it grows, and then dies away, in seconds. */
  up?: number;
  down: number;
  level: number;
  /** How much of it echoes. */
  wet?: number;
}

/** One sound being made, `at` a time on the context's clock. */
export class Take {
  private readonly context: BaseAudioContext;
  private readonly room: Room;
  private readonly recorded: Mixer['file'];

  constructor(
    { context, out, file }: Mixer,
    private readonly at: number,
  ) {
    this.context = context;
    this.recorded = file;
    this.room = roomOf(context, out);
  }

  /** A level that plays into the station. */
  private into(wet: number) {
    const node = this.context.createGain();
    node.connect(this.room.dry);
    if (wet > 0) {
      const echo = this.context.createGain();
      echo.gain.value = wet;
      node.connect(echo).connect(this.room.echo);
    }
    return node;
  }

  private swell(start: number, { up = 0.004, down, level, wet = 1 }: Swell) {
    const node = this.into(wet);
    node.gain.setValueAtTime(0.0001, start);
    node.gain.exponentialRampToValueAtTime(level, start + up);
    node.gain.exponentialRampToValueAtTime(0.0001, start + up + down);
    return { node, end: start + up + down };
  }

  /** A tone that may slide `to` another, and waver so many times a second. */
  tone(
    hz: number,
    delay: number,
    {
      type = 'sine',
      to,
      waver,
      ...swell
    }: Swell & { type?: OscillatorType; to?: number; waver?: number },
  ) {
    const start = this.at + delay;
    const { node, end } = this.swell(start, swell);
    const source = this.context.createOscillator();
    source.type = type;
    source.frequency.setValueAtTime(hz, start);
    if (to !== undefined) source.frequency.exponentialRampToValueAtTime(to, end);
    if (waver !== undefined) {
      const slow = this.context.createOscillator();
      const depth = this.context.createGain();
      slow.frequency.value = waver;
      depth.gain.value = hz * 0.03;
      slow.connect(depth).connect(source.frequency);
      slow.start(start);
      slow.stop(end + 0.05);
    }
    source.connect(node);
    source.start(start);
    source.stop(end + 0.05);
  }

  /** Hiss through a filter that slides from one pitch to another. */
  hiss(
    delay: number,
    {
      from,
      to,
      q = 0.8,
      type = 'bandpass',
      ...swell
    }: Swell & { from: number; to: number; q?: number; type?: BiquadFilterType },
  ) {
    const start = this.at + delay;
    const { node, end } = this.swell(start, swell);
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, end);
    const source = this.context.createBufferSource();
    source.buffer = noiseOf(this.context);
    source.loop = true;
    source.connect(filter).connect(node);
    source.start(start, chance(0, HISS - 1));
    source.stop(end + 0.05);
  }

  /** A recording, a little higher or lower each time; nothing while it is still on its way. */
  file(
    name: FileName,
    delay: number,
    { level, rate = 1, wet = 0.8 }: { level: number; rate?: number; wet?: number },
  ) {
    const buffer = this.recorded(name);
    if (buffer === null) return;
    const node = this.into(wet);
    node.gain.value = level;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate * chance(0.97, 1.03);
    source.connect(node);
    source.start(this.at + delay);
  }
}
