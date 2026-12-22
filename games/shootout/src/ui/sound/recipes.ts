/**
 * How each sound is made: recordings, played a little differently every time,
 * and sounds made on the spot. Everything plays into one room, so it all
 * sounds like the same saloon.
 */
import { type GunKind, isGun } from '../guns';
import { arrivalOf } from './arrivals';
import type { FileName } from './files';
import { notesOf, type Tune } from './music';
import type { Playing } from './pianist';
import { blow, pluck, punch, ricochet, whiz } from './saloon';
import type { Note } from './score';
import { CARDS, SAVED, type Signature } from './signatures';
import { hzOf, jitter, type Mixer, pick, Take } from './take';

/** How much of a sound is heard by its echo: most sounds are close, these carry. */
const ECHO: Partial<Record<Note['sound'], number>> = {
  bell: 0.4,
  duel: 0.4,
  door: 0.25,
  life: 0.35,
  borrow: 0.4,
  star: 0.3,
  blast: 0.35,
  chime: 0.3,
  law: 0.35,
  outlaws: 0.4,
  renegade: 0.9,
};

/** A card's own sound, or that of the card that saved someone. */
function signature(
  { loud, echo, make }: Signature,
  mixer: Mixer,
  at: number,
  pan: number,
) {
  make(new Take(mixer, at, pan, echo, loud));
}

/** A card cuts through the air. */
function whoosh(take: Take) {
  const level = take.gain(0);
  level.gain.setValueAtTime(0.0001, take.at);
  level.gain.exponentialRampToValueAtTime(0.35, take.at + 0.2);
  level.gain.exponentialRampToValueAtTime(0.0001, take.at + 0.45);
  const air = take.filter('bandpass', 400, 1.2, level);
  air.frequency.setValueAtTime(400, take.at);
  air.frequency.exponentialRampToValueAtTime(2400, take.at + 0.22);
  air.frequency.exponentialRampToValueAtTime(700, take.at + 0.45);
  take.noise(0, 0.45, air);
}

/** Someone takes a hit: a dull blow. */
function thud(take: Take) {
  const body = take.tone('sine', 95, 0, 0.3, take.fading(0.7, 0, 0.28));
  body.frequency.setValueAtTime(95 + jitter(8), take.at);
  body.frequency.exponentialRampToValueAtTime(42, take.at + 0.25);
  take.noise(0, 0.08, take.filter('lowpass', 500, 0.7, take.fading(0.5, 0, 0.08)));
}

/** A shot from a recording: how loud, and how much higher or lower than it was. */
const fire =
  (name: FileName, level = 0.85, rate = 1) =>
  (take: Take) =>
    take.file(name, 0, level, rate);

/** Several shots of a small gun, `gap` seconds apart; the first is the loudest. */
const volley =
  (
    name: FileName,
    shots: number,
    gap: number,
    first: number,
    then: number,
    rate: number,
  ) =>
  (take: Take) => {
    for (let i = 0; i < shots; i++) {
      take.file(name, i * gap, i === 0 ? first : then, rate * (1 + i * 0.03));
    }
  };

/** A long shot: the bullet is still heard far away. */
function longShot(take: Take) {
  take.file('rifle-sharp', 0, 0.69);
  ricochet(take, 0.55, 0.04);
}

/** A huge old rifle, slow and deep. */
function buffalo(take: Take) {
  take.file('rifle-old', 0, 0.47, 0.82);
  blow(take, 0, 0.26, 70);
}

/** A sleeve, and a hard blow. */
function fist(take: Take) {
  take.file('cloth-3', 0, 0.2, 1.6);
  punch(take, 0.1, 0.5);
}

/** A blade cuts the air, and sticks in a plank, shaking. */
function blade(take: Take) {
  take.file('slice', 0, 0.38, 1.15);
  take.file('plank-1', 0.3, 0.43, 1.35);
  const shaking = take.tone('sine', 140, 0.31, 0.3, take.fading(0.12, 0.31, 0.3));
  take.shake(shaking.frequency, 22, 30, 0.31, 0.3);
}

/** A cannon: the hiss of its fuse, then low, slow, and rolling away. */
function cannon(take: Take) {
  take.noise(0, 0.12, take.filter('highpass', 3000, 0.7, take.fading(0.15, 0, 0.12)));
  take.file('scattergun', 0.12, 0.44, 0.55, { vary: 0 });
  const start = take.at + 0.12;
  const roll = take.filter('lowpass', 500, 0.7, take.fading(0.33, 0.12, 1.7));
  roll.frequency.setValueAtTime(500, start);
  roll.frequency.exponentialRampToValueAtTime(60, start + 1.6);
  take.noise(0.12, 1.7, roll);
  const body = take.tone('sine', 80, 0.12, 0.7, take.fading(0.37, 0.12, 0.7));
  body.frequency.setValueAtTime(80, start);
  body.frequency.exponentialRampToValueAtTime(30, start + 0.6);
  take.file('pot', 0.5, 0.15, 0.6);
}

/** How each card with a shot of its own sounds. */
const GUNS: Record<GunKind, (take: Take) => void> = {
  repeater: volley('pistol-light', 3, 0.085, 0.69, 0.53, 1),
  range2: fire('revolver'),
  range3: fire('shotgun'),
  range4: fire('carbine'),
  range5: fire('rifle'),
  'long-shot': longShot,
  'buffalo-rifle': buffalo,
  pepperbox: volley('pistol-heavy', 4, 0.075, 0.44, 0.3, 1.15),
  derringer: fire('pistol-small', 0.99, 1.25),
  knife: blade,
  punch: fist,
  howitzer: cannon,
};
/** The one everyone starts with. */
const colt = fire('colt');

/** A cranked gun: one long burst. */
function gatling(take: Take) {
  take.file('burst', 0, 1.3, 0.92);
  take.file('shake', 0, 0.6, 1.7, { above: 1200 });
}

/** A spent bullet drops on the floorboards, and bounces once. */
function tink(take: Take) {
  for (const [delay, level] of [
    [0, 0.12],
    [0.16, 0.05],
  ] as const) {
    for (const hz of [3720, 5930]) {
      take.tone('sine', hz, delay, 0.3, take.fading(level, delay, 0.3));
    }
  }
}

/** The jail door: struck iron that rings on. */
function clang(take: Take) {
  take.noise(0, 0.08, take.fading(0.45, 0, 0.08));
  for (const [hz, length] of [
    [180, 1.4],
    [431, 1.1],
    [697, 0.8],
    [1183, 0.5],
  ] as const) {
    take.tone('triangle', hz, 0, length, take.fading(0.16, 0, length));
  }
}

/** The fuse burns and spits. */
function fuse(take: Take) {
  const level = take.gain(0);
  for (let t = 0; t < 1.3; t += 0.03) {
    const spit = Math.random() < 0.12 ? 0.5 : 0.1;
    level.gain.setValueAtTime(0.06 + Math.random() * spit, take.at + t);
  }
  level.gain.linearRampToValueAtTime(0, take.at + 1.4);
  take.noise(0, 1.4, take.filter('highpass', 3000, 0.7, level));
}

/** The dynamite goes off: a crack, a deep thump, a long rumble, and splinters raining down. */
function blast(take: Take) {
  take.file('scattergun', 0, 0.53, 0.5, { vary: 0 });
  const rumble = take.filter('lowpass', 900, 0.7, take.fading(0.49, 0, 2.2));
  rumble.frequency.setValueAtTime(900, take.at);
  rumble.frequency.exponentialRampToValueAtTime(70, take.at + 2);
  take.noise(0, 2.2, rumble);
  const body = take.tone('sine', 110, 0, 0.8, take.fading(0.45, 0, 0.8));
  body.frequency.setValueAtTime(110, take.at);
  body.frequency.exponentialRampToValueAtTime(32, take.at + 0.7);
  for (let i = 0; i < 7; i++) {
    const splinter = pick<FileName>('plank-1', 'plank-2', 'wood-light');
    take.file(splinter, 0.5 + Math.random() * 0.9, 0.2, 0.8 + Math.random() * 0.6);
  }
}

/** Someone is out: one low toll of a bell. */
function bell(take: Take) {
  const hz = 196;
  for (const [ratio, level, length] of [
    [0.5, 0.1, 3.6],
    [1, 0.14, 3],
    [1.19, 0.07, 2.2],
    [1.56, 0.06, 1.8],
    [2, 0.05, 1.5],
    [2.66, 0.03, 1],
  ] as const) {
    take.tone('sine', hz * ratio, 0, length, take.fading(level, 0, length));
  }
}

/** A life gained: three strings of a guitar. */
function life(take: Take) {
  pluck(take, 57, 0, 0.18);
  pluck(take, 64, 0.1, 0.21);
  pluck(take, 69, 0.2, 0.23);
}

/** An ability borrowed: two notes whistled, and someone repeats them. */
function borrow(take: Take) {
  for (const [delay, midi, loud] of [
    [0, 76, 0.16],
    [0.17, 81, 0.16],
    [0.55, 76, 0.08],
    [0.72, 81, 0.08],
  ] as const) {
    const hz = hzOf(midi);
    const level = take.swelling(loud, delay, 0.04, 0.34);
    const voice = take.tone('sine', hz, delay, 0.36, level);
    voice.frequency.setValueAtTime(hz * 0.94, take.at + delay);
    voice.frequency.exponentialRampToValueAtTime(hz, take.at + delay + 0.07);
    take.noise(delay, 0.3, take.filter('bandpass', hz, 12, take.gain(0.12, level)));
  }
}

/** A badge pinned on, with a glint. */
function star(take: Take) {
  take.file('click', 0, 0.96, 1.45);
  take.ring(
    [
      [2640, 1, 0.9],
      [3960, 0.7, 0.7],
      [6600, 0.3, 0.4],
    ],
    0.06,
    0.096,
  );
}

/** A hammer on a nail, into wood. */
function nail(take: Take) {
  take.file('wood-light', 0, 0.57, pick(1.1, 1.2, 1.3));
  take.file('metal-light', 0, 0.24, 1.5);
}

/** A duel: a whistle holds a note, and bends down from it. */
function duel(take: Take) {
  const level = take.gain(0);
  level.gain.setValueAtTime(0, take.at);
  level.gain.linearRampToValueAtTime(0.14, take.at + 0.08);
  level.gain.setValueAtTime(0.14, take.at + 1.2);
  level.gain.exponentialRampToValueAtTime(0.0001, take.at + 2);
  const voice = take.tone('sine', 659, 0, 2.1, level);
  voice.frequency.setValueAtTime(659, take.at);
  voice.frequency.setValueAtTime(659, take.at + 0.7);
  voice.frequency.exponentialRampToValueAtTime(622, take.at + 1.1);
  // A whistler's vibrato, growing as the note is held.
  const depth = take.context.createGain();
  depth.gain.setValueAtTime(0, take.at);
  depth.gain.linearRampToValueAtTime(8, take.at + 0.6);
  depth.connect(voice.frequency);
  take.tone('sine', 5.6, 0, 2.1, depth);
}

/** An old upright's string: its overtones, softer the higher they are. */
const STRING = [0, 1, 0.55, 0.32, 0.22, 0.14, 0.1, 0.06, 0.04, 0.02];
const strings = new WeakMap<BaseAudioContext, PeriodicWave>();

function stringOf(context: BaseAudioContext) {
  let wave = strings.get(context);
  if (wave === undefined) {
    wave = context.createPeriodicWave(
      new Float32Array(STRING.length),
      Float32Array.from(STRING),
    );
    strings.set(context, wave);
  }
  return wave;
}

/**
 * One key of a saloon upright: two strings a little out of tune with each
 * other, and the felt of the hammer. Low notes ring longer than high ones.
 */
function key(
  take: Take,
  midi: number,
  delay: number,
  length: number,
  loud: number,
  into: AudioNode,
): AudioScheduledSourceNode[] {
  const start = take.at + delay;
  const hz = hzOf(midi);
  const ring = Math.max(0.25, 1.6 - (midi - 36) * 0.025);
  const level = take.gain(0, into);
  level.gain.setValueAtTime(0, start);
  // Two strings: each half as loud.
  level.gain.linearRampToValueAtTime(loud / 2, start + 0.005);
  level.gain.setTargetAtTime(0, start + 0.005, ring / 3);
  level.gain.setTargetAtTime(0, start + length, 0.07);
  const tone = take.filter('lowpass', Math.min(hz * 7, 7000), 0.7, level);
  const sounding = [-7, 8].map((cents) => {
    const string = take.context.createOscillator();
    string.setPeriodicWave(stringOf(take.context));
    string.frequency.value = hz;
    string.detune.value = cents + jitter(4);
    string.connect(tone);
    string.start(start);
    string.stop(start + length + 0.6);
    return string;
  });
  const felt = take.filter(
    'lowpass',
    2500,
    0.7,
    take.fading(loud * 0.12, delay, 0.02, into),
  );
  return [...sounding, take.noise(delay, 0.02, felt)];
}

/** A whistler: a near-pure note that glides between notes, with breath, and vibrato on long ones. */
function whistle(
  take: Take,
  notes: readonly (readonly [at: number, midi: number, length: number])[],
  loud: number,
) {
  const [first, last] = [notes[0], notes.at(-1)];
  if (first === undefined || last === undefined) return;
  const end = take.at + last[0] + last[2];
  const level = take.gain(0);
  level.gain.setValueAtTime(0, take.at);
  const voice = take.tone('sine', hzOf(first[1]), 0, last[0] + last[2] + 1, level);
  const depth = take.context.createGain();
  depth.gain.value = 0;
  depth.connect(voice.frequency);
  take.tone('sine', 5.6, 0, last[0] + last[2] + 1, depth);
  for (const [time, midi, length] of notes) {
    const start = take.at + time;
    const hz = hzOf(midi);
    voice.frequency.setTargetAtTime(hz, start, 0.025);
    level.gain.setTargetAtTime(loud, start, 0.02);
    level.gain.setTargetAtTime(loud * 0.6, start + length * 0.7, 0.1);
    depth.gain.setTargetAtTime(0, start, 0.01);
    if (length > 0.5) depth.gain.setTargetAtTime(hz * 0.012, start + 0.25, 0.2);
    const air = take.filter('bandpass', hz, 12, take.gain(0.08, level));
    take.noise(time, length + 0.1, air);
  }
  level.gain.setTargetAtTime(0, end, 0.12);
}

/** A bugle: a bright, brassy note whose bell opens as it is blown. */
function bugle(
  take: Take,
  notes: readonly (readonly [at: number, midi: number, length: number])[],
) {
  for (const [time, midi, length] of notes) {
    const start = take.at + time;
    const level = take.gain(0);
    level.gain.setValueAtTime(0, start);
    level.gain.linearRampToValueAtTime(0.16, start + 0.03);
    level.gain.setTargetAtTime(0.12, start + 0.05, 0.1);
    level.gain.setTargetAtTime(0, start + length, 0.06);
    const bell = take.filter('lowpass', 500, 2, level);
    bell.frequency.setValueAtTime(500, start);
    bell.frequency.exponentialRampToValueAtTime(3200, start + 0.05);
    bell.frequency.exponentialRampToValueAtTime(1600, start + Math.min(length, 0.4));
    take.tone('sawtooth', hzOf(midi), time, length + 0.5, bell);
  }
}

/** Chords struck together on the piano, under an ending. */
const struck = (
  take: Take,
  keys: readonly number[],
  delay: number,
  length: number,
  loud: number,
) => {
  for (const midi of keys) key(take, midi, delay, length, loud, take.gain(1));
};

/** The law wins: a bugle call, and the whole piano under its last note. */
function law(take: Take) {
  bugle(take, [
    [0, 67, 0.16],
    [0.2, 72, 0.16],
    [0.4, 76, 0.16],
    [0.6, 79, 0.45],
    [1.15, 76, 0.16],
    [1.35, 79, 0.16],
    [1.55, 84, 1.3],
  ]);
  struck(take, [36, 48, 55, 60, 64, 67, 72], 1.55, 2, 0.13);
}

/** The outlaws win: a whistled tune that falls, and a minor chord under it. */
function outlaws(take: Take) {
  struck(take, [38], 0, 1.6, 0.35);
  struck(take, [45], 0, 1.6, 0.25);
  whistle(
    take,
    [
      [0, 69, 0.35],
      [0.4, 74, 0.6],
      [1.05, 77, 0.3],
      [1.4, 76, 0.3],
      [1.75, 74, 1.4],
    ],
    0.22,
  );
  struck(take, [38, 50, 53, 57, 62], 1.75, 2, 0.2);
}

/** The renegade wins, alone: one slow whistle, far off, over a low note. */
function renegade(take: Take) {
  struck(take, [40], 0, 3, 0.3);
  whistle(
    take,
    [
      [0, 76, 0.9],
      [1, 71, 0.5],
      [1.6, 72, 0.5],
      [2.2, 71, 1.8],
    ],
    0.18,
  );
  struck(take, [40], 2.2, 3, 0.3);
  struck(take, [41], 2.2, 3, 0.12);
}

/** When each flap of the doors knocks, and how hard, as they swing to a stop. */
const SWINGS = [
  [0.62, 0.55],
  [0.98, 0.38],
  [1.26, 0.25],
  [1.46, 0.15],
  [1.6, 0.08],
] as const;

/** Someone pushes through the swinging doors: the hinges creak, and the doors flap until they settle. */
function door(take: Take) {
  take.file('door-creak', 0, 0.9);
  take.file('door-knock-1', 0.05, 0.35, 1.25);
  SWINGS.forEach(([time, loud], i) => {
    take.file(
      i % 2 === 0 ? 'door-knock-1' : 'door-knock-2',
      time,
      loud * 0.9,
      1.3 + i * 0.05,
    );
    if (i < 2) take.file('creak-short', time - 0.18, loud, 1.1);
  });
}

/** Your turn: the little bell on the bar, struck once. */
function chime(take: Take) {
  for (const [hz, level, length] of [
    [1568, 0.1, 1.4],
    [3920, 0.04, 0.8],
    [6050, 0.02, 0.4],
  ] as const) {
    take.tone('sine', hz, 0, length, take.fading(level, 0, length));
  }
}

/** How far off the piano is: muffled, quiet, and mostly heard by its echo. */
const PIANO = { level: 0.6, muffle: 1800, echo: 0.7 };

/**
 * Plays `tune` on the piano from `at` seconds on the context's clock, into
 * the mixer's music. A tune can be stopped: it fades out at once.
 */
export function playTune(tune: Tune, mixer: Mixer, at: number): Playing {
  const take = new Take(mixer, at, 0, PIANO.echo);
  const level = take.gain(PIANO.level);
  const muffle = take.filter('lowpass', PIANO.muffle, 0.7, level);
  const notes = notesOf(tune);
  const sounding = notes.flatMap(({ at: delay, midi, length, loud }) =>
    // A player is never quite on the beat, and never early.
    key(take, midi, delay + Math.random() * 0.012, length, loud, muffle),
  );
  return {
    length: Math.max(...notes.map(({ at: start, length }) => start + length)),
    stop() {
      const now = mixer.context.currentTime;
      level.gain.cancelScheduledValues(now);
      level.gain.setTargetAtTime(0, now, 0.2);
      for (const source of sounding) source.stop(now + 1.5);
    },
  };
}

/** Plays `note` at `at` seconds on the context's clock, from `pan` (-1 left, 1 right). */
export function perform(note: Note, mixer: Mixer, at: number, pan: number) {
  if (note.sound === 'card') return signature(CARDS[note.kind], mixer, at, pan);
  if (note.sound === 'saved') return signature(SAVED[note.kind], mixer, at, pan);
  if (note.sound === 'arrival') return signature(arrivalOf(note.event), mixer, at, pan);
  const take = new Take(mixer, at, pan, ECHO[note.sound] ?? 0.15);
  switch (note.sound) {
    case 'dealt':
      return take.file(
        pick<FileName>('card-dealt', 'card-slide-1', 'card-slide-2', 'card-slide-3'),
        0,
        0.48,
      );
    case 'whoosh':
      return whoosh(take);
    case 'down':
      return take.file(pick<FileName>('card-down-1', 'card-down-2'), 0, 0.75);
    case 'shot':
      return (note.gun !== null && isGun(note.gun) ? GUNS[note.gun] : colt)(take);
    case 'whiz':
      return whiz(take);
    case 'thud':
      return thud(take);
    case 'gatling':
      return gatling(take);
    case 'life':
      return life(take);
    case 'borrow':
      return borrow(take);
    case 'shuffle':
      return take.file('card-shuffle', 0, 1.2);
    case 'tink':
      return tink(take);
    case 'fuse':
      return fuse(take);
    case 'blast':
      return blast(take);
    case 'bell':
      return bell(take);
    case 'duel':
      return duel(take);
    case 'shut':
      clang(take);
      return take.file('latch', 0.45, 0.6);
    case 'held':
      return take.file('rattle', 0, 0.7);
    case 'open':
      take.file('latch', 0, 0.6);
      return take.file('hinge', 0.25, 0.7);
    case 'nail':
      return nail(take);
    case 'star':
      return star(take);
    case 'door':
      return door(take);
    case 'chime':
      return chime(take);
    case 'law':
      return law(take);
    case 'outlaws':
      return outlaws(take);
    case 'renegade':
      return renegade(take);
  }
}
