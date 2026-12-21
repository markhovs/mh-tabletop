import { describe, expect, it } from 'vitest';

import { notesOf, TUNES } from './music';

describe('the saloon’s tunes', () => {
  it('are a few, so the piano never plays the same one twice running', () => {
    expect(TUNES.length).toBeGreaterThanOrEqual(3);
  });

  it.each(TUNES.map((tune, i) => [i + 1, tune] as const))(
    'tune %i stays on an upright’s keys and is over in under 24 seconds',
    (_, tune) => {
      const notes = notesOf(tune);
      expect(notes.length).toBeGreaterThan(40);
      for (const { midi, at, length, loud } of notes) {
        expect(midi).toBeGreaterThanOrEqual(21);
        expect(midi).toBeLessThanOrEqual(108);
        expect(at).toBeGreaterThanOrEqual(0);
        expect(length).toBeGreaterThan(0);
        expect(loud).toBeGreaterThan(0);
        expect(loud).toBeLessThanOrEqual(0.4);
      }
      const end = Math.max(...notes.map(({ at, length }) => at + length));
      expect(end).toBeGreaterThan(12);
      expect(end).toBeLessThan(24);
    },
  );

  it('plays a bass and a chord on every beat, under the tune', () => {
    const [first] = TUNES;
    if (first === undefined) throw new Error('a tune');
    const notes = notesOf(first);
    const beats = new Set(notes.map(({ at }) => Math.round(at / first.beat)));
    // Eight bars of four beats.
    for (let beat = 0; beat < 32; beat++) expect(beats.has(beat)).toBe(true);
  });
});
