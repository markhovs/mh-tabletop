import type { RoomView } from '@mh-tabletop/platform';
import { Button, type GameUi, Tally } from '@mh-tabletop/ui';

import { CUT_SHORT, namesList } from './platform-log';

/** How the game ended, in a few words. */
export function ending(view: RoomView<unknown>): string {
  if (view.endedBy !== null) return `This game ended ${CUT_SHORT[view.endedBy]}`;
  const winners = (view.result?.winners ?? []).map(
    (id) => view.seats.find((s) => s.id === id)?.name ?? 'Someone',
  );
  return winners.length === 0 ? 'Nobody won' : `${namesList(winners)} won`;
}

/** After the game: the result, who joins the next one, a rematch for the host, and the way out. */
export function Finished({
  view,
  ui,
  send,
  minPlayers,
  onSettings,
  onSit,
  waiting = false,
  connected = true,
}: {
  view: RoomView<unknown>;
  ui: GameUi<unknown, unknown>;
  send(msg: { t: 'rematch' } | { t: 'leave' }): void;
  minPlayers: number;
  /** Opens the settings, for the host to change before the next game. */
  onSettings(): void;
  /** Takes a seat, for a watcher while there is one free. */
  onSit: (() => void) | null;
  /** A rematch was asked for and the room hasn't answered yet. */
  waiting?: boolean;
  /** Whether messages can reach the room right now. */
  connected?: boolean;
}) {
  const host = view.you === view.hostSeatId;
  const { Result, Score } = ui;
  // After the first game, its result already says it all; one cut short has none.
  const scored = view.scores.length >= (view.endedBy === null ? 2 : 1);
  const played = (id: string | null) => id !== null && view.players.includes(id);
  const newcomers = view.seats.filter((s) => !played(s.id) && s.id !== view.you);
  const enough = view.seats.filter((s) => !s.open).length >= minPlayers;
  return (
    <div className="flex flex-col items-center gap-6 p-6 text-center">
      {/* The score sits beside the result where there is room for both, under it where not. */}
      <div className="flex max-w-full flex-wrap items-center justify-center gap-x-8 gap-y-6">
        {view.endedBy === null && Result !== undefined && view.game !== null ? (
          <Result view={view.game} room={view} you={played(view.you) ? view.you : null} />
        ) : (
          <h2 className="font-display text-3xl font-extrabold">{ending(view)}</h2>
        )}
        {!scored ? null : Score !== undefined ? (
          <Score games={view.scores} room={view} you={view.you} />
        ) : (
          <Tally games={view.scores} seats={view.seats} you={view.you} />
        )}
      </div>
      {view.you !== null && !played(view.you) ? (
        <p className="font-semibold">You’re in the next game.</p>
      ) : null}
      {newcomers.length > 0 ? (
        <p className="text-ink-muted">
          {namesList(newcomers.map((s) => s.name))}{' '}
          {newcomers.length === 1 ? 'joins' : 'join'} the next game.
        </p>
      ) : null}
      <div className="flex flex-wrap justify-center gap-3">
        {host ? (
          <Button
            onClick={() => send({ t: 'rematch' })}
            pending={waiting}
            disabled={!connected || !enough}
          >
            Rematch
          </Button>
        ) : (
          <p className="self-center text-ink-muted">The host can start a rematch</p>
        )}
        {host ? (
          <Button variant="quiet" onClick={onSettings}>
            Change settings
          </Button>
        ) : null}
        {onSit !== null ? (
          <Button onClick={onSit} disabled={!connected}>
            Sit down
          </Button>
        ) : null}
        <Button
          variant="quiet"
          onClick={() => send({ t: 'leave' })}
          disabled={!connected}
        >
          Leave
        </Button>
      </div>
      {host && !enough ? (
        <p className="text-sm text-ink-muted">Needs at least {minPlayers} players</p>
      ) : null}
    </div>
  );
}
