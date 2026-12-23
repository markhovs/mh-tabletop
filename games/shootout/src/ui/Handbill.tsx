import { cx } from '@mh-tabletop/ui';
import { eventArt } from '../art';
import { events } from '../content/events';
import type { EventId } from '../types';
import s from './events.module.css';
import { titleSize } from './fit';

/** An event as it lies on the table: only its picture. */
export const Handbill = ({
  event,
  look,
}: {
  event: EventId;
  look?: 'under' | 'waits';
}) => (
  <span className={cx(s.handbill, s[events[event].deck], look && s[look])}>
    <img src={eventArt[event]} alt="" draggable={false} />
  </span>
);

/** An event in full, to be read. */
export function FullHandbill({ event }: { event: EventId }) {
  const { name, deck, text } = events[event];
  return (
    <div className={cx(s.full, s[deck])}>
      <div className={s.paper}>
        <b style={{ fontSize: `${titleSize(name, { room: 13.2, most: 1.7 })}em` }}>
          {name}
        </b>
        <img src={eventArt[event]} alt="" draggable={false} />
        <p>{text}</p>
      </div>
    </div>
  );
}
