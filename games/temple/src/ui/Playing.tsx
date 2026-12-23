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
import { advance, idle, isStill, receive, type Staging, seen } from './staging';

interface Playing {
  staging: Staging;
  receive(view: TempleView): void;
  /** Another game: what is left of the one before is not played. */
  begin(): void;
  /** The step called `id` was played. */
  finish(id: string): void;
  /** Whose door you are about to choose, where a player is tapped first. */
  picked: PlayerId | null;
  pick(player: PlayerId | null): void;
  /** Whether doors are large enough here to be tapped where they stand. */
  direct: boolean;
  setDirect(direct: boolean): void;
  /** Whether you are still looking at what you have, in front of everything else. */
  covered: boolean;
  setCovered(covered: boolean): void;
}

const PlayingContext = createContext<Playing>({
  staging: idle,
  receive: () => {},
  begin: () => {},
  finish: () => {},
  picked: null,
  pick: () => {},
  direct: true,
  setDirect: () => {},
  covered: false,
  setCovered: () => {},
});

/** Holds what is being played: the hall, everyone's doors and your own take part in it. */
export function PlayingProvider({ children }: { children: ReactNode }) {
  const [staging, setStaging] = useState(idle);
  const [picked, pick] = useState<PlayerId | null>(null);
  const [direct, setDirect] = useState(true);
  const [covered, setCovered] = useState(false);
  const begin = useCallback(() => {
    setStaging(idle);
    pick(null);
    setCovered(false);
  }, []);
  const take = useCallback(
    (view: TempleView) => setStaging((now) => receive(now, view)),
    [],
  );
  const finish = useCallback(
    (id: string) => setStaging((now) => (now.steps[0]?.id === id ? advance(now) : now)),
    [],
  );
  const playing = useMemo(
    () => ({
      staging,
      receive: take,
      begin,
      finish,
      picked,
      pick,
      direct,
      setDirect,
      covered,
      setCovered,
    }),
    [staging, take, begin, finish, picked, direct, covered],
  );
  return <PlayingContext value={playing}>{children}</PlayingContext>;
}

/** The table as it looks now, while `view` may already be further. */
export function usePlaying(view: TempleView) {
  const { staging, ...playing } = use(PlayingContext);
  const now = seen(staging, view);
  const step = staging.steps[0] ?? null;
  // Before a view is received, nobody knows yet what it brings.
  return { ...playing, now, step, still: isStill(staging, view) };
}

/** Passes on every new view, before it is drawn. */
export function useReceived(
  view: TempleView,
  { begin, receive: take }: Pick<Playing, 'begin' | 'receive'>,
) {
  // Every game is played at a table of its own.
  useLayoutEffect(begin, [begin]);
  useLayoutEffect(() => take(view), [view, take]);
}
