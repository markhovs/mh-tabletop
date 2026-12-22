import type { PlayerId } from '@mh-tabletop/platform';
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';

import type { TempleView } from '../types';
import { advance, idle, receive, type Staging, seen } from './staging';

interface Playing {
  staging: Staging;
  receive(view: TempleView): void;
  /** The step called `id` was played. */
  finish(id: string): void;
  /** Whose door you are about to choose, where a player is tapped first. */
  picked: PlayerId | null;
  pick(player: PlayerId | null): void;
  /** Whether doors are large enough here to be tapped where they stand. */
  direct: boolean;
  setDirect(direct: boolean): void;
}

const PlayingContext = createContext<Playing>({
  staging: idle,
  receive: () => {},
  finish: () => {},
  picked: null,
  pick: () => {},
  direct: true,
  setDirect: () => {},
});

/** Holds what is being played: the hall, everyone's doors and your own take part in it. */
export function PlayingProvider({ children }: { children: ReactNode }) {
  const [staging, setStaging] = useState(idle);
  const [picked, pick] = useState<PlayerId | null>(null);
  const [direct, setDirect] = useState(true);
  const take = useCallback(
    (view: TempleView) => setStaging((now) => receive(now, view)),
    [],
  );
  const finish = useCallback(
    (id: string) => setStaging((now) => (now.steps[0]?.id === id ? advance(now) : now)),
    [],
  );
  const playing = useMemo(
    () => ({ staging, receive: take, finish, picked, pick, direct, setDirect }),
    [staging, take, finish, picked, direct],
  );
  return <PlayingContext value={playing}>{children}</PlayingContext>;
}

/** The table as it looks now, while `view` may already be further. */
export function usePlaying(view: TempleView) {
  const { staging, ...playing } = use(PlayingContext);
  const now = seen(staging, view);
  const step = staging.steps[0] ?? null;
  // Before a view is received, nobody knows yet what it brings.
  return { ...playing, now, step, still: step === null && staging.latest === view };
}

/** Passes on every new view, before it is drawn. */
export function useReceived(view: TempleView, take: Playing['receive']) {
  useLayoutEffect(() => take(view), [view, take]);
}
