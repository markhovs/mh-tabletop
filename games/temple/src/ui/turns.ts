import type { PlayerId } from '@mh-tabletop/platform';

import type { TempleView } from '../types';

export const isYours = ({ phase, key, you }: TempleView) =>
  phase === 'opening' && you !== null && key === you;

/** Whether you may open one of `of`'s chambers now. */
export const opensFor = (view: TempleView, of: PlayerId) =>
  isYours(view) && of !== view.you && (view.doors[of]?.includes(null) ?? false);

/** Whether you still have to look at what you have. */
export const mustLook = ({ phase, you, ready }: TempleView) =>
  phase === 'looking' && you !== null && !ready.includes(you);
