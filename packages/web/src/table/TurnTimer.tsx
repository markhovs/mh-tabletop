import { useEffect, useState } from 'react';

const SOON_MS = 20_000;
const URGENT_MS = 10_000;

/** "m:ss", rounding up so 0:00 means the time is really over. */
function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const URGENCY_STYLE = {
  calm: 'bg-black/25 text-ink',
  soon: 'bg-accent text-[#2a1a05]',
  urgent: 'bg-[#b3261e] text-white motion-safe:animate-pulse',
} as const;

/** The time left on the current turn, by the server's clock. */
export function TurnTimer({
  deadline,
  timeLeft,
}: {
  deadline: number;
  /** Milliseconds until a deadline by the server's clock (RoomClient.timeLeft). */
  timeLeft(deadline: number): number;
}) {
  // The lowest value seen for this deadline: a clock correction may move the
  // server's time back, but a turn's countdown never goes up.
  const [shown, setShown] = useState(() => ({ deadline, left: timeLeft(deadline) }));
  useEffect(() => {
    const update = () => {
      const next = timeLeft(deadline);
      setShown((prev) =>
        prev.deadline === deadline && prev.left <= next ? prev : { deadline, left: next },
      );
    };
    update();
    const tick = setInterval(update, 250);
    return () => clearInterval(tick);
  }, [deadline, timeLeft]);
  const left = shown.deadline === deadline ? shown.left : timeLeft(deadline);
  const urgency = left <= URGENT_MS ? 'urgent' : left <= SOON_MS ? 'soon' : 'calm';
  return (
    <span
      role="timer"
      aria-label={`Time left on this turn: ${clock(left)}`}
      data-urgency={urgency}
      className={`rounded-full px-3 py-1 font-display text-lg font-bold tabular-nums transition-colors ${URGENCY_STYLE[urgency]}`}
    >
      {clock(left)}
    </span>
  );
}

/** Tells screen readers "Your turn" each time the turn comes to this seat. */
export function TurnAnnouncer({ yours }: { yours: boolean }) {
  return (
    <p role="status" aria-live="polite" className="sr-only">
      {yours ? 'Your turn' : ''}
    </p>
  );
}
