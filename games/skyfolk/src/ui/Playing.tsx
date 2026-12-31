import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';

import { none } from '../goods';
import type { Good, Goods, SkyfolkView, Wonder } from '../types';
import type { Flare } from './flare';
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
import type { Tool } from './turns';
import type { Sight, World } from './world/world';

/** A panel that you opened. */
export type Panel =
  /** `want` is what a trade begins with. */
  | { kind: 'trade'; want: Goods }
  | { kind: 'cards' }
  /** With the one first that was tapped. */
  | { kind: 'wonders'; first: Wonder | null }
  | { kind: 'pick'; card: 'windfall' | 'gathering' }
  | { kind: 'person'; id: string };

/** What you are about to do, which nobody else knows yet. */
export interface Plan {
  /** What you want to build or do. */
  tool: Tool | null;
  /** The airship that you want to move, by where it is. */
  from: number | null;
  /** The place you chose for it, or for what the game asks. */
  chosen: number | null;
  /** What you would give back to the supply, or take from it. */
  giving: Goods;
  panel: Panel | null;
  /** Why something can't be done now. */
  note: string | null;
  /** Whose longest route is shown. */
  route: string | null;
  /** Of several harbours you found, what the one trades that you place now. */
  trades: Good | null | undefined;
  /** Whom you take something from, while you choose what. */
  victim: string | null;
  /** What you want to know more about, on the map. */
  sight: Sight | null;
  /** You look at the island straight from above. */
  above: boolean;
}

export const NO_PLAN: Plan = {
  tool: null,
  from: null,
  chosen: null,
  giving: none(),
  panel: null,
  note: null,
  route: null,
  trades: undefined,
  victim: null,
  sight: null,
  above: false,
};

interface Playing {
  staging: Staging;
  receive(view: SkyfolkView): void;
  /** Another game: what is left of the one before is not played. */
  begin(): void;
  /** The step called `id` was played, or what it changes is on the table already. */
  finish(id: number): void;
  land(id: number, parts: readonly (keyof Shown)[] | null): void;
  plan: Plan;
  change(plan: Partial<Plan>): void;
  /** The flares that burn now. */
  flares: readonly Flare[];
  setFlares(how: (now: readonly Flare[]) => readonly Flare[]): void;
  /** The island, once it is drawn. */
  world: World | null;
  setWorld(world: World | null): void;
}

const nothing = () => {};
const PlayingContext = createContext<Playing>({
  staging: idle,
  receive: nothing,
  begin: nothing,
  finish: nothing,
  land: nothing,
  plan: NO_PLAN,
  change: nothing,
  flares: [],
  setFlares: nothing,
  world: null,
  setWorld: nothing,
});

/** Holds what is being played and planned: the island, the banners and your hand take part in it. */
export function PlayingProvider({ children }: { children: ReactNode }) {
  const [staging, setStaging] = useState(idle);
  const [plan, setPlan] = useState(NO_PLAN);
  const [world, setWorld] = useState<World | null>(null);
  const [flares, setFlares] = useState<readonly Flare[]>([]);
  const begin = useCallback(() => {
    setStaging(idle);
    setPlan(NO_PLAN);
  }, []);
  const take = useCallback(
    (view: SkyfolkView) => setStaging((now) => receive(now, view)),
    [],
  );
  const end = useCallback((id: number) => setStaging((now) => finish(now, id)), []);
  const put = useCallback<Playing['land']>(
    (id, parts) => setStaging((now) => land(now, id, parts)),
    [],
  );
  const change = useCallback(
    (by: Partial<Plan>) => setPlan((now) => ({ ...now, ...by })),
    [],
  );
  const playing = useMemo(
    () => ({
      staging,
      receive: take,
      begin,
      finish: end,
      land: put,
      plan,
      change,
      flares,
      setFlares,
      world,
      setWorld,
    }),
    [staging, take, begin, end, put, plan, change, flares, world],
  );
  return <PlayingContext value={playing}>{children}</PlayingContext>;
}

/** The table as it looks now, while `view` may already be further. */
export function usePlaying(view: SkyfolkView) {
  const { staging, ...playing } = use(PlayingContext);
  const open = isOpen(staging, view);
  return {
    ...playing,
    now: staging.shown ?? shownFrom(view),
    step: staging.steps[0] ?? null,
    open,
    /** Who won, once everyone may know. */
    winner: open && view.step.kind === 'over' ? view.step.winner : null,
  };
}

/** Passes on every new view, before it is drawn. */
export function useReceived(
  view: SkyfolkView,
  { begin, receive: take }: Pick<Playing, 'begin' | 'receive'>,
) {
  // Every game is played at a table of its own.
  useLayoutEffect(begin, [begin]);
  useLayoutEffect(() => take(view), [view, take]);
}
