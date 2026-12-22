import type { ResultProps } from '@mh-tabletop/ui';

import { endings } from '../content/words';
import type { TempleView } from '../types';
import { Cast } from './Cast';
import { cx } from './cx';
import s from './result.module.css';

/** Who won and why, and who everyone was. */
export function Result({ view: { over }, room, you }: ResultProps<TempleView>) {
  if (over === null) return null;
  return (
    <div className={s.result}>
      <h2 className={s.title}>{endings.title(over.side)}</h2>
      <p>{endings.why[over.why]}</p>
      <Cast
        over={over}
        seats={room.seats}
        you={you}
        className={cx(s.cast, room.seats.length > 6 && s.many)}
      />
    </div>
  );
}
