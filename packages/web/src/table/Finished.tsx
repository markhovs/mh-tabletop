import type { RoomView } from '@mh-tabletop/platform';
import { Button, type GameUi } from '@mh-tabletop/ui';

import { namesList } from './platform-log';

/** After the game: the result, a rematch for the host, and the way out. */
export function Finished({
  view,
  ui,
  send,
}: {
  view: RoomView<unknown>;
  ui: GameUi<unknown, unknown>;
  send(msg: { t: 'rematch' } | { t: 'leave' }): void;
}) {
  const host = view.you === view.hostSeatId;
  const winners = (view.result?.winners ?? []).map(
    (id) => view.seats.find((s) => s.id === id)?.name ?? 'Someone',
  );
  const { Result } = ui;
  return (
    <div className="flex flex-col items-center gap-6 p-6 text-center">
      {Result !== undefined && view.game !== null ? (
        <Result view={view.game} room={view} you={view.you} />
      ) : (
        <h2 className="font-display text-3xl font-extrabold">
          {winners.length === 0 ? 'Nobody won' : `${namesList(winners)} won`}
        </h2>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        {host ? (
          <Button onClick={() => send({ t: 'rematch' })}>Rematch</Button>
        ) : (
          <p className="self-center text-ink/75">The host can start a rematch</p>
        )}
        <Button variant="quiet" onClick={() => send({ t: 'leave' })}>
          Leave
        </Button>
      </div>
    </div>
  );
}
