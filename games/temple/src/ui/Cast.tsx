import type { RoomView } from '@mh-tabletop/platform';
import { cx } from '@mh-tabletop/ui';

import { portraitOf } from '../art';
import { roles, words } from '../content/words';
import type { TempleView } from '../types';
import s from './cast.module.css';

/** Everyone as who they really were; those who lost stand in the shadow. */
export const Cast = ({
  over: { side, roles: dealt, faces },
  seats,
  you,
  className,
}: {
  over: NonNullable<TempleView['over']>;
  seats: RoomView<unknown>['seats'];
  you: string | null;
  className?: string | undefined;
}) => (
  <ul aria-label={words.whoWasWho} className={cx(s.cast, className)}>
    {seats.map(({ id, name }) => {
      const role = dealt[id];
      if (role === undefined) return null;
      return (
        <li key={id} className={cx(s.person, role !== side && s.lost)}>
          <img
            src={portraitOf(role, faces[id] ?? 0)}
            alt={roles[role].name}
            draggable={false}
          />
          <span className={s.name}>{id === you ? words.you : name}</span>
          {role === side ? <span className="sr-only">{words.won}</span> : null}
        </li>
      );
    })}
  </ul>
);
