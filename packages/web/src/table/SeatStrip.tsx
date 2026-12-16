import type { RoomView } from '@mh-tabletop/platform';
import { Avatar, type GameUi, type Layout } from '@mh-tabletop/ui';

/** Everyone at the table: who is playing now, who is away, and the game's extra per seat. */
export function SeatStrip({
  view,
  ui,
  layout,
}: {
  view: RoomView<unknown>;
  ui: GameUi<unknown, unknown>;
  layout: Layout;
}) {
  const active = new Set(view.turn?.activeSeatIds ?? []);
  const { Seat } = ui;
  return (
    <ul
      aria-label="Seats"
      className="pointer-events-auto flex shrink-0 gap-3 overflow-x-auto overscroll-x-contain py-1 [scrollbar-width:none]"
    >
      {view.seats.map((seat) => (
        <li key={seat.id} className="flex shrink-0 items-center gap-2">
          <span data-seat-anchor={seat.id} className="inline-grid">
            <Avatar
              seatId={seat.id}
              name={seat.name}
              active={active.has(seat.id)}
              away={!seat.connected}
              host={seat.id === view.hostSeatId}
            />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-semibold">
              {seat.id === view.you ? 'You' : seat.name}
            </span>
            {Seat !== undefined && view.game !== null ? (
              <Seat seatId={seat.id} view={view.game} layout={layout} />
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
