import type { HTMLMotionProps } from 'motion/react';
import * as m from 'motion/react-m';
import type { ReactNode } from 'react';

import { SPRING, useReducedMotionSafe } from './motion';

export interface CardProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  /** What a screen reader says for this card. */
  label: string;
  face: ReactNode;
  back?: ReactNode;
  faceDown?: boolean;
  /** Lifted towards the player, ready to play. */
  selected?: boolean;
  /** How it is turned, in degrees, as in a fanned hand. */
  tilt?: number;
}

/** A playing card with weight: it lifts when chosen and presses when tapped. */
export function Card({
  label,
  face,
  back,
  faceDown = false,
  selected = false,
  tilt = 0,
  className = '',
  ...rest
}: CardProps) {
  const calm = useReducedMotionSafe();
  return (
    <m.button
      type="button"
      aria-label={faceDown ? 'Face-down card' : label}
      aria-pressed={selected}
      initial={false}
      animate={{ y: selected && !calm ? -16 : 0, rotate: tilt }}
      // Motion reads its own reduced-motion setting only once per card.
      transition={calm ? { duration: 0 } : SPRING}
      className={[
        'relative grid h-[calc(var(--og-step)*24)] w-[calc(var(--og-step)*16)] shrink-0 select-none place-items-center rounded-xl',
        'border font-display text-[calc(var(--og-step)*6)] font-extrabold',
        // Pressing dims the card a touch; Motion's tap scale would fight the lift animation.
        'shadow-[0_8px_18px_rgb(0_0_0/0.45)] outline-none transition-[box-shadow,filter] active:brightness-95',
        'focus-visible:ring-4 focus-visible:ring-accent/70',
        // Dimmed by brightness: Motion owns a flying card's opacity, and fanned cards stay solid.
        'disabled:cursor-not-allowed disabled:brightness-[0.78]',
        faceDown
          ? 'border-black/30 bg-card-ink text-card'
          : 'border-[#d9c79e] bg-[linear-gradient(#fbf5e6,#efe3c6)] text-card-ink',
        selected ? 'ring-2 ring-accent' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {faceDown ? (back ?? <span aria-hidden="true">✦</span>) : face}
    </m.button>
  );
}
