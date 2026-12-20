import type { TableProps } from '@mh-tabletop/ui';
import { createContext, type ReactNode, use, useState } from 'react';

import type { Intent, ShootoutView } from '../types';
import { type Focus, live, type Outcome } from './play';

const FocusContext = createContext<{
  focus: Focus | null;
  setFocus(focus: Focus | null): void;
}>({ focus: null, setFocus: () => {} });

/** Holds what you are in the middle of: your hand, the table and the posters all take part. */
export function FocusProvider({ children }: { children: ReactNode }) {
  const [focus, setFocus] = useState<Focus | null>(null);
  return <FocusContext value={{ focus, setFocus }}>{children}</FocusContext>;
}

/** What you are in the middle of, and how to go on from there. */
export function useFocus({
  view,
  send,
  pending,
  connected,
}: Pick<TableProps<ShootoutView, Intent>, 'view' | 'send' | 'pending' | 'connected'>) {
  const { focus, setFocus } = use(FocusContext);
  const busy = pending !== null || !connected;
  const act = (outcome: Outcome) => {
    if ('focus' in outcome) {
      setFocus(outcome.focus);
    } else if (!busy) {
      send(outcome.send);
      setFocus(null);
    }
  };
  return { focus: live(view, focus), setFocus, busy, act };
}
