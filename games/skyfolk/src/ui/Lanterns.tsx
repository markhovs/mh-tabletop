import { cx } from '@mh-tabletop/ui';

import s from './lanterns.module.css';

/** Up the left edge, and then up the right one, in parts of the cloth. */
const placesFor = (goal: number) => {
  const half = Math.ceil(goal / 2);
  return Array.from({ length: goal }, (_, i) => ({
    left: i < half ? '9%' : '91%',
    top: `${72 - (i % half) * (70 / half)}%`,
  }));
};

/** A lantern on the edge of a flag for each point that wins the game. */
export const Lanterns = ({ lit, goal }: { lit: number; goal: number }) => (
  <span aria-hidden="true">
    {placesFor(goal).map((place, i) => (
      <i
        key={`${place.left} ${place.top}`}
        style={place}
        className={cx(s.lantern, i < lit && s.lit)}
      />
    ))}
  </span>
);
