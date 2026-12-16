import { Link } from '@tanstack/react-router';
import { useState } from 'react';

import { gameEntry } from '../games';
import { localSeatStore } from '../room/seats';

/** Tables this browser holds a seat at, so a player can go back to them. */
export function ResumeList() {
  const [seats, setSeats] = useState(() => localSeatStore(localStorage).all());
  if (seats.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-lg font-bold">Your tables</h2>
      <ul className="flex flex-col gap-2">
        {seats.map((seat) => (
          <li
            key={seat.code}
            className="flex items-center gap-2 rounded-2xl border border-ink/10 bg-black/20 p-2 pl-4"
          >
            <Link
              to="/play"
              hash={seat.code}
              className="flex min-h-11 flex-1 flex-col justify-center rounded-lg focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
            >
              <span className="font-semibold">
                {gameEntry(seat.gameId)?.title ?? 'A table'}
              </span>
              <span className="text-xs tracking-[0.2em] text-ink-muted">{seat.code}</span>
            </Link>
            <button
              type="button"
              aria-label={`Forget table ${seat.code}`}
              onClick={() => {
                const store = localSeatStore(localStorage);
                store.forget(seat.code);
                setSeats(store.all());
              }}
              className="min-h-11 rounded-xl px-3 text-sm text-ink-muted hover:text-ink focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
            >
              Forget
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
