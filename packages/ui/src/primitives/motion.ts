import { useSyncExternalStore } from 'react';

/** Quick and settled: cards lifting, buttons pressing. */
export const SPRING = { type: 'spring', stiffness: 520, damping: 34, mass: 0.8 } as const;

/** Slower and softer: cards travelling across the table. */
export const GLIDE = { type: 'spring', stiffness: 260, damping: 28 } as const;

/** For anything that only fades. */
export const FADE = { duration: 0.18 } as const;

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void): () => void {
  const media = matchMedia(QUERY);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

/** True when the player asked for less motion; always the current setting. */
export function useReducedMotionSafe(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => matchMedia(QUERY).matches,
    () => false,
  );
}
