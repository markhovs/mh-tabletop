import { cx } from '@mh-tabletop/ui';
import type { CSSProperties, ReactNode } from 'react';

import { crew } from '../content/crew';
import { things } from '../content/words';
import type { Character } from '../types';
import s from './press.module.css';
import { CrewSymbol } from './Symbol';
import { hear } from './sound/play';

/** The dot on what is true for you: you have this character. */
export const Mine = () => (
  <span role="img" aria-label={things.yours} title={things.yours} className={s.mine} />
);

/** A button of the station; `who` gives it a character's colour and symbol. */
export function Press({
  children,
  look = 'plain',
  label,
  who,
  disabled = false,
  onClick,
}: {
  children: ReactNode;
  look?: 'plain' | 'red';
  /** What it does, where its text alone doesn't say so. */
  label?: string | undefined;
  who?: Character;
  disabled?: boolean;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      className={cx(s.press, look === 'red' && s.red, who !== undefined && s.who)}
      style={
        who === undefined ? undefined : ({ '--c': crew[who].colour } as CSSProperties)
      }
      onClick={() => {
        hear('press');
        onClick();
      }}
    >
      {who === undefined ? null : <CrewSymbol who={who} />}
      {label === undefined ? children : <span className={s.short}>{children}</span>}
    </button>
  );
}
