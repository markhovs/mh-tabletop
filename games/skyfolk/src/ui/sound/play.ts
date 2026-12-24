import { type SoundEngine, soundEngine } from '@mh-tabletop/ui';
import { useEffect } from 'react';

import { soundFiles } from './files';
import { perform, type SoundName } from './recipes';
import { startWind } from './wind';

/** Whether sound can be heard now: not before the first tap, nor while the tab is hidden. */
const isRunning = ({ context }: SoundEngine) => context?.state === 'running';

/** Plays a sound now, or in `delay` ms, if there is sound. */
export function hear(name: SoundName, delay = 0) {
  const engine = soundEngine();
  const { context, effects: out } = engine;
  if (context === null || out === null || !isRunning(engine)) return;
  perform(
    name,
    { context, out, file: (file) => engine.buffer(soundFiles[file]) },
    context.currentTime + 0.02 + delay / 1000,
  );
}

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
