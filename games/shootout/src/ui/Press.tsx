import type { ComponentProps } from 'react';

import s from './press.module.css';

/** The saloon's red button. */
export const Press = (props: Omit<ComponentProps<'button'>, 'type' | 'className'>) => (
  <button type="button" className={s.press} {...props} />
);
