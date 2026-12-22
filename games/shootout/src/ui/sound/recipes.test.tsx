import { beforeAll, describe, expect, it, vi } from 'vitest';

import { events } from '../../content/events';
import type { EventId } from '../../types';
import { gunKinds } from '../guns';
import { arrivalOf } from './arrivals';
import { FILES, type FileName, soundFiles } from './files';
import { notesOf, TUNES } from './music';
import { perform, playTune } from './recipes';
import type { Note } from './score';
import { heardKinds, savingKinds } from './signatures';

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
  life: 2.2,
  tink: 1.2,
  fuse: 2,
  blast: 3.2,
  bell: 4.5,
  duel: 2.6,
  shut: 2.2,
  held: 1.2,
  open: 1.6,
  nail: 1,
  star: 1.4,
  borrow: 1.6,
  gatling: 2.4,
  shuffle: 2.6,
  card: 2.8,
  saved: 1.8,
  arrival: 7.6,
  shot: 3.2,
  door: 2.4,
  chime: 1.8,
  law: 4.5,
  outlaws: 4.5,
  renegade: 6,
};

/** One event for each way an event can sound. */
const arriving = (Object.keys(events) as EventId[]).filter(
  (id, i, all) => all.findIndex((other) => arrivalOf(other) === arrivalOf(id)) === i,
);

const notes: Note[] = [
  ...arriving.map((event): Note => ({ at: 0, sound: 'arrival', event, who: null })),
  { at: 0, sound: 'shot', who: 'p1', gun: null },
  ...heardKinds.map((kind): Note => ({ at: 0, sound: 'card', who: 'p1', kind })),
  ...savingKinds.map((kind): Note => ({ at: 0, sound: 'saved', who: 'p1', kind })),
  ...gunKinds.map((gun): Note => ({ at: 0, sound: 'shot', who: 'p1', gun })),
  ...(
    [
      'dealt',
      'whoosh',
      'down',
      'whiz',
      'thud',
      'life',
      'tink',
      'fuse',
      'blast',
      'bell',
      'duel',
      'shut',
      'held',
      'open',
      'nail',
      'star',
      'borrow',
      'gatling',
      'shuffle',
      'door',
      'chime',
      'law',
      'outlaws',
      'renegade',
    ] as const
  ).map((sound): Note => ({ at: 0, sound, who: 'p1' })),
];

/** How loud a rendering is until `lasts` seconds, its loudest moment, and the loudest after. */
function measure(rendered: AudioBuffer, lasts: number) {
  const [left, right] = [rendered.getChannelData(0), rendered.getChannelData(1)];
  const end = Math.floor(rendered.sampleRate * lasts);
  let peak = 0;
  let energy = 0;
  let after = 0;
  for (let i = 0; i < left.length; i++) {
    const sample = Math.max(Math.abs(left[i] ?? 0), Math.abs(right[i] ?? 0));
    peak = Math.max(peak, sample);
    if (i < end) energy += sample * sample;
    else after = Math.max(after, sample);
  }
  return { loudness: Math.sqrt(energy / end), peak, after };
}

describe.runIf(audible)('every sound', () => {
  const decoded = new Map<FileName, AudioBuffer>();
  const mixerOf = (context: BaseAudioContext) => ({
    context,
    out: context.destination,
    file: (name: FileName) => decoded.get(name) ?? null,
  });
  beforeAll(async () => {
    const context = new OfflineAudioContext(2, RATE, RATE);
    for (const name of FILES) {
      const data = await (await fetch(soundFiles[name])).arrayBuffer();
      decoded.set(name, await context.decodeAudioData(data));
    }
  });

  it.each(
    notes.map(
      (note) =>
        [
          note.sound === 'shot'
            ? `shot ${note.gun}`
            : 'kind' in note
              ? `${note.sound} ${note.kind}`
              : 'event' in note
                ? `${note.sound} ${note.event}`
                : note.sound,
          note,
        ] as const,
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
    const heard = measure(await context.startRendering(), lasts);
    expect(heard.loudness).toBeGreaterThan(0.002);
    expect(heard.peak).toBeLessThanOrEqual(1);
    expect(heard.after).toBeLessThan(0.01);
  });

  it.each(TUNES.map((tune, i) => [i + 1, tune] as const))(
    'piano tune %i is heard, never clips, and is over soon after its last note',
    async (_, tune) => {
      const length = Math.max(...notesOf(tune).map(({ at, length }) => at + length));
      const context = new OfflineAudioContext(2, Math.ceil(RATE * (length + 2.5)), RATE);
      const playing = playTune(tune, mixerOf(context), 0);
      expect(playing.length).toBeCloseTo(length, 0);
      const heard = measure(await context.startRendering(), length + 1.5);
      expect(heard.loudness).toBeGreaterThan(0.002);
      expect(heard.peak).toBeLessThanOrEqual(1);
      expect(heard.after).toBeLessThan(0.01);
    },
  );

  it('fades a tune at once when it is stopped', async () => {
    const context = new OfflineAudioContext(2, RATE * 6, RATE);
    const [tune] = TUNES;
    if (tune === undefined) throw new Error('a tune');
    const playing = playTune(tune, mixerOf(context), 0);
    const stopAt = context.suspend(2).then(() => {
      playing.stop();
      return context.resume();
    });
    const rendered = await context.startRendering();
    await stopAt;
    expect(measure(rendered, 2).loudness).toBeGreaterThan(0.002);
    expect(measure(rendered, 4).after).toBeLessThan(0.01);
  });

  it('glides from where it begins, however long before it is planned', () => {
    // Without a value at its start, a ramp runs from the moment it is planned.
    const set = vi.spyOn(AudioParam.prototype, 'setValueAtTime');
    const ramp = vi.spyOn(AudioParam.prototype, 'exponentialRampToValueAtTime');
    for (const note of notes) {
      perform(note, mixerOf(new OfflineAudioContext(2, RATE, RATE)), 1, 0);
      const begun = new Set(set.mock.contexts);
      const adrift = ramp.mock.contexts.filter((param) => !begun.has(param));
      expect(adrift, JSON.stringify(note)).toHaveLength(0);
    }
    vi.restoreAllMocks();
  });

  it('echoes only where it is played, so music switched off takes its own echo along', async () => {
    const context = new OfflineAudioContext(2, RATE * 2, RATE);
    const effects = context.createGain();
    const music = context.createGain();
    effects.connect(context.destination);
    const chime: Note = { at: 0, sound: 'chime', who: null };
    perform(chime, { ...mixerOf(context), out: effects }, 1.9, 0);
    perform(chime, { ...mixerOf(context), out: music }, 0, 0);
    // Nothing listens to the music, so nothing of it is heard.
    expect(measure(await context.startRendering(), 1.8).loudness).toBe(0);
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
