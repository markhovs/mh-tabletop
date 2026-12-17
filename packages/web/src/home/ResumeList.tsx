import { Link } from '@tanstack/react-router';
import { useEffect, useId, useState } from 'react';

import { roomsUrl } from '../config';
import { gameEntry } from '../games';
import { type RoomInfo, roomInfo } from '../room/api';
import { localSeatStore } from '../room/seats';

function standing(room: RoomInfo): string {
  switch (room.phase) {
    case 'lobby':
      return `In the lobby · ${room.seats} of ${room.maxPlayers}`;
    case 'playing':
      return 'Playing';
    case 'finished':
      return 'Finished';
  }
}

/**
 * Tables this browser holds a seat at, so a player can go back to them, and
 * where each one stands. Tables that have closed are forgotten.
 */
export function ResumeList() {
  const [seats, setSeats] = useState(() => localSeatStore(localStorage).all());
  const [rooms, setRooms] = useState<Record<string, RoomInfo>>({});
  const [closed, setClosed] = useState<readonly string[]>([]);
  /** The table whose Forget waits for a second press, and the one last kept. */
  const [asking, setAsking] = useState<string | null>(null);
  const [kept, setKept] = useState<string | null>(null);
  const forget = (code: string) => {
    const store = localSeatStore(localStorage);
    store.forget(code);
    setSeats(store.all());
    setAsking(null);
  };

  useEffect(() => {
    let here = true;
    const store = localSeatStore(localStorage);
    for (const { code } of store.all()) {
      roomInfo(roomsUrl(), code).then(
        (room) => {
          if (!here) return;
          if (room !== null) {
            setRooms((known) => ({ ...known, [code]: room }));
            return;
          }
          // Forgotten by the player in the meantime: nothing to report.
          if (store.get(code) === null) return;
          store.forget(code);
          setSeats(store.all());
          setClosed((codes) => (codes.includes(code) ? codes : [...codes, code]));
        },
        // Out of reach for now: the row stays, without a state.
        () => {},
      );
    }
    return () => {
      here = false;
    };
  }, []);

  if (seats.length === 0 && closed.length === 0) return null;
  return (
    <section aria-labelledby="your-tables" className="flex flex-col gap-2">
      <h2 id="your-tables" className="font-display text-lg font-bold">
        Your tables
      </h2>
      <p role="status" className="text-sm text-ink-muted empty:absolute">
        {closed.length === 0
          ? null
          : closed.length === 1
            ? 'A table you were at has closed.'
            : `${closed.length} tables you were at have closed.`}
      </p>
      <ul className="flex flex-col gap-2">
        {seats.map((seat) =>
          asking === seat.code ? (
            <Sure
              key={seat.code}
              title={gameEntry(seat.gameId)?.title ?? 'game'}
              onKeep={() => {
                setAsking(null);
                setKept(seat.code);
              }}
              onForget={() => forget(seat.code)}
            />
          ) : (
            <li
              key={seat.code}
              className="flex items-center gap-2 rounded-2xl border border-ink/10 bg-black/20 p-2 pl-4"
            >
              <Link
                to="/play"
                hash={seat.code}
                className="flex min-h-11 flex-1 items-center justify-between gap-3 rounded-lg focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
              >
                <span className="flex flex-col">
                  <span className="font-semibold">
                    {gameEntry(seat.gameId)?.title ?? 'A table'}
                  </span>
                  <span className="text-xs tracking-[0.2em] text-ink-muted">
                    {seat.code}
                  </span>
                </span>
                <Standing room={rooms[seat.code]} />
              </Link>
              <button
                type="button"
                aria-label={`Forget table ${seat.code}`}
                ref={kept === seat.code ? focusOnce : null}
                onClick={() =>
                  rooms[seat.code]?.phase === 'finished'
                    ? forget(seat.code)
                    : setAsking(seat.code)
                }
                className="min-h-11 rounded-xl px-3 text-sm text-ink-muted hover:text-ink focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
              >
                Forget
              </button>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

function Standing({ room }: { room: RoomInfo | undefined }) {
  if (room === undefined) return null;
  return <span className="text-right text-sm text-ink-muted">{standing(room)}</span>;
}

const focusOnce = (element: HTMLElement | null) => element?.focus();

/** Forgetting a table gives the seat there away: worth a second press. */
function Sure({
  title,
  onKeep,
  onForget,
}: {
  title: string;
  onKeep(): void;
  onForget(): void;
}) {
  const why = useId();
  const button =
    'min-h-11 rounded-xl px-4 text-sm font-semibold focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none';
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-ink/10 bg-black/20 p-4">
      <div id={why} className="flex flex-col gap-1">
        <p className="font-semibold">Forget this {title} table?</p>
        <p className="text-sm text-ink-muted">
          If its game is still going, someone there has to let you back in.
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onForget} className={`${button} text-ink-muted`}>
          Forget it
        </button>
        <button
          ref={focusOnce}
          type="button"
          aria-describedby={why}
          onClick={onKeep}
          className={`${button} border border-ink/25 bg-black/20`}
        >
          Keep
        </button>
      </div>
    </li>
  );
}
