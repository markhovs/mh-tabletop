import { cx } from '@mh-tabletop/ui';
import { useState } from 'react';

import { events } from '../content/events';
import { suitNames } from '../content/signs';
import { words } from '../content/table';
import type { ShootoutView } from '../types';
import { SuitMark } from './Drawn';
import s from './events.module.css';
import { titleSize } from './fit';
import { Handbill } from './Handbill';
import type { Box, Places } from './layout';

const at = ({ x, y, width, height }: Box) => ({ left: x, top: y, width, height });

/** The event in force on the table, under a sign with its name; the next one peeks out. */
export function EventBoard({
  events: { now, next, suit },
  board: { event, sign, line },
  onRead,
}: {
  events: NonNullable<ShootoutView['events']>;
  board: NonNullable<Places['board']>;
  onRead(): void;
}) {
  // Which was in force when the table was first seen.
  const [first] = useState(now);
  const shown = now ?? next;
  if (shown === null) return null;
  const { name, deck, last, line: does } = events[shown];
  const label = now === null ? words.nextRound(name) : name;
  const named = now === 'handcuffs' ? suit : null;
  // The suit that was named stands beside the name, about as wide as two letters.
  const room = (sign.width - 10) * (named === null ? 1 : 0.8);
  // As high as the sign lets one line be, or two with the second somewhat smaller.
  const most = Math.min(
    Math.max(15, event.height * 0.165),
    (sign.height - 6) / (line ? 2.1 : 1.2),
  );
  const plain = titleSize(label, { room, most });
  // A name too long for its sign goes on two lines, in place of what the event does.
  const stacked = plain < 11;
  const size = stacked
    ? titleSize(label, { room, most, stacked: line ? 13 : 11 })
    : plain;
  const small = Math.min(
    19,
    event.height * 0.125,
    (sign.width - 12) / (does.length * 0.455),
  );
  return (
    <section aria-label={words.event}>
      <button type="button" className={s.board} style={at(sign)} onClick={onRead}>
        {event.width === 0 ? null : (
          <span
            data-board="the event"
            data-spot="event"
            className={s.pile}
            style={at({ ...event, x: event.x - sign.x, y: event.y - sign.y })}
          >
            {now !== null && next !== null ? (
              <Handbill event={next} look="under" />
            ) : null}
            <Handbill event={shown} {...(now === null && { look: 'waits' })} />
          </span>
        )}
        <span
          data-board="the sign"
          {...(event.width === 0 && { 'data-spot': 'event' })}
          className={cx(
            s.sign,
            s[deck],
            now === null && s.later,
            last && s.last,
            stacked && s.stacked,
          )}
        >
          <b style={{ fontSize: size }}>
            {label}
            {named === null ? null : (
              <i
                role="img"
                aria-label={suitNames[named]}
                className={cx(s.named, (named === '♥' || named === '♦') && s.red)}
              >
                <SuitMark suit={named} />
              </i>
            )}
          </b>
          {line && !stacked ? (
            <span style={{ fontSize: Math.max(11.5, small) }}>{does}</span>
          ) : (
            <span className="sr-only">{does}</span>
          )}
        </span>
      </button>
      <p role="status" className="sr-only">
        {/* Only one that arrives: what was there at first is read where it lies. */}
        {now === null || now === first ? null : `${name}. ${does}`}
      </p>
    </section>
  );
}
