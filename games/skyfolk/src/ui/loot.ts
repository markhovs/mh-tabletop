/** Whom you take something from, and what, once you have robbed them. */
import type { PlayerId } from '@mh-tabletop/platform';
import type { TableProps } from '@mh-tabletop/ui';

import type { SkyfolkIntent, SkyfolkView } from '../types';
import { usePlaying } from './Playing';
import { isAsked, lootOf } from './turns';

export type Loot = ReturnType<typeof lootOf>[number];

/** Everyone you can take from now; and whoever you chose, or nobody else is there, with what they have. */
export function useLoot({
  view,
  send,
}: Pick<TableProps<SkyfolkView, SkyfolkIntent>, 'view' | 'send'>) {
  const { open, plan, change } = usePlaying(view);
  const { step } = view;
  const from: readonly PlayerId[] =
    open && step.kind === 'steal' && isAsked(view) ? step.from : [];
  const [only] = from;
  const chosen = from.length === 1 ? only : from.find((id) => id === plan.victim);
  const all = chosen === undefined ? [] : lootOf(view, chosen);
  const take = (id: PlayerId, what: Loot) =>
    send({ type: 'steal', from: id, ...(what === 'kite' && { kite: true }) });
  return {
    from,
    /** Someone who has both goods and kites, so you choose. */
    victim: chosen !== undefined && all.length > 1 ? chosen : null,
    all,
    take,
    /** Takes what they have, if there is no more to choose; whoever has nothing can be chosen too. */
    choose(id: PlayerId) {
      const [first = 'good', ...more] = lootOf(view, id);
      if (more.length === 0) take(id, first);
      else change({ victim: id });
    },
  };
}
