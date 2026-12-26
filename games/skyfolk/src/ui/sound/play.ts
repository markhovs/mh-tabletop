import { type SoundEngine, soundEngine } from '@mh-tabletop/ui';
import { useEffect } from 'react';

import type { SideId } from '../../content/people';
import { soundFiles } from './files';
import {
  perform,
  performFlare,
  performPoint,
  type SoundMixer,
  type SoundName,
} from './recipes';
import { startWind } from './wind';

/** Whether sound can be heard now: not before the first tap, nor while the tab is hidden. */
const isRunning = ({ context }: SoundEngine) => context?.state === 'running';

/** Plays something in `delay` ms, if there is sound. */
function play(what: (mixer: SoundMixer, at: number) => void, delay: number) {
  const engine = soundEngine();
  const { context, effects: out } = engine;
  if (context === null || out === null || !isRunning(engine)) return;
  what(
    { context, out, file: (file) => engine.buffer(soundFiles[file]) },
    context.currentTime + 0.02 + delay / 1000,
  );
}

/** Plays a sound now, or in `delay` ms. */
export const hear = (name: SoundName, delay = 0) =>
  play((mixer, at) => perform(name, mixer, at), delay);

/** A bell for someone's points: the more they have, the higher. */
export const hearPoint = (points: number) =>
  play((mixer, at) => performPoint(points, mixer, at), 0);

/** Someone's flare: each side has bells of its own. */
export const hearFlare = (side: SideId) =>
  play((mixer, at) => performFlare(side, mixer, at), 0);

/** Fetches the recordings once the table is there, so they are ready by the first tap. */
export function useSoundFiles() {
  useEffect(() => soundEngine().want(Object.values(soundFiles)), []);
}

/** The wind around the island, for as long as the table is there. It goes with the music. */
export function useWind() {
  useEffect(() => {
    const engine = soundEngine();
    let stop: (() => void) | null = null;
    const begin = () => {
      const { context, music } = engine;
      if (stop === null && context !== null && music !== null)
        stop = startWind(context, music);
    };
    begin();
    const leave = engine.subscribe(begin);
    return () => {
      leave();
      stop?.();
    };
  }, []);
}
