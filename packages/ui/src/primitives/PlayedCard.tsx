import * as m from 'motion/react-m';
import type { ReactNode } from 'react';

import { FLIGHT, useReducedMotionSafe } from './motion';

export interface PlayedCardProps {
  /** The card's id. If the same id was just in a `Hand`, the card flies from there; it may be on screen only once. */
  id: string;
  /** What a screen reader says for this card. */
  label: string;
  face: ReactNode;
  /** How it lies, in degrees. */
  tilt?: number;
  /**
   * Where a card that was never in this hand comes from, such as another
   * player's seat: an offset in px from where it ends up. Without it, the card
   * is simply there.
   */
  from?: { x: number; y: number } | undefined;
}

/** A small face-up card lying on the table. */
export function PlayedCard({ id, label, face, tilt = 0, from }: PlayedCardProps) {
  const calm = useReducedMotionSafe();
  return (
    <m.span
      role="img"
      aria-label={label}
      layoutId={id}
      initial={from === undefined ? false : { ...from, scale: 0.6, opacity: 0 }}
      animate={{ x: 0, y: 0, scale: 1, opacity: 1 }}
      transition={calm ? { duration: 0 } : FLIGHT}
      className="grid h-16 w-11 select-none place-items-center rounded-lg border border-[#d9c79e] bg-[linear-gradient(#fbf5e6,#efe3c6)] font-display text-2xl font-extrabold text-card-ink shadow-[0_6px_14px_rgb(0_0_0/0.4)]"
      style={{ rotate: tilt }}
    >
      {face}
    </m.span>
  );
}
