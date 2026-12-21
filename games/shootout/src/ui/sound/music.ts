/**
 * What the saloon's piano plays: short stride tunes of our own. Each bar has a
 * bass on its first and third beats, a chord on its second and fourth, and a
 * syncopated tune above.
 */

/** Two bass notes, an octave apart. */
type Bass = readonly [low: number, high: number];

interface Bar {
  /** On the first beat and on the third. */
  bass: readonly [Bass, Bass];
  chord: readonly number[];
  /** The chord on the fourth beat, where the harmony moves on within the bar. */
  last?: readonly number[];
  /** When in the bar (in beats), which key, and how long (in beats). */
  tune: readonly (readonly [at: number, midi: number, length: number])[];
}

export interface Tune {
  /** One beat, in seconds. */
  beat: number;
  bars: readonly Bar[];
}

export interface PianoNote {
  /** From the start of the tune, in seconds. */
  at: number;
  midi: number;
  /** How long it is held, in seconds. */
  length: number;
  /** From 0 to 1. */
  loud: number;
}

const BASS_LOW = 0.32;
const BASS_HIGH = 0.22;
const CHORD = 0.13;
const TUNE = 0.25;

/** Every key the piano strikes in `tune`. */
export function notesOf({ beat, bars }: Tune): PianoNote[] {
  return bars.flatMap((bar, index) => {
    const start = index * 4 * beat;
    const at = (beats: number) => start + beats * beat;
    const basses = bar.bass.flatMap(([low, high], i) => [
      { at: at(i * 2), midi: low, length: beat * 0.9, loud: BASS_LOW },
      { at: at(i * 2), midi: high, length: beat * 0.9, loud: BASS_HIGH },
    ]);
    const chords = [1, 3].flatMap((step) =>
      (step === 3 && bar.last !== undefined ? bar.last : bar.chord).map((midi) => ({
        at: at(step),
        midi,
        length: beat * 0.45,
        loud: CHORD,
      })),
    );
    const tune = bar.tune.map(([when, midi, length]) => ({
      at: at(when),
      midi,
      length: length * beat * 0.95,
      loud: TUNE,
    }));
    return [...basses, ...chords, ...tune];
  });
}

/** In C: the one heard first, in the listening room. */
const morning: Tune = {
  beat: 60 / 104,
  bars: [
    {
      bass: [
        [36, 48],
        [31, 43],
      ],
      chord: [52, 55, 60],
      tune: [
        [0, 76, 0.5],
        [0.5, 79, 1],
        [1.5, 84, 0.5],
        [2, 83, 0.5],
        [2.5, 79, 0.5],
        [3, 76, 1],
      ],
    },
    {
      bass: [
        [33, 45],
        [28, 40],
      ],
      chord: [52, 55, 61],
      tune: [
        [0, 76, 0.5],
        [0.5, 79, 1],
        [1.5, 81, 0.5],
        [2, 79, 0.5],
        [2.5, 76, 1],
        [3.5, 73, 0.5],
      ],
    },
    {
      bass: [
        [38, 50],
        [33, 45],
      ],
      chord: [54, 57, 60],
      tune: [
        [0, 74, 0.5],
        [0.5, 78, 1],
        [1.5, 81, 0.5],
        [2, 84, 0.5],
        [2.5, 81, 0.5],
        [3, 78, 1],
      ],
    },
    {
      bass: [
        [31, 43],
        [38, 50],
      ],
      chord: [59, 62, 65],
      tune: [
        [0, 79, 0.5],
        [0.5, 77, 0.5],
        [1, 74, 1],
        [2, 71, 1],
        [3, 67, 1],
      ],
    },
    {
      bass: [
        [36, 48],
        [31, 43],
      ],
      chord: [52, 55, 60],
      tune: [
        [0, 76, 0.5],
        [0.5, 79, 1],
        [1.5, 84, 0.5],
        [2, 88, 0.5],
        [2.5, 86, 0.5],
        [3, 84, 1],
      ],
    },
    {
      bass: [
        [36, 48],
        [31, 43],
      ],
      chord: [52, 55, 58],
      tune: [
        [0, 82, 0.5],
        [0.5, 79, 1],
        [1.5, 76, 0.5],
        [2, 70, 0.5],
        [2.5, 72, 0.5],
        [3, 76, 1],
      ],
    },
    {
      bass: [
        [29, 41],
        [31, 43],
      ],
      chord: [53, 57, 60],
      last: [53, 59, 62],
      tune: [
        [0, 77, 0.5],
        [0.5, 81, 0.5],
        [1, 84, 1],
        [2, 83, 0.5],
        [2.5, 79, 0.5],
        [3, 77, 1],
      ],
    },
    {
      bass: [
        [36, 48],
        [31, 43],
      ],
      chord: [52, 55, 60],
      tune: [
        [0, 76, 0.5],
        [0.5, 72, 0.5],
        [1, 67, 1],
        [2, 72, 1.5],
      ],
    },
  ],
};

/** In G, a little slower. */
const sundown: Tune = {
  beat: 60 / 98,
  bars: [
    {
      bass: [
        [31, 43],
        [38, 50],
      ],
      chord: [55, 59, 62],
      tune: [
        [0, 74, 0.5],
        [0.5, 71, 0.5],
        [1, 74, 0.5],
        [1.5, 79, 1],
        [2.5, 78, 0.5],
        [3, 76, 1],
      ],
    },
    {
      bass: [
        [28, 40],
        [35, 47],
      ],
      chord: [56, 59, 62],
      tune: [
        [0, 76, 0.5],
        [0.5, 80, 1],
        [1.5, 76, 0.5],
        [2, 74, 1],
        [3, 71, 1],
      ],
    },
    {
      bass: [
        [33, 45],
        [28, 40],
      ],
      chord: [57, 60, 64],
      tune: [
        [0, 72, 0.5],
        [0.5, 76, 0.5],
        [1, 81, 1],
        [2, 79, 0.5],
        [2.5, 76, 0.5],
        [3, 72, 1],
      ],
    },
    {
      bass: [
        [26, 38],
        [33, 45],
      ],
      chord: [54, 57, 60],
      tune: [
        [0, 74, 1],
        [1, 78, 0.5],
        [1.5, 81, 1],
        [2.5, 78, 0.5],
        [3, 72, 1],
      ],
    },
    {
      bass: [
        [31, 43],
        [38, 50],
      ],
      chord: [55, 59, 62],
      tune: [
        [0, 71, 0.5],
        [0.5, 74, 0.5],
        [1, 79, 1],
        [2, 83, 0.5],
        [2.5, 81, 0.5],
        [3, 79, 1],
      ],
    },
    {
      bass: [
        [31, 43],
        [38, 50],
      ],
      chord: [55, 59, 65],
      tune: [
        [0, 77, 0.5],
        [0.5, 74, 1],
        [1.5, 71, 0.5],
        [2, 67, 1],
        [3, 71, 1],
      ],
    },
    {
      bass: [
        [36, 48],
        [26, 38],
      ],
      chord: [55, 60, 64],
      last: [54, 57, 60],
      tune: [
        [0, 72, 0.5],
        [0.5, 76, 0.5],
        [1, 79, 1],
        [2, 78, 0.5],
        [2.5, 76, 0.5],
        [3, 74, 1],
      ],
    },
    {
      bass: [
        [31, 43],
        [38, 50],
      ],
      chord: [55, 59, 62],
      tune: [
        [0, 79, 1],
        [1, 74, 0.5],
        [1.5, 71, 0.5],
        [2, 67, 2],
      ],
    },
  ],
};

/** In F, a little brighter. */
const payday: Tune = {
  beat: 60 / 108,
  bars: [
    {
      bass: [
        [29, 41],
        [36, 48],
      ],
      chord: [57, 60, 65],
      tune: [
        [0, 72, 0.5],
        [0.5, 69, 0.5],
        [1, 72, 0.5],
        [1.5, 77, 1],
        [2.5, 76, 0.5],
        [3, 77, 1],
      ],
    },
    {
      bass: [
        [29, 41],
        [36, 48],
      ],
      chord: [57, 60, 65],
      tune: [
        [0, 81, 0.5],
        [0.5, 79, 0.5],
        [1, 77, 0.5],
        [1.5, 72, 1],
        [2.5, 69, 0.5],
        [3, 65, 1],
      ],
    },
    {
      bass: [
        [34, 46],
        [29, 41],
      ],
      chord: [58, 62, 65],
      tune: [
        [0, 70, 0.5],
        [0.5, 74, 0.5],
        [1, 77, 1],
        [2, 82, 0.5],
        [2.5, 81, 0.5],
        [3, 77, 1],
      ],
    },
    {
      bass: [
        [34, 46],
        [29, 41],
      ],
      chord: [58, 62, 65],
      tune: [
        [0, 74, 1],
        [1, 70, 0.5],
        [1.5, 74, 1],
        [2.5, 77, 0.5],
        [3, 79, 1],
      ],
    },
    {
      bass: [
        [29, 41],
        [36, 48],
      ],
      chord: [57, 60, 65],
      tune: [
        [0, 81, 0.5],
        [0.5, 77, 1],
        [1.5, 72, 0.5],
        [2, 77, 0.5],
        [2.5, 81, 0.5],
        [3, 84, 1],
      ],
    },
    {
      bass: [
        [26, 38],
        [33, 45],
      ],
      chord: [54, 57, 60],
      tune: [
        [0, 78, 0.5],
        [0.5, 81, 0.5],
        [1, 84, 1],
        [2, 81, 0.5],
        [2.5, 78, 0.5],
        [3, 74, 1],
      ],
    },
    {
      bass: [
        [31, 43],
        [36, 48],
      ],
      chord: [55, 59, 65],
      last: [58, 60, 64],
      tune: [
        [0, 79, 0.5],
        [0.5, 77, 0.5],
        [1, 74, 1],
        [2, 76, 0.5],
        [2.5, 79, 0.5],
        [3, 82, 1],
      ],
    },
    {
      bass: [
        [29, 41],
        [36, 48],
      ],
      chord: [57, 60, 65],
      tune: [
        [0, 81, 1],
        [1, 77, 0.5],
        [1.5, 72, 0.5],
        [2, 77, 2],
      ],
    },
  ],
};

export const TUNES: readonly Tune[] = [morning, sundown, payday];
