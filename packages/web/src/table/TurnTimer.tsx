import { useEffect, useState } from 'react';

const SOON_MS = 20_000;
const URGENT_MS = 10_000;

/** "m:ss", rounding up so 0:00 means the time is really over. */
function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const SHAPE = 'rounded-full px-3 py-1 font-display text-lg font-bold tabular-nums';

const URGENCY_STYLE = {
  calm: 'bg-black/25 text-ink',
  soon: 'bg-accent text-[#2a1a05]',
  urgent: 'bg-[#b3261e] text-white motion-safe:animate-pulse',
} as const;

/**
 * Milliseconds left until `deadline` by the server's clock, refreshed four
 * times a second. Within one deadline it never goes up: a clock correction
 * may move the server's time back, but a turn's countdown does not.
 */
function useTimeLeft(deadline: number, timeLeft: (deadline: number) => number): number {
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
  return shown.deadline === deadline ? shown.left : timeLeft(deadline);
}

const urgencyOf = (left: number) =>
  left <= URGENT_MS ? 'urgent' : left <= SOON_MS ? 'soon' : 'calm';

/** As much room as the clock takes, while it isn't your turn. */
export const TimerSpace = () => (
  <span aria-hidden="true" className={`${SHAPE} invisible`}>
    0:00
  </span>
);

/** The time left on the current turn, by the server's clock. */
export function TurnTimer({
  deadline,
  timeLeft,
}: {
  deadline: number;
  /** Milliseconds until a deadline by the server's clock (RoomClient.timeLeft). */
  timeLeft(deadline: number): number;
}) {
  const left = useTimeLeft(deadline, timeLeft);
  const urgency = urgencyOf(left);
  return (
    <span
      role="timer"
      aria-label={`Time left on this turn: ${clock(left)}`}
      data-urgency={urgency}
      className={`${SHAPE} transition-colors ${URGENCY_STYLE[urgency]}`}
    >
      {clock(left)}
    </span>
  );
}

const CLOCK_COLOUR = {
  calm: 'var(--og-accent)',
  soon: 'var(--og-accent)',
  urgent: '#e0443a',
} as const;

/**
 * A ring draining around a player's avatar as their turn runs out. `total` is
 * the whole turn in milliseconds. Named for screen readers unless `silent`
 * (when the seconds are shown elsewhere, as in your own seat).
 */
export function TurnRing({
  deadline,
  total,
  name,
  silent = false,
  timeLeft,
}: {
  deadline: number;
  total: number;
  name: string;
  silent?: boolean;
  timeLeft(deadline: number): number;
}) {
  const left = useTimeLeft(deadline, timeLeft);
  const fraction = total > 0 ? Math.min(1, Math.max(0, left / total)) : 0;
  const urgency = urgencyOf(left);
  return (
    <span
      aria-hidden={silent || undefined}
      data-fraction={fraction.toFixed(3)}
      data-urgency={urgency}
      className="pointer-events-none absolute -inset-1.5 rounded-full"
      style={{
        background: `conic-gradient(${CLOCK_COLOUR[urgency]} ${fraction * 360}deg, rgb(244 234 211 / 0.16) 0)`,
        mask: 'radial-gradient(farthest-side, transparent calc(100% - 0.3em), #000 calc(100% - 0.3em + 1px))',
      }}
    >
      {silent ? null : <SpokenTime name={name} left={left} />}
    </span>
  );
}

/** The same, as a bar draining along the lower edge of whatever it lies in. */
export function TurnBar({
  deadline,
  total,
  name,
  silent = false,
  timeLeft,
}: {
  deadline: number;
  total: number;
  name: string;
  silent?: boolean;
  timeLeft(deadline: number): number;
}) {
  const left = useTimeLeft(deadline, timeLeft);
  const fraction = total > 0 ? Math.min(1, Math.max(0, left / total)) : 0;
  const urgency = urgencyOf(left);
  return (
    <span
      aria-hidden={silent || undefined}
      data-fraction={fraction.toFixed(3)}
      data-urgency={urgency}
      className="pointer-events-none absolute inset-x-0 -bottom-2.5 h-1.5 overflow-hidden rounded-full bg-black/60"
    >
      <span
        className="block h-full origin-left"
        style={{
          background: CLOCK_COLOUR[urgency],
          transform: `scaleX(${fraction})`,
        }}
      />
      {silent ? null : <SpokenTime name={name} left={left} />}
    </span>
  );
}

function SpokenTime({ name, left }: { name: string; left: number }) {
  return (
    <span
      role="timer"
      aria-label={`Time left on ${name}’s turn: ${clock(left)}`}
      className="sr-only"
    >
      {clock(left)}
    </span>
  );
}

/** Tells screen readers "Your turn" each time the turn comes to this seat. */
export function TurnAnnouncer({
  yours,
  ended,
}: {
  yours: boolean;
  /** How the game ended, once it has. */
  ended: string | null;
}) {
  return (
    <p role="status" aria-live="polite" className="sr-only">
      {ended ?? (yours ? 'Your turn' : '')}
    </p>
  );
}
