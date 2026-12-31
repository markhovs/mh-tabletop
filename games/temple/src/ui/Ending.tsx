import type { RoomView } from '@mh-tabletop/platform';
import { whoPlayed } from '@mh-tabletop/platform';
import { cx, type StageSize, useScript } from '@mh-tabletop/ui';
import { type CSSProperties, type RefObject, useRef, useState } from 'react';

import { endings } from '../content/words';
import type { TempleView } from '../types';
import { Cast } from './Cast';
import s from './ending.module.css';
import { portraitWidth } from './layout';
import { hear } from './sound/play';
import { burst } from './sparks';
import { ENDING, endingTime } from './staging';

/** The hall when it is over: gold, fire or darkness, and everyone turns around. */
export function Ending({
  view,
  room,
  you,
  settled,
  stage,
  sparks,
}: {
  view: TempleView;
  room: RoomView<TempleView>;
  you: string | null;
  /** It was over before it came on screen: nothing moves. */
  settled: boolean;
  stage: StageSize;
  sparks: RefObject<HTMLCanvasElement | null>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const { over } = view;
  // Once everyone was seen, the hall is only what the result stands in front of.
  const [told, setTold] = useState(settled);
  useScript(({ at, move, calm }) => {
    if (settled || over === null) return;
    hear(over.side === 'adventurer' ? 'adventurers' : 'guardians');
    at(endingTime(view), () => setTold(true));
    if (calm) return;
    move(root.current, [{ opacity: 0 }, { opacity: 1 }], { duration: ENDING.before });
    for (const [i, person] of [
      ...(root.current?.querySelectorAll('li') ?? []),
    ].entries()) {
      move(
        person,
        [
          { transform: 'perspective(600px) rotateY(90deg)', opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        {
          duration: ENDING.turn,
          delay: ENDING.before + i * ENDING.each,
          fill: 'backwards',
          easing: 'ease-out',
        },
      );
    }
    const { width = 0, height = 0 } = root.current?.getBoundingClientRect() ?? {};
    if (over.why === 'time') return;
    const gold = over.side === 'adventurer';
    for (let i = 1; i <= 9; i++) {
      at(i * 330, () => {
        const from = { x: Math.random() * width, y: gold ? height * 0.3 : height - 60 };
        burst(sparks.current, gold ? 'gold' : 'fire', from, 40);
      });
    }
  });
  if (over === null) return null;
  const { width, height, unit } = stage;
  const people = whoPlayed(room);
  const portrait = Math.min(
    unit * 7.5,
    portraitWidth(people.length, width * 0.94, height - unit * 6.5),
  );
  return (
    <div
      ref={root}
      aria-hidden="true"
      data-ending
      className={cx(s.ending, s[over.why])}
      style={{ '--portrait': `${portrait}px` } as CSSProperties}
    >
      {told ? null : (
        <>
          <h2 className={s.title}>{endings.title(over.side)}</h2>
          <p>{endings.why[over.why]}</p>
          <Cast over={over} people={people} you={you} className={s.cast} />
        </>
      )}
    </div>
  );
}
