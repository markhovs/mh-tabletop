import { useLayoutEffect, useRef } from 'react';

/** Plays something once, as soon as it is on the page, and tidies up after itself. */
export function useOnce(play: () => Animation | null, done: () => void) {
  const latest = useRef({ play, done });
  useLayoutEffect(() => {
    const animation = latest.current.play();
    if (animation === null) {
      latest.current.done();
      return;
    }
    animation.onfinish = () => latest.current.done();
    return () => {
      animation.onfinish = null;
      animation.cancel();
    };
  }, []);
}
