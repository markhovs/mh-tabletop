import { useEffect, useSyncExternalStore } from 'react';

import { createSoundEngine, type SoundEngine } from './engine';
import { DEFAULT_SOUND, type SoundSettings } from './settings';

let shared: SoundEngine | null = null;

/** The page's one sound engine, made when first asked for. */
export function soundEngine(): SoundEngine {
  shared ??= createSoundEngine();
  return shared;
}

/** The sound settings as they are now, and a way to change them. */
export function useSound(): {
  settings: SoundSettings;
  change(settings: Partial<SoundSettings>): void;
} {
  const engine = soundEngine();
  const settings = useSyncExternalStore(
    engine.subscribe,
    engine.settings,
    () => DEFAULT_SOUND,
  );
  return { settings, change: engine.change };
}

/**
 * Lets sound start with the first tap or key anywhere on the page, as browsers
 * ask. A mouse counts as it goes down, a finger only as it lifts.
 */
export function useSoundUnlock(): void {
  useEffect(() => {
    const unlock = () => soundEngine().unlock();
    const options = { capture: true, passive: true };
    const events = ['pointerdown', 'pointerup', 'keydown'] as const;
    for (const event of events) window.addEventListener(event, unlock, options);
    return () => {
      for (const event of events) window.removeEventListener(event, unlock, options);
    };
  }, []);
}
