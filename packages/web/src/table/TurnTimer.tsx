import { useEffect, useState } from 'react';

const URGENT_MS = 10_000;

/** "m:ss", rounding up so 0:00 means the time is really over. */
function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The time left on the current turn, by the server's clock. */
export function TurnTimer({
  deadline,
  timeLeft,
}: {
  deadline: number;
  /** Milliseconds until a deadline by the server's clock (RoomClient.timeLeft). */
  timeLeft(deadline: number): number;
}) {
  const [left, setLeft] = useState(() => timeLeft(deadline));
  useEffect(() => {
    setLeft(timeLeft(deadline));
    const tick = setInterval(() => setLeft(timeLeft(deadline)), 250);
    return () => clearInterval(tick);
  }, [deadline, timeLeft]);
  const urgent = left <= URGENT_MS;
  return (
    <span
      role="timer"
      aria-label={`Time left on this turn: ${clock(left)}`}
      data-urgent={urgent}
      className={[
        'rounded-full px-3 py-1 font-display text-lg font-bold tabular-nums transition-colors',
        urgent
          ? 'bg-[#b3261e] text-white motion-safe:animate-pulse'
          : 'bg-black/25 text-ink',
      ].join(' ')}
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
