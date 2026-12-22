import { beforeAll, describe, expect, it } from 'vitest';

import { FILES, type FileName, soundFiles } from './files';
import { perform, SOUNDS, type SoundName } from './recipes';

/** Web Audio is missing from some test browsers (WebKit on Windows); real ones have it. */
const audible = typeof OfflineAudioContext !== 'undefined';
const RATE = 22050;

/** How long each sound may last, in seconds, with its echo. */
const LASTS: Record<SoundName, number> = {
  deal: 3,
  ready: 3.5,
  turn: 3.5,
  key: 3,
  lock: 3.5,
  wait: 3.8,
  slab: 4.5,
  gold: 4.5,
  fire: 5,
  empty: 4.5,
  torch: 4.5,
  role: 4,
  adventurers: 6.5,
  guardians: 6.5,
  owls: 3.5,
  deep: 7.5,
  crackle: 2.5,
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
    expect(loudest(0, end)).toBeGreaterThan(name === 'crackle' ? 0.001 : 0.005);
    expect(loudest(0)).toBeLessThanOrEqual(1);
    expect(loudest(end)).toBeLessThan(0.01);
  });
});
