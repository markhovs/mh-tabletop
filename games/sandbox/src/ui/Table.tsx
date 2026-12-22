import { Pile, PlayedCard, type TableProps } from '@mh-tabletop/ui';
import { useState } from 'react';

import { cardValue } from '../rules';
import type { SandboxIntent, SandboxView } from '../types';
import { DECK_ID } from './deck';

/** A box by its centre and half its width and height. */
type Box = { x: number; y: number; hx: number; hy: number };

const overlaps = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < a.hx + b.hx && Math.abs(a.y - b.y) < a.hy + b.hy;

/** Half card widths and heights to step away from a spot, nearest first. */
const STEPS: readonly (readonly [number, number])[] = Array.from(
  { length: 33 * 17 },
  (_, k) => [(k % 33) - 16, Math.floor(k / 33) - 8] as const,
).sort(([a, b], [c, d]) => Math.hypot(a * 3, b * 4) - Math.hypot(c * 3, d * 4));

/**
 * The free spot nearest to where a card wants to lie, trying steps of half its
 * size outwards across the table. Where nothing is clear of everything, it
 * settles for a spot clear of the deck and the other cards, so none is hidden.
 */
function nearestFree(
  want: { x: number; y: number },
  size: { hx: number; hy: number },
  taken: readonly Box[],
  pieces: readonly Box[],
  clamp: (x: number, y: number) => { x: number; y: number },
) {
  for (const avoid of [taken, pieces]) {
    for (const [i, j] of STEPS) {
      const at = clamp(want.x + i * size.hx, want.y + j * size.hy);
      if (avoid.every((box) => !overlaps({ ...at, ...size }, box))) return at;
    }
  }
  return clamp(want.x, want.y);
}

/** A small tilt of its own for each card, the same on every render. */
const tiltOf = (card: string) => ((Number(card.slice(1)) * 7) % 13) - 6;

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
  // Cards already down when you arrive lie still; later ones come from their player's seat.
  const [atArrival] = useState(() => new Set(Object.values(view.played).flat()));
  const { width: w, height: h, unit, piece } = stage;
  // Half a laid card, 2.75 × 4 units, lying up to 6° askew.
  const card = { x: unit * piece * 1.6, y: unit * piece * 2.15 };

  // The open middle: below the seats around the top, above your seat.
  const below = Object.entries(seats)
    .filter(([id]) => id !== you)
    .map(([, { area }]) => area.y + area.height);
  const top = Math.max(insets.top, ...below);
  const bottom = h - insets.bottom;
  const middle = {
    x: insets.left + (w - insets.left - insets.right) / 2,
    y: top < bottom ? (top + bottom) / 2 : (insets.top + bottom) / 2,
  };
  // Half the width of the round's label, roughly: it grows with the name of whoever is playing.
  const waitingFor = view.active === null || yourTurn ? null : nameOf(view.active);
  const label = unit * (waitingFor === null ? 4.5 : 7 + 0.25 * waitingFor.length);
  // On a short table the deck and the round sit side by side.
  const sideBySide = bottom - top < unit * 9;
  const group = sideBySide
    ? { x: label + unit * (0.25 + 1.4 * piece), y: unit * 2.1 * piece }
    : { x: label, y: unit * (1.3 + 2 * piece) };
  const clamp = (x: number, y: number) => ({
    x: Math.min(w - insets.right - card.x, Math.max(insets.left + card.x, x)),
    y: Math.min(bottom - card.y, Math.max(insets.top + card.y, y)),
  });

  /**
   * Where a seat's last card lies: from the seat towards the middle, far
   * enough to leave the area the seat covers, and short of the deck.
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
      Math.abs(uy) * (at.area.y + at.area.height - at.y + card.y) +
      Math.abs(ux) * (at.area.width / 2 + card.x);
    const distance = Math.min(
      Math.max(length * 0.45, clear),
      Math.max(clear, length - unit * 3),
    );
    return clamp(at.x + ux * distance, at.y + uy * distance);
  };

  // What a laid card must never cover (the deck, the round, other cards), and
  // what it should not (every opponent's avatar and name).
  const pile = { hx: unit * 1.5 * piece, hy: unit * 2.1 * piece };
  const round = { hx: label, hy: unit };
  const centre: Box[] = sideBySide
    ? [{ ...middle, hx: group.x, hy: group.y }]
    : [
        { x: middle.x, y: middle.y - group.y + pile.hy, ...pile },
        { x: middle.x, y: middle.y + group.y - round.hy, ...round },
      ];
  const pieces: Box[] = [...centre];
  const taken: Box[] = [...centre];
  for (const [id, at] of Object.entries(seats)) {
    if (id !== you)
      taken.push({
        x: at.area.x + at.area.width / 2,
        y: at.area.y + at.area.height / 2,
        hx: at.area.width / 2,
        hy: at.area.height / 2,
      });
  }
  // Your card first, then everyone else's in seat order, each nudged to the nearest free spot.
  const order = [...room.seats].sort(
    (a, b) => Number(b.id === you) - Number(a.id === you),
  );
  const laid = new Map<string, { x: number; y: number }>();
  const footprint = { hx: card.x, hy: card.y };
  for (const seat of order) {
    if ((view.played[seat.id] ?? []).length === 0) continue;
    const want = inFront(seat.id);
    if (want === null) continue;
    const at = nearestFree(want, footprint, taken, pieces, clamp);
    laid.set(seat.id, at);
    taken.push({ ...at, ...footprint });
    pieces.push({ ...at, ...footprint });
  }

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
          <span
            id={DECK_ID}
            className="relative grid h-[calc(var(--og-step)*16)] w-[calc(var(--og-step)*11)]"
            aria-hidden="true"
          >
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
        // The last card, landing on the one before it.
        const top = (view.played[seat.id] ?? []).slice(-2);
        const at = laid.get(seat.id);
        if (at === undefined) return null;
        const anchor = seat.id === you ? undefined : seats[seat.id];
        const from = anchor && { x: anchor.x - at.x, y: anchor.y - at.y };
        return (
          <div
            key={seat.id}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: at.x, top: at.y }}
          >
            <Pile label={seat.id === you ? 'Played by you' : `Played by ${seat.name}`}>
              {top.map((card) => (
                <div
                  key={card}
                  className="col-start-1 row-start-1"
                  aria-hidden={card !== top.at(-1)}
                >
                  <PlayedCard
                    id={card}
                    label={String(cardValue(card))}
                    face={cardValue(card)}
                    tilt={tiltOf(card)}
                    from={atArrival.has(card) ? undefined : from}
                  />
                </div>
              ))}
            </Pile>
          </div>
        );
      })}
    </div>
  );
}
