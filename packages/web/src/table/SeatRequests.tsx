import type { RoomView } from '@mh-tabletop/platform';
import { Button } from '@mh-tabletop/ui';

/**
 * Someone asks for the seat of a player who is away, and it's up to you. A
 * small card over the table, so the game can go on meanwhile.
 */
export function SeatRequests({
  view,
  onAnswer,
}: {
  view: RoomView<unknown>;
  onAnswer(claim: string, allow: boolean): void;
}) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[max(4.5rem,calc(env(safe-area-inset-top)+4rem))] z-20 flex flex-col items-center gap-2 px-safe"
    >
      {view.claims.map(({ id, seatId }) => (
        <div
          key={id}
          className="pointer-events-auto flex w-full max-w-sm flex-col gap-3 rounded-2xl border border-accent/40 bg-felt-3 p-4 text-center text-ink shadow-[0_20px_50px_rgb(0_0_0/0.5)]"
        >
          <p className="font-semibold">
            Someone wants to continue as{' '}
            {view.seats.find((s) => s.id === seatId)?.name ?? 'a player'}
          </p>
          <div className="flex justify-center gap-3">
            <Button variant="quiet" onClick={() => onAnswer(id, false)}>
              Not now
            </Button>
            <Button onClick={() => onAnswer(id, true)}>Allow</Button>
          </div>
        </div>
      ))}
    </div>
  );
}
