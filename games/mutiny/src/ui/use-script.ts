import { useReducedMotionSafe } from '@mh-tabletop/ui';
import { useLayoutEffect, useRef } from 'react';

export interface Run {
  /** Whether to do without movement. */
  calm: boolean;
  /** Does something `ms` after the start. */
  at(ms: number, what: () => void): void;
  /** Moves something from now on; at once where there is to be no movement. */
  move(
    element: Element | null | undefined,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
  ): void;
}

/** Plays something from start to end, once, as soon as it is on the page. */
export function useScript(play: (run: Run) => void) {
  const calm = useReducedMotionSafe();
  const latest = useRef({ play, calm });
  useLayoutEffect(() => {
    const { play, calm } = latest.current;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const moving: Animation[] = [];
    play({
      calm,
      at: (ms, what) => timers.push(setTimeout(what, ms)),
      move(element, frames, options) {
        if (element == null) return;
        moving.push(
          element.animate(frames, calm ? { ...options, duration: 1, delay: 0 } : options),
        );
      },
    });
    return () => {
      for (const timer of timers) clearTimeout(timer);
      for (const animation of moving) animation.cancel();
    };
  }, []);
}
