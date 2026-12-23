import type { RoomView } from '@mh-tabletop/platform';
import {
  Avatar,
  type GameUi,
  type Layout,
  type PlayerProps,
  type Seating,
  type StageInsets,
  type StageSize,
} from '@mh-tabletop/ui';

import { TurnBar, TurnRing } from './TurnTimer';

type Seat = RoomView<unknown>['seats'][number];
/** Whose turn the frame shows: where the stage still plays a move, that is the one before. */
type Turn = RoomView<unknown>['turn'];
/** What a drawn player needs to make moves. */
type Moves = Pick<PlayerProps<unknown, unknown>, 'send' | 'pending' | 'connected'>;

/** The game's own way to draw this seat, if it has one and the player is in the game. */
export function drawnBy(
  ui: GameUi<unknown, unknown>,
  view: RoomView<unknown>,
  seat: Seat,
): GameUi<unknown, unknown>['Player'] {
  // The game knows only those who play it, not whoever sat down since.
  return ui.seating !== 'rail' && view.game !== null && view.players.includes(seat.id)
    ? ui.Player
    : undefined;
}

/** Everyone else in turn order, starting with the player after you. */
export function opponents(view: RoomView<unknown>): Seat[] {
  const at = view.seats.findIndex((s) => s.id === view.you);
  if (at === -1) return view.seats;
  return [...view.seats.slice(at + 1), ...view.seats.slice(0, at)];
}

/** `count` points spread evenly along the arc from `from` to `to` degrees, by distance walked. */
function alongArc(
  count: number,
  [from, to]: readonly [number, number],
  point: (degrees: number) => { x: number; y: number },
) {
  if (count === 1) return [point((from + to) / 2)];
  const STEPS = 120;
  const walk = [{ ...point(from), walked: 0 }];
  for (let i = 1; i <= STEPS; i++) {
    const next = point(from + ((to - from) * i) / STEPS);
    const last = walk[i - 1] ?? { ...next, walked: 0 };
    walk.push({
      ...next,
      walked: last.walked + Math.hypot(next.x - last.x, next.y - last.y),
    });
  }
  const length = walk[STEPS]?.walked ?? 0;
  return Array.from({ length: count }, (_, k) => {
    const goal = (length * k) / (count - 1);
    return walk.find((p) => p.walked >= goal - 0.001) ?? point(to);
  });
}

/**
 * Where `count` seats sit around the stage, centre of each avatar in stage
 * pixels: an arc over the top of an oval, left to right. The oval is wide on
 * landscape screens, wider still on short ones, and tall on portrait ones; the
 * arc moves down if its top seat would reach the frame's controls (`top`).
 * `half` is half a seat's width and height, kept inside the stage.
 */
export function aroundPositions(
  count: number,
  { width: w, height: h, piece }: Pick<StageSize, 'width' | 'height' | 'piece'>,
  top: number,
  half: { x: number; y: number },
): Array<{ x: number; y: number }> {
  if (count === 0 || w === 0) return [];
  const portrait = h > w;
  const short = piece < 1;
  const rx = portrait || short ? w * 0.4 : Math.min(w * 0.35, ((h * 0.56) / 2) * 1.9);
  const ry = portrait || short ? Math.min(h * 0.28, rx / 0.6) : rx / 1.9;
  const reach = 1.12;
  const cy = Math.max(h * (portrait ? 0.42 : 0.41), top + half.y + ry * reach);
  // A full table on an upright phone needs the sides too.
  const reachDown = portrait ? (count > 5 ? 4 : 25) : 20;
  return alongArc(count, [180 + reachDown, 360 - reachDown], (degrees) => {
    const a = (degrees * Math.PI) / 180;
    const x = w / 2 + Math.cos(a) * rx * 1.08;
    return {
      x: Math.min(w - half.x, Math.max(half.x, x)),
      y: cy + Math.sin(a) * ry * reach,
    };
  });
}

/** A player's avatar, with the turn ring when it is their move. Its centre is the seat's anchor. */
export function SeatAvatar({
  seat,
  view,
  turn,
  you = false,
  anchor = true,
  timeLeft,
}: {
  seat: Seat;
  view: RoomView<unknown>;
  turn: Turn;
  you?: boolean;
  /** Publish this avatar as the seat's anchor; false where the seat also shows elsewhere. */
  anchor?: boolean;
  timeLeft(deadline: number): number;
}) {
  const active = turn?.activeSeatIds.includes(seat.id) ?? false;
  const deadline = turn?.deadline ?? null;
  const total = (turn?.seconds ?? 0) * 1000;
  return (
    <span
      {...(anchor ? { 'data-seat-anchor': seat.id } : {})}
      className="relative inline-grid"
    >
      <Avatar
        owl={seat.owl}
        name={seat.name}
        active={active}
        away={!seat.connected}
        host={seat.id === view.hostSeatId}
      />
      {active && deadline !== null ? (
        <TurnRing
          deadline={deadline}
          total={total}
          name={seat.name}
          silent={you}
          timeLeft={timeLeft}
        />
      ) : null}
    </span>
  );
}

/** A player as the game draws them, with the clock and who is away. */
export function DrawnPlayer({
  player: { view: Player },
  size,
  seat,
  name,
  view,
  turn,
  layout,
  moves,
  timeLeft,
}: {
  player: NonNullable<GameUi<unknown, unknown>['Player']>;
  size: { width: number; height: number };
  seat: Seat;
  name: string;
  view: RoomView<unknown>;
  turn: Turn;
  layout: Layout;
  moves: Moves;
  timeLeft(deadline: number): number;
}) {
  const active = turn?.activeSeatIds.includes(seat.id) ?? false;
  const deadline = turn?.deadline ?? null;
  return (
    <div data-seat-anchor={seat.id} className="relative shrink-0" style={size}>
      <div className={`size-full ${seat.connected ? '' : 'opacity-45 grayscale'}`}>
        <Player
          seatId={seat.id}
          name={name}
          owl={seat.owl}
          view={view.game}
          layout={layout}
          active={active}
          {...moves}
        />
      </div>
      {seat.connected || seat.open ? null : (
        <span className="absolute inset-x-0 top-1/2 mx-auto w-max -translate-y-1/2 rounded-full bg-black/75 px-2 py-0.5 font-semibold text-xs">
          Away
        </span>
      )}
      {active && deadline !== null ? (
        <TurnBar
          deadline={deadline}
          total={(turn?.seconds ?? 0) * 1000}
          name={seat.name}
          silent={seat.id === view.you}
          timeLeft={timeLeft}
        />
      ) : null}
    </div>
  );
}

/**
 * True when the game's rail runs across the top (narrow or tall screens). It
 * then sits in the frame's header, below the title and the menu.
 */
export function railAcross(
  ui: GameUi<unknown, unknown>,
  layout: Layout,
  stage: StageSize,
) {
  return ui.seating === 'rail' && (layout === 'compact' || stage.height > stage.width);
}

/** Everyone at the table, seated the way the game asks: around the stage, or in a rail. */
export function Seats({
  view,
  turn,
  ui,
  layout,
  stage,
  insets,
  moves,
  timeLeft,
}: {
  view: RoomView<unknown>;
  turn: Turn;
  ui: GameUi<unknown, unknown>;
  layout: Layout;
  stage: StageSize;
  insets: StageInsets;
  moves: Moves;
  timeLeft(deadline: number): number;
}) {
  const seating: Seating = ui.seating ?? 'around';
  const { Seat } = ui;
  const extra = (seatId: string) =>
    // The game knows only those who play it, not whoever sat down since.
    Seat !== undefined && view.game !== null && view.players.includes(seatId) ? (
      <Seat seatId={seatId} view={view.game} layout={layout} />
    ) : null;
  const nameOf = (seat: Seat) =>
    seat.open ? 'Empty seat' : seat.id === view.you ? 'You' : seat.name;

  if (seating === 'rail') {
    // Across the top (in the header) on narrow or tall screens, down the left side otherwise.
    const across = railAcross(ui, layout, stage);
    return (
      <ul
        aria-label="Seats"
        {...(across ? {} : { 'data-frame-edge': 'left' })}
        className={[
          'pointer-events-auto flex gap-2',
          across
            ? 'overflow-x-auto overscroll-x-contain [scrollbar-width:none]'
            : 'absolute left-[max(1rem,env(safe-area-inset-left))] z-10 w-60 flex-col overflow-y-auto overscroll-y-contain [scrollbar-width:none]',
        ].join(' ')}
        // Between the header and the footer, scrolling when the seats don't fit.
        style={
          across
            ? {}
            : {
                top: insets.top + stage.unit * 0.5,
                maxHeight: Math.max(
                  0,
                  stage.height - insets.top - insets.bottom - stage.unit,
                ),
              }
        }
      >
        {view.seats.map((seat) => (
          <li
            key={seat.id}
            data-seat={seat.id}
            className={[
              'flex shrink-0 items-center gap-3 rounded-2xl border border-ink/10 bg-black/30 px-3 py-2 backdrop-blur-md',
            ].join(' ')}
          >
            <SeatAvatar
              seat={seat}
              view={view}
              turn={turn}
              timeLeft={timeLeft}
              you={seat.id === view.you}
            />
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-sm font-semibold">{nameOf(seat)}</span>
              {extra(seat.id)}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  const others = opponents(view);
  // Half a seat: about 3.5 units across (name and extra), the avatar and a line or two down.
  const avatar = stage.unit * stage.piece * 1.375;
  const box = ui.Player?.size(stage);
  const half =
    box === undefined
      ? { x: stage.unit * 3.5, y: avatar + stage.unit * 0.375 }
      : { x: box.width / 2, y: box.height / 2 };
  const places =
    (view.game === null
      ? undefined
      : ui.Player?.places?.(others.length, stage, insets, view.game)) ??
    aroundPositions(others.length, stage, insets.top, half).map(({ x, y }) => ({
      x: x - half.x,
      y: y - half.y,
      width: half.x * 2,
      height: half.y * 2,
    }));
  // Taps go through the seats to the game's stage, except where a game takes them.
  return (
    <ul aria-label="Seats" className="pointer-events-none absolute inset-0">
      {others.map((seat, k) => {
        const at = places[k];
        if (at === undefined) return null;
        const player = drawnBy(ui, view, seat);
        if (player !== undefined) {
          return (
            <li
              key={seat.id}
              data-seat={seat.id}
              className="absolute"
              style={{ left: at.x, top: at.y }}
            >
              <DrawnPlayer
                player={player}
                size={{ width: at.width, height: at.height }}
                seat={seat}
                name={nameOf(seat)}
                view={view}
                turn={turn}
                layout={layout}
                moves={moves}
                timeLeft={timeLeft}
              />
              {extra(seat.id)}
            </li>
          );
        }
        return (
          <li
            key={seat.id}
            data-seat={seat.id}
            className="absolute flex w-max max-w-28 -translate-x-1/2 flex-col items-center gap-1 text-center [text-shadow:0_1px_2px_rgb(0_0_0/0.6)]"
            // The avatar's centre sits on the seat's place.
            style={{ left: at.x + at.width / 2, top: at.y + at.height / 2 - avatar }}
          >
            <SeatAvatar seat={seat} view={view} turn={turn} timeLeft={timeLeft} />
            <span className="max-w-full truncate text-sm font-semibold">
              {nameOf(seat)}
            </span>
            {extra(seat.id)}
          </li>
        );
      })}
    </ul>
  );
}
