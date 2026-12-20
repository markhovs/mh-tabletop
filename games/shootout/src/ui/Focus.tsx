import type { TableProps } from '@mh-tabletop/ui';
import {
  createContext,
  type ReactNode,
  type RefObject,
  use,
  useRef,
  useState,
} from 'react';

import type { CardId, Intent, ShootoutView } from '../types';
import { heldCard } from './places';
import { type Focus, live, type Outcome } from './play';

/** The card you just played, and where it was when you let go of it. */
interface Leaving {
  card: CardId;
  box: DOMRect;
}

const FocusContext = createContext<{
  focus: Focus | null;
  setFocus(focus: Focus | null): void;
  leaving: RefObject<Leaving | null>;
}>({ focus: null, setFocus: () => {}, leaving: { current: null } });

/** Holds what you are in the middle of: your hand, the table and the posters all take part. */
export function FocusProvider({ children }: { children: ReactNode }) {
  const [focus, setFocus] = useState<Focus | null>(null);
  const leaving = useRef<Leaving | null>(null);
  return <FocusContext value={{ focus, setFocus, leaving }}>{children}</FocusContext>;
}

export const useLeaving = () => use(FocusContext).leaving;

/** What you are in the middle of, and how to go on from there. */
export function useFocus({
  view,
  send,
  pending,
  connected,
}: Pick<TableProps<ShootoutView, Intent>, 'view' | 'send' | 'pending' | 'connected'>) {
  const { focus, setFocus, leaving } = use(FocusContext);
  const busy = pending !== null || !connected;
  const act = (outcome: Outcome) => {
    if ('focus' in outcome) {
      setFocus(outcome.focus);
    } else if (!busy) {
      const { send: move } = outcome;
      const held = 'card' in move ? heldCard(move.card) : null;
      leaving.current =
        held === null || !('card' in move)
          ? null
          : { card: move.card, box: held.getBoundingClientRect() };
      send(move);
      setFocus(null);
    }
  };
  return { focus: live(view, focus), setFocus, busy, act };
}
