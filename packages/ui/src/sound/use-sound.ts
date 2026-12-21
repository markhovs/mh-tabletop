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

/** Lets sound start with the first tap or key anywhere on the page, as browsers ask. */
export function useSoundUnlock(): void {
  useEffect(() => {
    const unlock = () => soundEngine().unlock();
    const options = { capture: true, passive: true };
    window.addEventListener('pointerdown', unlock, options);
    window.addEventListener('keydown', unlock, options);
    return () => {
      window.removeEventListener('pointerdown', unlock, options);
      window.removeEventListener('keydown', unlock, options);
    };
  }, []);
}
