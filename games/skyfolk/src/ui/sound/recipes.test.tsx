import { beforeAll, describe, expect, it } from 'vitest';

import { FILES, type FileName, soundFiles } from './files';
import {
  perform,
  performFlare,
  performPoint,
  SOUNDS,
  type SoundMixer,
  type SoundName,
} from './recipes';

/** Web Audio is missing from some test browsers (WebKit on Windows); real ones have it. */
const audible = typeof OfflineAudioContext !== 'undefined';
const RATE = 22050;

/** How long each sound may last, in seconds, with its echo. */
const LASTS: Record<SoundName, number> = {
  garden0: 5,
  garden1: 5,
  garden2: 5,
  garden3: 5,
  garden4: 5,
  golden: 5,
  dice: 2.5,
  bridge: 3,
  airship: 3.5,
  sail: 4,
  clouds: 4.5,
  raider: 5,
  clash: 4,
  armed: 4,
  raised: 5,
  cottage: 3,
  windmill: 4,
  card: 2.5,
  flip: 3.5,
  gain: 2.5,
  offer: 3,
  trade: 3,
  no: 2.5,
  turn: 3.5,
  tap: 2,
  seven: 5,
  storm: 5,
  steal: 3,
  gust: 3.5,
  lantern: 4.5,
  kite: 3.5,
  prize: 4.5,
  win: 7,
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

  async function listen(lasts: number, play: (mixer: SoundMixer) => void) {
    const context = new OfflineAudioContext(2, Math.ceil(RATE * (lasts + 0.5)), RATE);
    play({
      context,
      out: context.destination,
      file: (file: FileName) => decoded.get(file) ?? null,
    });
    const heard = (await context.startRendering()).getChannelData(0);
    const end = Math.floor(RATE * lasts);
    const loudest = (from: number, to?: number) =>
      heard.slice(from, to).reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
    expect(loudest(0, end)).toBeGreaterThan(0.005);
    expect(loudest(0)).toBeLessThanOrEqual(1);
    expect(loudest(end)).toBeLessThan(0.01);
  }

  it.each(SOUNDS)('%s is heard, never clips, and is over in time', (name) =>
    listen(LASTS[name], (mixer) => perform(name, mixer, 0.02)),
  );

  it.each([1, 10, 12])('so are the bells for %s points', (points) =>
    listen(4.5, (mixer) => performPoint(points, mixer, 0.02)),
  );

  it.each([0, 1, 2, 3] as const)('so is the flare of side %s', (side) =>
    listen(4.5, (mixer) => performFlare(side, mixer, 0.02)),
  );
});
