import { beforeAll, describe, expect, it } from 'vitest';

import { FILES, type FileName, soundFiles } from './files';
import { perform } from './recipes';
import type { Note } from './score';

/** Web Audio is missing from some test browsers (WebKit on Windows); real ones have it. */
const audible = typeof OfflineAudioContext !== 'undefined';
const RATE = 22050;

/** How long each sound may last, in seconds, with its echo. */
const LASTS: Record<Note['sound'], number> = {
  dealt: 1,
  whoosh: 1,
  down: 1.2,
  whiz: 1,
  thud: 1,
  clink: 1.6,
  fuse: 2,
  blast: 3,
  bell: 4.5,
  duel: 2.6,
  shut: 2.2,
  held: 1.2,
  open: 1.6,
  nail: 1,
  star: 1.2,
  shot: 3,
};

const notes: Note[] = [
  { at: 0, sound: 'shot', who: 'p1', gun: null },
  { at: 0, sound: 'shot', who: 'p1', gun: 'repeater' },
  { at: 0, sound: 'shot', who: 'p1', gun: 'range2' },
  { at: 0, sound: 'shot', who: 'p1', gun: 'range3' },
  { at: 0, sound: 'shot', who: 'p1', gun: 'range4' },
  { at: 0, sound: 'shot', who: 'p1', gun: 'range5' },
  ...(
    [
      'dealt',
      'whoosh',
      'down',
      'whiz',
      'thud',
      'clink',
      'fuse',
      'blast',
      'bell',
      'duel',
      'shut',
      'held',
      'open',
      'nail',
      'star',
    ] as const
  ).map((sound): Note => ({ at: 0, sound, who: 'p1' })),
];

describe.runIf(audible)('every sound', () => {
  const decoded = new Map<FileName, AudioBuffer>();
  beforeAll(async () => {
    const context = new OfflineAudioContext(2, RATE, RATE);
    for (const name of FILES) {
      const data = await (await fetch(soundFiles[name])).arrayBuffer();
      decoded.set(name, await context.decodeAudioData(data));
    }
  });

  it.each(
    notes.map(
      (note) => [note.sound === 'shot' ? `shot ${note.gun}` : note.sound, note] as const,
    ),
  )('%s is heard, never clips, and is over in time', async (_name, note) => {
    const lasts = LASTS[note.sound];
    const context = new OfflineAudioContext(2, Math.ceil(RATE * (lasts + 0.5)), RATE);
    perform(
      note,
      { context, out: context.destination, file: (name) => decoded.get(name) ?? null },
      0,
      0.3,
    );
    const rendered = await context.startRendering();
    const [left = new Float32Array(), right = new Float32Array()] = [0, 1].map(
      (channel) => rendered.getChannelData(channel),
    );
    const end = Math.floor(RATE * lasts);
    let peak = 0;
    let energy = 0;
    let after = 0;
    for (let i = 0; i < left.length; i++) {
      const sample = Math.max(Math.abs(left[i] ?? 0), Math.abs(right[i] ?? 0));
      peak = Math.max(peak, sample);
      if (i < end) energy += sample * sample;
      else after = Math.max(after, sample);
    }
    expect(Math.sqrt(energy / end)).toBeGreaterThan(0.002);
    expect(peak).toBeLessThanOrEqual(1);
    expect(after).toBeLessThan(0.01);
  });

  it('comes from the side it is played on', async () => {
    const context = new OfflineAudioContext(2, RATE, RATE);
    perform(
      { at: 0, sound: 'down', who: 'p1' },
      { context, out: context.destination, file: (name) => decoded.get(name) ?? null },
      0,
      -0.6,
    );
    const rendered = await context.startRendering();
    const loudness = (channel: number) =>
      rendered.getChannelData(channel).reduce((sum, sample) => sum + sample * sample, 0);
    expect(loudness(0)).toBeGreaterThan(loudness(1));
  });
});
