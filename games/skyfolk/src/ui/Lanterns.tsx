import { cx } from '@mh-tabletop/ui';

import { TO_WIN } from '../content';
import s from './lanterns.module.css';

const HALF = TO_WIN / 2;
/** Up the left edge, and then up the right one, in parts of the cloth. */
const PLACES = Array.from({ length: TO_WIN }, (_, i) => ({
  left: i < HALF ? '9%' : '91%',
  top: `${72 - (i % HALF) * 14}%`,
}));

/** A lantern on the edge of a flag for each point that wins the game. */
export const Lanterns = ({ lit }: { lit: number }) => (
  <span aria-hidden="true">
    {PLACES.map((place, i) => (
      <i
        key={`${place.left} ${place.top}`}
        style={place}
        className={cx(s.lantern, i < lit && s.lit)}
      />
    ))}
  </span>
);
