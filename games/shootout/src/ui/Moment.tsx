import type { PlayerId } from '@mh-tabletop/platform';
import { useLayoutEffect, useRef, useState } from 'react';

import { Marks } from './Marks';
import { perform, type Stage } from './moments';
import { sceneBox } from './places';
import type { Performed } from './script';

/** How a phone in your hand buzzes, in ms: on, off, on. */
function felt(act: Performed, you: PlayerId | null): number[] | null {
  if (you === null) return null;
  if (act.do === 'shoot' && act.at === you) return [30, 40, 30];
  return act.do === 'hit' && act.who === you ? [140] : null;
}

/** Something that happens to people, played once. */
export function Moment({
  act,
  at,
  you,
  turn,
}: {
  act: Performed;
  /** When it begins, in ms. */
  at: number;
  you: PlayerId | null;
  turn: number;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  useLayoutEffect(() => {
    const box = sceneBox()?.getBoundingClientRect();
    if (box === undefined) return;
    const playing: Animation[] = [];
    const stage: Stage = {
      marks: (name) => [
        ...(root.current?.querySelectorAll(`[data-mark="${name}"]`) ?? []),
      ],
      box,
      you,
      turn,
      play(element, frames, duration, { delay = 0, ...more } = {}) {
        if (element == null) return;
        playing.push(element.animate(frames, { duration, delay: at + delay, ...more }));
      },
    };
    perform(act, stage);
    const buzz = felt(act, you);
    const buzzing = setTimeout(() => {
      if (buzz !== null) navigator.vibrate?.(buzz);
    }, at);
    let gone = false;
    Promise.allSettled(playing.map((animation) => animation.finished)).then(() => {
      if (!gone) setOver(true);
    });
    return () => {
      gone = true;
      clearTimeout(buzzing);
      for (const animation of playing) animation.cancel();
    };
  }, [act, at, you, turn]);
  if (over) return null;
  return (
    <div ref={root}>
      <Marks act={act} />
    </div>
  );
}
