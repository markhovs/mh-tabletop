import { cx } from '@mh-tabletop/ui';
import type { CSSProperties } from 'react';

import { portraits } from '../art';
import { crew } from '../content/crew';
import { things } from '../content/words';
import type { Character } from '../types';
import s from './card.module.css';
import { CrewSymbol } from './Symbol';

/** The back of every card: the station's emblem. */
const Back = () => (
  <svg viewBox="0 0 75 100" aria-hidden="true">
    <g fill="none" stroke="#6d80c4" strokeWidth="1.5">
      <circle cx="37.5" cy="50" r="24" />
      <circle cx="37.5" cy="50" r="15" stroke="#ffb27a" />
      <path d="M37.5 26v9M37.5 65v9M13.5 50h9M52.5 50h9M20.5 33l6.4 6.4M48.1 60.6l6.4 6.4M54.5 33l-6.4 6.4M26.9 60.6l-6.4 6.4" />
      <path d="M8 20V9h11M56 9h11v11M67 80v11H56M19 91H8V80" stroke="#46558c" />
    </g>
    <path d="M31 53a7 7 0 1 0 13-6 17 4 -25 0 1-13 6Z" fill="#ffb27a" />
  </svg>
);

/** A crew member's card, as wide as its place: face up as `who`, or its back. */
export function CrewCard({
  who,
  lost = false,
  full = false,
  className,
}: {
  who: Character | null;
  /** Out of the game: grey and crossed out. */
  lost?: boolean;
  /** With what they do and stop. */
  full?: boolean;
  className?: string | undefined;
}) {
  if (who === null) {
    return (
      <span
        role="img"
        aria-label={things.hidden}
        className={cx(s.card, s.back, className)}
      >
        <span className={s.face}>
          <Back />
        </span>
      </span>
    );
  }
  const { name, colour, does, stops } = crew[who];
  return (
    <span
      role="img"
      aria-label={lost ? things.lost(who) : name}
      data-crew={who}
      className={cx(s.card, full && s.full, lost && s.lost, className)}
      style={{ '--c': colour } as CSSProperties}
    >
      <span className={s.face}>
        <img src={portraits[who]} alt="" draggable={false} />
      </span>
      <span className={s.symbol}>
        <CrewSymbol who={who} />
      </span>
      <strong>{name}</strong>
      {full ? (
        <span className={s.text}>
          {[does, stops].filter(Boolean).map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      ) : null}
    </span>
  );
}
