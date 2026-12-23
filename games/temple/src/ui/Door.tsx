import { cx } from '@mh-tabletop/ui';
import { doorArt } from '../art';
import { chambers, words } from '../content/words';
import type { Chamber } from '../types';
import s from './door.module.css';

const Inside = ({ found }: { found: Chamber | null }) => (
  <span className={s.wall}>
    <span className={s.hole}>
      {found === null ? null : <img src={doorArt[found]} alt="" draggable={false} />}
      <img src={doorArt.slab} alt="" draggable={false} className={s.slab} />
    </span>
    <img src={doorArt.frame} alt="" draggable={false} />
  </span>
);

/** A chamber: closed, or open with what was found in it. */
export function Door({
  found,
  spot,
  closing = false,
  onOpen,
  number = 0,
}: {
  found: Chamber | null;
  /** Where it stands: whose it is, and which one of theirs. */
  spot?: string;
  /** Its slab goes down over what is in it. */
  closing?: boolean;
  onOpen?: (() => void) | undefined;
  number?: number;
}) {
  const look = cx(s.door, found !== null && !closing && s[found], closing && s.closing);
  return onOpen === undefined ? (
    <span
      role="img"
      aria-label={found === null || closing ? words.closed : chambers[found]}
      data-door={spot}
      data-closed={found === null || undefined}
      className={look}
    >
      <Inside found={found} />
    </span>
  ) : (
    <button
      type="button"
      aria-label={words.open(number)}
      data-door={spot}
      data-closed
      className={look}
      onClick={onOpen}
    >
      <Inside found={found} />
    </button>
  );
}

/** The door that is being opened, large, with its wall around it. */
export const BigDoor = ({ found }: { found: Chamber }) => (
  <span className={s.big}>
    <span className={s.bigHole}>
      <img src={doorArt[found]} alt="" draggable={false} />
      <img src={doorArt.slab} alt="" draggable={false} data-slab />
    </span>
    <img src={doorArt.frame} alt="" draggable={false} />
  </span>
);
