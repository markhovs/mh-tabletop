import { whoPlayed } from '@mh-tabletop/platform';
import { cx, type ResultProps } from '@mh-tabletop/ui';

import { endings } from '../content/words';
import type { TempleView } from '../types';
import { Cast } from './Cast';
import s from './result.module.css';

/** Who won and why, and who everyone was. */
export function Result({ view: { over }, room, you }: ResultProps<TempleView>) {
  if (over === null) return null;
  const people = whoPlayed(room);
  return (
    <div className={s.result}>
      <h2 className={s.title}>{endings.title(over.side)}</h2>
      <p>{endings.why[over.why]}</p>
      <Cast
        over={over}
        people={people}
        you={you}
        className={cx(s.cast, people.length > 6 && s.many)}
      />
    </div>
  );
}
