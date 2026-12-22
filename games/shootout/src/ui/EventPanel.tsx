import { events } from '../content/events';
import { words } from '../content/table';
import type { ShootoutView } from '../types';
import s from './events.module.css';
import { FullHandbill, Handbill } from './Handbill';

/** The event in force to read, and the one that comes next. */
export function EventPanel({
  events: { now, next, left },
}: {
  events: NonNullable<ShootoutView['events']>;
}) {
  return (
    <div className={s.panel}>
      {now === null ? (
        <p>{words.firstEvent}</p>
      ) : (
        <div className={s.big}>
          <FullHandbill event={now} />
        </div>
      )}
      {next === null ? (
        <p className={s.after}>{words.lastEvent}</p>
      ) : (
        <>
          {now === null ? null : <h3>{words.next}</h3>}
          <div className={s.row}>
            <Handbill event={next} />
            <p>
              <b>{events[next].name}.</b> {events[next].text}
            </p>
          </div>
          <p className={s.after}>{words.moreEvents(left - 1)}</p>
        </>
      )}
    </div>
  );
}
