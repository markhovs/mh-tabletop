import { describe, expect, it } from 'vitest';

import { type Echo, Take } from './take';

/** Web Audio is missing from some test browsers (WebKit on Windows); real ones have it. */
const audible = typeof OfflineAudioContext !== 'undefined';
const RATE = 22_050;

const CAVE: Echo = { length: 2, level: 0.4, bright: 0.4, fall: 2 };
const CUPBOARD: Echo = { length: 0.1, level: 0.4, bright: 0.4, fall: 2 };

describe.runIf(audible)('a sound', () => {
  /** How loud it still is a second after a short tone, in the last of these places. */
  async function tailIn(...places: Echo[]) {
    const context = new OfflineAudioContext(1, RATE * 2, RATE);
    const mixer = { context, out: context.destination, file: () => null };
    for (const [i, place] of places.entries()) {
      const take = new Take(mixer, 0, place);
      if (i === places.length - 1) take.tone(440, 0, { down: 0.1, level: 0.5 });
    }
    const samples = (await context.startRendering()).getChannelData(0).slice(RATE);
    return samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  }

  it('echoes as its own game does, also after another game was played', async () => {
    const cave = await tailIn(CUPBOARD, CAVE);
    const cupboard = await tailIn(CAVE, CUPBOARD);
    expect(cave).toBeGreaterThan(0.001);
    expect(cupboard).toBeLessThan(cave / 20);
  });

  it('is nothing while its recording is on its way', () => {
    const context = new OfflineAudioContext(1, RATE, RATE);
    const take = new Take(
      { context, out: context.destination, file: () => null },
      0,
      CAVE,
    );
    expect(() => take.file('door', 0, { level: 1 })).not.toThrow();
  });
});
