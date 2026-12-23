import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';

import type { Act, MutinyView } from '../types';
import {
  finish,
  idle,
  isOpen,
  land,
  receive,
  type Shown,
  type Staging,
  shownFrom,
} from './staging';

interface Playing {
  staging: Staging;
  receive(view: MutinyView): void;
  /** Another game: what is left of the one before is not played. */
  begin(): void;
  /** The step called `id` was played, or a part of it is on the table already. */
  finish(id: number): void;
  land(id: number, part: keyof Shown): void;
  /** What you are about to do, while you choose to whom. */
  aim: Act | null;
  setAim(act: Act | null): void;
}

const PlayingContext = createContext<Playing>({
  staging: idle,
  receive: () => {},
  begin: () => {},
  finish: () => {},
  land: () => {},
  aim: null,
  setAim: () => {},
});

/** Holds what is being played: the bridge, everyone's crew and your own take part in it. */
export function PlayingProvider({ children }: { children: ReactNode }) {
  const [staging, setStaging] = useState(idle);
  const [aim, setAim] = useState<Act | null>(null);
  const begin = useCallback(() => {
    setStaging(idle);
    setAim(null);
  }, []);
  const take = useCallback(
    (view: MutinyView) => setStaging((now) => receive(now, view)),
    [],
  );
  const end = useCallback((id: number) => setStaging((now) => finish(now, id)), []);
  const put = useCallback(
    (id: number, part: keyof Shown) => setStaging((now) => land(now, id, part)),
    [],
  );
  const playing = useMemo(
    () => ({ staging, receive: take, begin, finish: end, land: put, aim, setAim }),
    [staging, take, begin, end, put, aim],
  );
  return <PlayingContext value={playing}>{children}</PlayingContext>;
}

/** The table as it looks now, while `view` may already be further. */
export function usePlaying(view: MutinyView) {
  const { staging, ...playing } = use(PlayingContext);
  return {
    ...playing,
    now: staging.latest === null ? shownFrom(view) : staging.shown,
    step: staging.steps[0] ?? null,
    /** Whether what leads up to the question was shown, so it can be answered. */
    open: isOpen(staging, view),
  };
}

/** Passes on every new view, before it is drawn. */
export function useReceived(
  view: MutinyView,
  { begin, receive: take }: Pick<Playing, 'begin' | 'receive'>,
) {
  // Every game is played at a table of its own.
  useLayoutEffect(begin, [begin]);
  useLayoutEffect(() => take(view), [view, take]);
}
