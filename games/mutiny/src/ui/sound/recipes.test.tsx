import { beforeAll, describe, expect, it } from 'vitest';

import { FILES, type FileName, soundFiles } from './files';
import { perform, SOUNDS, type SoundName } from './recipes';

/** Web Audio is missing from some test browsers (WebKit on Windows); real ones have it. */
const audible = typeof OfflineAudioContext !== 'undefined';
const RATE = 22050;

/** How long each sound may last, in seconds, with its echo. */
const LASTS: Record<SoundName, number> = {
  card: 2.5,
  press: 2.5,
  turn: 3.5,
  asked: 3,
  quartermaster: 3.5,
  saboteur: 3.5,
  smuggler: 3.5,
  envoy: 3.5,
  engineer: 3.5,
  challenge: 3,
  scan: 3.5,
  solid: 4,
  static: 3.5,
  block: 3.5,
  cell: 2.5,
  pay: 2.5,
  supply: 3.5,
  steal: 3,
  fuse: 3.5,
  blast: 4,
  repair: 4,
  exchange: 3,
  lost: 3.5,
  alarm: 4,
  hatch: 3,
  vacuum: 3.5,
  shut: 3,
  pod: 4.5,
  win: 6.5,
  clock: 2.5,
};

describe.runIf(audible)('every sound', () => {
  const decoded = new Map<FileName, AudioBuffer>();
  beforeAll(async () => {
    const context = new OfflineAudioContext(2, RATE, RATE);
    for (const name of FILES) {
      const data = await (await fetch(soundFiles[name])).arrayBuffer();
      decoded.set(name, await context.decodeAudioData(data));
    }
  });

  it.each(SOUNDS)('%s is heard, never clips, and is over in time', async (name) => {
    const lasts = LASTS[name];
    const context = new OfflineAudioContext(2, Math.ceil(RATE * (lasts + 0.5)), RATE);
    const mixer = {
      context,
      out: context.destination,
      file: (file: FileName) => decoded.get(file) ?? null,
    };
    perform(name, mixer, 0.02);
    const heard = (await context.startRendering()).getChannelData(0);
    const end = Math.floor(RATE * lasts);
    const loudest = (from: number, to?: number) =>
      heard.slice(from, to).reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
    expect(loudest(0, end)).toBeGreaterThan(0.005);
    expect(loudest(0)).toBeLessThanOrEqual(1);
    expect(loudest(end)).toBeLessThan(0.01);
  });
});
