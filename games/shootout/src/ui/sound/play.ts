import type { PlayerId } from '@mh-tabletop/platform';
import { soundEngine } from '@mh-tabletop/ui';
import { useEffect, useRef } from 'react';

import type { CardId } from '../../types';
import { posterOf, sceneBox } from '../places';
import type { Cue, Spot } from '../script';
import { soundFiles } from './files';
import { perform } from './recipes';
import { type Note, score } from './score';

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

/** Plays `notes` from now on, if there is sound: none before the first tap, or while the tab is hidden. */
export function hear(notes: readonly Note[]) {
  const engine = soundEngine();
  const { context, effects } = engine;
  if (context === null || effects === null || context.state !== 'running') return;
  const mixer = {
    context,
    out: effects,
    file: (name: keyof typeof soundFiles) => engine.buffer(soundFiles[name]),
  };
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

/** The cards that are new in your hand, by where they came from. */
export const useDealtSound = (from: Readonly<Record<CardId, Spot>>) =>
  useHeard(from, dealing);
