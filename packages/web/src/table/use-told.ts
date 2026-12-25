import type { RoomView } from '@mh-tabletop/platform';
import type { LogEntry } from '@mh-tabletop/ui';
import { useEffect, useState } from 'react';

/** What the frame speaks from: whose turn it is, the clock, the log, and that it's over. */
interface News {
  view: RoomView<unknown>;
  log: readonly LogEntry[];
}

interface Told {
  latest: News;
  /** What the stage still plays, first things first, and what was known before each. */
  playing: readonly { id: number; takes: number; before: News }[];
  /** How many moves were played so far. */
  count: number;
}

/**
 * How far behind the room the frame may be, in ms. Many moves come at once to a
 * page that was asleep, and nobody wants to watch them all while the clock runs.
 */
const BEHIND = 20_000;

/**
 * The room as the stage shows it: while a move still plays there, the frame
 * keeps to what was known before it, or it would give away how the move ends.
 * `playTime` says how long the stage plays from one view of a game to the next.
 */
export function useTold(
  view: RoomView<unknown>,
  log: readonly LogEntry[],
  playTime: ((before: unknown, after: unknown) => number) | undefined,
): News {
  const [state, setState] = useState<Told>({
    latest: { view, log },
    playing: [],
    count: 0,
  });
  let told = state;
  if (state.latest.view !== view) {
    const before = state.latest;
    const same = before.view.gameNumber === view.gameNumber;
    const takes =
      same && before.view.game !== null && view.game !== null
        ? (playTime?.(before.view.game, view.game) ?? 0)
        : 0;
    const waits = state.playing.reduce((sum, move) => sum + move.takes, 0);
    told = {
      latest: { view, log },
      playing:
        waits > BEHIND
          ? []
          : [
              ...(same ? state.playing : []),
              ...(takes > 0 ? [{ id: state.count, takes, before }] : []),
            ],
      count: state.count + 1,
    };
    setState(told);
  }
  const [now] = told.playing;
  const id = now?.id;
  const takes = now?.takes;
  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(
      () => setState((s) => ({ ...s, playing: s.playing.filter((p) => p.id !== id) })),
      takes,
    );
    return () => clearTimeout(timer);
  }, [id, takes]);
  return now?.before ?? { view, log };
}
