import { looks } from '../content/words';
import type { SkyfolkView } from '../types';
import { kiteArt } from './art';
import { usePlaying } from './Playing';
import s from './table.module.css';

/** The kites for villages that have too few, on a map with any. */
export function Spare({ view, place }: { view: SkyfolkView; place: object }) {
  const { spare } = usePlaying(view).now;
  if (spare === undefined) return null;
  return (
    <span
      role="img"
      aria-label={looks.spare(spare)}
      data-spot="spare"
      data-place="spare"
      className={s.spare}
      style={place}
    >
      <img src={kiteArt} alt="" />
      {spare} spare
    </span>
  );
}
