import type { PlayerId } from '@mh-tabletop/platform';
import { type SoundEngine, soundEngine } from '@mh-tabletop/ui';
import { useEffect, useRef } from 'react';

import type { CardId, ShootoutView } from '../../types';
import { posterOf, sceneBox } from '../places';
import type { Cue, Spot } from '../script';
import { soundFiles } from './files';
import { TUNES } from './music';
import { Pianist } from './pianist';
import { perform, playTune } from './recipes';
import { changes, type Note, score } from './score';
import type { Mixer } from './take';

/** How far to the sides sounds are heard, from -1 to 1. */
const WIDE = 0.6;

/** From where on the table someone is heard: their poster's side of it. */
function sideOf(who: PlayerId | null): number {
  const box = sceneBox()?.getBoundingClientRect();
  const poster = who === null ? null : posterOf(who)?.getBoundingClientRect();
  if (box === undefined || poster == null || box.width === 0) return 0;
  const middle = poster.left + poster.width / 2;
  const side = ((middle - box.left) / box.width) * 2 - 1;
  return Math.max(-1, Math.min(1, side)) * WIDE;
}

/** Where to play into `bus`, while there is sound: none before the first tap, or while the tab is hidden. */
function mixerFor(engine: SoundEngine, bus: 'effects' | 'music'): Mixer | null {
  const { context } = engine;
  const out = engine[bus];
  if (context === null || out === null || context.state !== 'running') return null;
  return { context, out, file: (name) => engine.buffer(soundFiles[name]) };
}

/** Plays `notes` from now on, if there is sound. */
export function hear(notes: readonly Note[]) {
  const mixer = mixerFor(soundEngine(), 'effects');
  if (mixer === null) return;
  const { context } = mixer;
  const start = context.currentTime + 0.02;
  for (const note of notes) {
    perform(note, mixer, start + note.at / 1000, sideOf(note.who));
  }
}

/** Fetches the recordings once the table is there, so they are ready by the first tap. */
export function useSoundFiles() {
  useEffect(() => soundEngine().want(Object.values(soundFiles)), []);
}

/** Plays what `moment` sounds like once, as it begins, however often React runs effects. */
function useHeard<T extends object>(moment: T, notesOf: (moment: T) => readonly Note[]) {
  const heard = useRef<T | null>(null);
  useEffect(() => {
    if (heard.current === moment) return;
    heard.current = moment;
    hear(notesOf(moment));
  }, [moment, notesOf]);
}

/** Cards dealt into your hand, one after another; no more than four are told apart. */
const dealing = (from: Readonly<Record<CardId, Spot>>): Note[] =>
  Object.keys(from)
    .slice(0, 4)
    .map((_, i) => ({ at: i * 90, sound: 'dealt', who: null }));

/** Each scene, as it begins. */
export const useSceneSound = (cues: readonly Cue[]) => useHeard(cues, score);

/**
 * The game's own moments, as `view` moves on: the tune of the side that won,
 * or a chime when the turn comes to you, once `scene` is over. Nothing for
 * how the game stood when the table was first seen.
 */
export function useMomentSound(view: ShootoutView, scene: readonly Cue[]) {
  const before = useRef(view);
  useEffect(() => {
    if (before.current === view) return;
    const was = before.current;
    before.current = view;
    const end = Math.max(0, ...scene.map(({ at }) => at));
    hear(changes(was, view, end));
  }, [view, scene]);
}

/**
 * The saloon's piano, now and then, while `open`: into the music, so the
 * Music switch and the volume both hold it. It stops at once when the game
 * is over, for the tune of the side that won.
 */
export function usePiano(open: boolean) {
  useEffect(() => {
    if (!open) return;
    const pianist = new Pianist({
      random: Math.random,
      play: (tune) => {
        const engine = soundEngine();
        const { muted, music } = engine.settings();
        const mixer = mixerFor(engine, 'music');
        const chosen = TUNES[tune];
        if (mixer === null || muted || !music || chosen === undefined) return null;
        return playTune(chosen, mixer, mixer.context.currentTime + 0.05);
      },
    });
    pianist.start();
    return () => pianist.stop();
  }, [open]);
}

/** The cards that are new in your hand, by where they came from. */
export const useDealtSound = (from: Readonly<Record<CardId, Spot>>) =>
  useHeard(from, dealing);
