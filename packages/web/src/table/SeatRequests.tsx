import type { RoomView } from '@mh-tabletop/platform';
import { Button, useToasts } from '@mh-tabletop/ui';
import { useEffect, useLayoutEffect, useRef } from 'react';

import { buzz } from './buzz';

/** A card just shown takes no taps for this long: they were meant for the table under it. */
const CONSIDER = 500;

/**
 * Someone asks for a seat whose player is away or gone, and it's up to you. A
 * small card over everything else at the table, so the game can go on meanwhile.
 */
export function SeatRequests({
  view,
  connected,
  onAnswer,
}: {
  view: RoomView<unknown>;
  connected: boolean;
  onAnswer(claim: string, allow: boolean): void;
}) {
  const claim = view.claims[0];
  return (
    <div
      role="status"
      data-testid="requests"
      className="pointer-events-none fixed inset-x-0 top-[max(4.5rem,calc(env(safe-area-inset-top)+4rem))] z-30 flex justify-center px-safe"
    >
      {claim !== undefined ? (
        <Request
          key={claim.id}
          text={question(claim.name, view.seats.find((s) => s.id === claim.seatId)?.name)}
          connected={connected}
          onAnswer={(allow) => onAnswer(claim.id, allow)}
        />
      ) : null}
    </div>
  );
}

/** Someone new wants an empty seat, or its own player is back on another device. */
const question = (newcomer: string | null, seat = 'a player') =>
  newcomer === null
    ? `Someone wants to continue as ${seat}`
    : `${newcomer} wants to take ${seat}’s seat`;

function Request({
  text,
  connected,
  onAnswer,
}: {
  text: string;
  connected: boolean;
  onAnswer(allow: boolean): void;
}) {
  const { show } = useToasts();
  const shownAt = useRef(0);
  // A layout effect, so the time starts when the card shows: others wait for the fade between screens.
  useLayoutEffect(() => {
    shownAt.current = performance.now();
  }, []);
  useEffect(() => {
    buzz(20);
    // An open sheet covers this card, and screen readers hear only the sheet.
    if (document.querySelector('dialog[open]') !== null) show(text);
  }, [show, text]);
  const answer = (allow: boolean) => {
    if (performance.now() - shownAt.current >= CONSIDER) onAnswer(allow);
  };
  return (
    <div className="pointer-events-auto flex w-full max-w-sm flex-col gap-3 rounded-2xl border border-accent/40 bg-felt-3 p-4 text-center text-ink shadow-[0_20px_50px_rgb(0_0_0/0.5)]">
      <p className="font-semibold">{text}</p>
      <div className="flex justify-center gap-3">
        <Button variant="quiet" disabled={!connected} onClick={() => answer(false)}>
          Not now
        </Button>
        <Button disabled={!connected} onClick={() => answer(true)}>
          Allow
        </Button>
      </div>
    </div>
  );
}
