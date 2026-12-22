import type { StageSize, TableProps } from '@mh-tabletop/ui';
import type { CSSProperties } from 'react';

import { words } from '../content/words';
import type { Chamber, TempleIntent, TempleView } from '../types';
import { cx } from './cx';
import { Door } from './Door';
import { usePlaying } from './Playing';
import { Key } from './Seat';
import s from './tray.module.css';

const KINDS: readonly Chamber[] = ['gold', 'fire', 'empty'];

/** How wide your own doors are: by the screen's size alone, as they are part of the frame. */
export const ownDoor = ({ width, unit, piece }: StageSize) =>
  Math.round(
    piece < 1 ? 32 : width < 640 ? Math.min(58, (width - 90) / 5 - 6) : unit * 3.6,
  );

/** Your chambers, and what you know of them. */
export function Tray({ view, you, stage }: TableProps<TempleView, TempleIntent>) {
  const { now, step } = usePlaying(view);
  const doors = you === null ? undefined : now.doors[you];
  if (you === null || doors === undefined || now.holds === null) return null;
  const { holds } = now;
  return (
    <div
      data-place="yours"
      className={s.tray}
      style={{ '--dw': `${ownDoor(stage)}px` } as CSSProperties}
    >
      <p className={cx(s.have, stage.piece < 1 && s.short)}>
        <span>{words.youHave}</span>
        {KINDS.map((what) => (
          <span key={what} className={s.kind}>
            <i className={cx(s.dot, s[what])} />
            <span>{`${holds[what]} ${words.have[what]}`}</span>
          </span>
        ))}
      </p>
      <div className={s.doors}>
        {doors.map((found, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a door is known by its place
          <Door key={i} found={found} spot={`${you}:${i}`} />
        ))}
        {now.key === you ? (
          <span className={s.key}>
            <Key hidden={step?.act.do === 'open'} />
          </span>
        ) : null}
      </div>
    </div>
  );
}
