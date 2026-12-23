import type { StageSize } from '@mh-tabletop/ui';

import { hall } from '../art';
import { ROUNDS } from '../content/setup';
import type { TempleView } from '../types';
import { cx } from './cx';
import { Torch } from './Drawn';
import s from './hall.module.css';
import type { Places } from './layout';

/** How dark it is in each round, from 0 to 1. */
const NIGHT = [0.34, 0.45, 0.56, 0.66] as const;

/** The owl's eyes: they open as rounds pass and fires are found. */
const awake = ({ round, found }: TempleView) =>
  Math.min(1, 0.1 + (round - 1) * 0.16 + found.fire * 0.42);

const pictureFor = ({ width, height }: StageSize) =>
  width > height ? hall.wide : width < 640 ? hall.tall : hall.tablet;

/** The hall with its torches, the owl's eyes, moonlight and mist. Nothing in it is to be read. */
export function Hall({
  view,
  lit,
  stage,
  places: { ring, torches, torch },
}: {
  view: TempleView;
  /** How many torches burn. */
  lit: number;
  stage: StageSize;
  places: Places;
}) {
  const night = NIGHT[view.round - 1] ?? NIGHT[0];
  return (
    <div aria-hidden="true" className={s.hall}>
      <img src={pictureFor(stage)} alt="" draggable={false} className={s.picture} />
      <div
        className={s.night}
        style={{
          background: `linear-gradient(rgb(4 10 18 / ${night}), rgb(3 7 14 / ${night + 0.14}))`,
        }}
      />
      {ring === null
        ? null
        : [-1, 1].map((side) => (
            <i
              key={side}
              data-ambient
              className={s.eye}
              style={{
                left: ring.x + side * ring.r * 0.307,
                top: ring.y - ring.r * 1.053,
                width: ring.r * 0.24,
                opacity: awake(view),
              }}
            />
          ))}
      <div className={s.moon} data-ambient />
      <div className={s.mist} data-ambient />
      <div className={cx(s.mist, s.far)} data-ambient />
      <div className={s.gloom} />
      {torches.map(({ x, y }, i) => {
        const burns = i >= ROUNDS.length - lit;
        return (
          <div
            key={`${x}:${y}`}
            className={s.torch}
            style={{ left: x, top: y, width: torch }}
          >
            <i className={cx(s.glow, !burns && s.out)} data-ambient />
            <Torch lit={burns} />
          </div>
        );
      })}
    </div>
  );
}
