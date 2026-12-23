import type { CSSProperties, ReactNode } from 'react';

import { crew } from '../content/crew';
import { things } from '../content/words';
import type { Character } from '../types';
import { cx } from './cx';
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
  who,
  disabled = false,
  onClick,
}: {
  children: ReactNode;
  look?: 'plain' | 'red';
  who?: Character;
  disabled?: boolean;
  onClick(): void;
}) {
  return (
    <button
      type="button"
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
      {children}
    </button>
  );
}
