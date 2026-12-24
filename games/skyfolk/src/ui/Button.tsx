import { cx } from '@mh-tabletop/ui';
import type { ComponentProps } from 'react';

import s from './button.module.css';
import { hear } from './sound/play';

/** A cloth-covered button; `gold` for what comes next. */
export const Button = ({
  gold = false,
  className,
  onClick,
  ...props
}: ComponentProps<'button'> & { gold?: boolean }) => (
  <button
    type="button"
    {...props}
    className={cx(s.button, gold && s.gold, className)}
    onClick={(event) => {
      hear('tap');
      onClick?.(event);
    }}
  />
);

/** A round stone with a sign on it. */
export const Knob = ({ className, onClick, ...props }: ComponentProps<'button'>) => (
  <button
    type="button"
    {...props}
    className={cx(s.knob, className)}
    onClick={(event) => {
      hear('tap');
      onClick?.(event);
    }}
  />
);
