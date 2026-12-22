import { type SoundEngine, soundEngine } from '@mh-tabletop/ui';
import { useEffect } from 'react';

import { soundFiles } from './files';
import { perform, type SoundName } from './recipes';
import type { Mixer } from './take';

/** Where to play into `bus`, while there is sound: none before the first tap, or while the tab is hidden. */
function mixerFor(engine: SoundEngine, bus: 'effects' | 'music'): Mixer | null {
  const { context } = engine;
  const out = engine[bus];
  if (context === null || out === null || context.state !== 'running') return null;
  return { context, out, file: (name) => engine.buffer(soundFiles[name]) };
}

/** Plays a sound now, or in `delay` ms, if there is sound. */
export function hear(name: SoundName, delay = 0) {
  const mixer = mixerFor(soundEngine(), 'effects');
  if (mixer !== null)
    perform(name, mixer, mixer.context.currentTime + 0.02 + delay / 1000);
}

/** Fetches the recordings once the table is there, so they are ready by the first tap. */
export function useSoundFiles() {
  useEffect(() => soundEngine().want(Object.values(soundFiles)), []);
}

/** How often the mood is thought about, in ms. */
const BEAT = 420;

/**
 * The hall itself: the torches that still burn crackle, and now and then
 * something calls or stirs. It goes with the music, so the Music switch holds it.
 */
export function useMood(torches: number) {
  useEffect(() => {
    if (torches === 0) return;
    const timer = setInterval(() => {
      const engine = soundEngine();
      const { muted, music } = engine.settings();
      const mixer = mixerFor(engine, 'music');
      if (mixer === null || muted || !music) return;
      const now = mixer.context.currentTime + 0.05;
      for (let i = 0; i < torches; i++) {
        if (Math.random() < 0.55) perform('crackle', mixer, now + Math.random() * 0.4);
      }
      if (Math.random() < 0.03) perform('owls', mixer, now);
      if (Math.random() < 0.05) perform('deep', mixer, now);
    }, BEAT);
    return () => clearInterval(timer);
  }, [torches]);
}
