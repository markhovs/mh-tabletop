import type { ComponentProps } from 'react';

import s from './press.module.css';

/** The saloon's red button; `quiet`, plain wood, for backing out of something. */
export const Press = ({
  quiet = false,
  ...props
}: Omit<ComponentProps<'button'>, 'type' | 'className'> & { quiet?: boolean }) => (
  <button
    type="button"
    className={quiet ? `${s.press} ${s.quiet}` : s.press}
    {...props}
  />
);
