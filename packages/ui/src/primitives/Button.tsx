import type { HTMLMotionProps } from 'motion/react';
import * as m from 'motion/react-m';
import type { ReactNode } from 'react';

import { SPRING, useReducedMotionSafe } from './motion';

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  children?: ReactNode;
  variant?: 'primary' | 'quiet';
  /** Waiting for an answer: shows it and ignores further presses. */
  pending?: boolean;
}

/** A brass button that presses down, or a quiet one for secondary actions. */
export function Button({
  variant = 'primary',
  pending = false,
  disabled,
  onClick,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const calm = useReducedMotionSafe();
  return (
    <m.button
      type="button"
      aria-busy={pending || undefined}
      disabled={disabled}
      {...(calm || pending || disabled ? {} : { whileTap: { y: 2, scale: 0.98 } })}
      transition={SPRING}
      onClick={(event) => {
        if (!pending) onClick?.(event);
      }}
      className={[
        'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-4',
        'font-semibold outline-none focus-visible:ring-4 focus-visible:ring-accent/60',
        'disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary'
          ? 'bg-[linear-gradient(color-mix(in_srgb,var(--og-accent)_80%,white),var(--og-accent))] text-[#2a1a05] shadow-[0_4px_0_color-mix(in_srgb,var(--og-accent)_60%,black),0_8px_18px_rgb(0_0_0/0.35)]'
          : 'border border-ink/25 bg-black/20 text-ink',
        pending ? 'cursor-progress opacity-80' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
      {pending ? (
        <span
          aria-hidden="true"
          className="size-2 animate-pulse rounded-full bg-current"
        />
      ) : null}
    </m.button>
  );
}
