import { useReducedMotionSafe } from '@mh-tabletop/ui';
import { useRef, useState } from 'react';

import type { EventId } from '../types';
import s from './events.module.css';
import { FullHandbill } from './Handbill';
import { elementAt, sceneBox } from './places';
import { ARRIVAL_TIME } from './script';
import { useOnce } from './use-once';

/** Where the middle of a new event is held up, down the scene. */
const HELD_AT = 0.46;

/** A new event: turned up in the middle for everyone to read, then laid in its place. */
export function Arrival({ event, at }: { event: EventId; at: number }) {
  const calm = useReducedMotionSafe();
  const card = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  useOnce(
    () => {
      const box = sceneBox()?.getBoundingClientRect();
      const place = elementAt('event', null, null)?.getBoundingClientRect();
      if (card.current === null || box === undefined || place === undefined) return null;
      const { offsetWidth: width, offsetHeight: height } = card.current;
      const to = (x: number, y: number, scale: number, turned: number) =>
        `translate(${x - width / 2}px, ${y - height / 2}px) scale(${scale}) rotateY(${turned}deg)`;
      const lying = [
        place.left - box.left + place.width / 2,
        place.top - box.top + place.height / 2,
        place.width / width,
      ] as const;
      const held = {
        transform: to(box.width / 2, box.height * HELD_AT, 1, 0),
        opacity: 1,
      };
      const moving: Keyframe[] = [
        {
          transform: to(...lying, 90),
          opacity: 0,
          easing: 'cubic-bezier(.2, .8, .3, 1.1)',
        },
        { ...held, offset: 0.14 },
        { ...held, offset: 0.84, easing: 'cubic-bezier(.6, 0, .8, .4)' },
        { transform: to(...lying, 0), opacity: 1, offset: 0.97 },
        { transform: to(...lying, 0), opacity: 0 },
      ];
      return card.current.animate(calm ? [{ ...held }, { ...held }] : moving, {
        duration: ARRIVAL_TIME,
        delay: at,
        fill: calm ? 'forwards' : 'both',
      });
    },
    () => setOver(true),
  );
  if (over) return null;
  return (
    <div data-arrival className={s.arrival}>
      <div
        className={s.shade}
        style={{ animationDuration: `${ARRIVAL_TIME}ms`, animationDelay: `${at}ms` }}
      />
      <div ref={card} className={s.flying}>
        <FullHandbill event={event} />
      </div>
    </div>
  );
}
