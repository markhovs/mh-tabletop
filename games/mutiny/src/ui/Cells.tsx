import { cellArt } from '../art';
import { things } from '../content/words';
import s from './cells.module.css';

/** How many cells someone has. */
export const Cells = ({ count }: { count: number }) => (
  <span role="img" aria-label={things.cells(count)} className={s.cells}>
    <img src={cellArt} alt="" draggable={false} />
    <span>{count}</span>
  </span>
);
