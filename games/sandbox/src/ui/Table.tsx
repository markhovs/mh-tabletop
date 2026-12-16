import { Pile, type TableProps } from '@mh-tabletop/ui';

import { cardValue } from '../rules';
import type { SandboxIntent, SandboxView } from '../types';

/** A small face-up card, as it lies on the table. */
function Laid({ card, tilt }: { card: string; tilt: number }) {
  return (
    <span
      className="grid h-16 w-11 place-items-center rounded-lg border border-[#d9c79e] bg-[linear-gradient(#fbf5e6,#efe3c6)] font-display text-2xl font-extrabold text-card-ink shadow-[0_6px_14px_rgb(0_0_0/0.4)]"
      style={{ rotate: `${tilt}deg` }}
    >
      {cardValue(card)}
    </span>
  );
}

/** A small tilt that stays the same for a seat, so cards don't jump between renders. */
const tiltFor = (seatId: string) => {
  let sum = 0;
  for (const ch of seatId) sum = (sum * 31 + ch.charCodeAt(0)) % 997;
  return (sum % 13) - 6;
};

/**
 * The stage: felt from the game's theme, the deck and the round in the open
 * middle of the table, and each player's last card in front of their seat.
 */
export function Table({
  view,
  room,
  you,
  connected,
  stage,
  insets,
  seats,
}: TableProps<SandboxView, SandboxIntent>) {
  const yourTurn = connected && you !== null && view.active === you;
  const nameOf = (id: string) => room.seats.find((s) => s.id === id)?.name ?? 'Someone';
  const { width: w, height: h, unit } = stage;
  // A laid card is 4 units tall and 2.75 wide (16 × 11 spacing steps).
  const card = { x: unit * 1.4, y: unit * 2 };

  // The open middle: below the seats around the top, above your seat.
  const below = Object.entries(seats)
    .filter(([id]) => id !== you)
    .map(([, at]) => at.y + unit * 3);
  const top = Math.max(insets.top, ...below);
  const bottom = h - insets.bottom;
  const middle = {
    x: insets.left + (w - insets.left - insets.right) / 2,
    y: top < bottom ? (top + bottom) / 2 : (insets.top + bottom) / 2,
  };
  // On a short table the deck and the round sit side by side.
  const sideBySide = bottom - top < unit * 9;
  const group = sideBySide
    ? { x: unit * 8, y: unit * 2 }
    : { x: unit * 7, y: unit * 3.3 };
  const clamp = (x: number, y: number) => ({
    x: Math.min(w - insets.right - card.x, Math.max(insets.left + card.x, x)),
    y: Math.min(bottom - card.y, Math.max(insets.top + card.y, y)),
  });

  /** Moves a card that would cover the deck and the round out sideways, away from the middle. */
  const offTheDeck = (at: { x: number; y: number }, side: number) =>
    Math.abs(at.x - middle.x) < group.x + card.x &&
    Math.abs(at.y - middle.y) < group.y + card.y
      ? clamp(middle.x + Math.sign(side || 1) * (group.x + card.x + unit * 0.5), at.y)
      : at;

  /**
   * Where a seat's last card lies: from the seat towards the middle, far
   * enough to clear the seat's avatar and name (about 4 units below it, and
   * 3.5 to either side, the width of a name) and short of the deck.
   */
  const inFront = (seatId: string) => {
    const at = seats[seatId];
    if (at === undefined) return null;
    if (seatId === you) {
      // Between the middle and your seat at the bottom, or beside the deck if there is no room.
      const y = Math.max(
        middle.y + group.y + card.y + unit * 0.5,
        (middle.y + group.y + bottom) / 2,
      );
      return y + card.y <= bottom
        ? clamp(middle.x + (at.x - middle.x) * 0.5, y)
        : clamp(middle.x + group.x + card.x + unit, middle.y);
    }
    const dx = middle.x - at.x;
    const dy = middle.y - at.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) return clamp(at.x, at.y);
    const [ux, uy] = [dx / length, dy / length];
    const clear =
      Math.abs(uy) * (unit * 4 + card.y) + Math.abs(ux) * (unit * 3.5 + card.x);
    const distance = Math.min(
      Math.max(length * 0.45, clear),
      Math.max(clear, length - unit * 3),
    );
    return offTheDeck(clamp(at.x + ux * distance, at.y + uy * distance), at.x - middle.x);
  };

  return (
    <div className="relative h-full w-full">
      <div
        className={[
          'absolute flex w-max -translate-x-1/2 -translate-y-1/2 items-center gap-2',
          sideBySide ? 'flex-row' : 'flex-col',
        ].join(' ')}
        style={{ left: middle.x, top: middle.y }}
      >
        <Pile label="Deck">
          <span className="relative grid h-16 w-11" aria-hidden="true">
            {[2, 1, 0].map((offset) => (
              <span
                key={offset}
                className="absolute inset-0 rounded-lg border border-ink/35 bg-[repeating-linear-gradient(45deg,#24584a_0_3px,#1a4237_3px_6px)] shadow-md"
                style={{ translate: `${offset * 2}px ${-offset * 2}px` }}
              />
            ))}
          </span>
        </Pile>
        <p className="flex gap-2 whitespace-nowrap rounded-full bg-black/35 px-3 py-1 text-center font-display text-sm text-ink-muted">
          <span>Round {view.round}</span>
          <span aria-hidden="true">·</span>
          <span>{view.deckCount} left</span>
          {view.active !== null && !yourTurn ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{nameOf(view.active)} is playing</span>
            </>
          ) : null}
        </p>
      </div>

      {room.seats.map((seat) => {
        const last = (view.played[seat.id] ?? []).at(-1);
        const at = inFront(seat.id);
        if (last === undefined || at === null) return null;
        return (
          <div
            key={seat.id}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: at.x, top: at.y }}
          >
            <Pile label={seat.id === you ? 'Played by you' : `Played by ${seat.name}`}>
              <Laid card={last} tilt={tiltFor(seat.id)} />
            </Pile>
          </div>
        );
      })}
    </div>
  );
}
