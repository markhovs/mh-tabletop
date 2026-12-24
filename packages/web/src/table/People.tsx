import type { RoomView } from '@mh-tabletop/platform';
import { Avatar, Button } from '@mh-tabletop/ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';

/** Everyone at the table: who plays and who watches. The host can remove anyone else. */
export function People({
  view,
  connected,
  onRemove,
  onShuffle = null,
}: {
  view: RoomView<unknown>;
  /** Whether messages can reach the room right now. */
  connected: boolean;
  onRemove(id: string): void;
  /** Deals you another owl, in the lobby. */
  onShuffle?: (() => void) | null;
}) {
  const host = view.you !== null && view.you === view.hostSeatId;
  // The focus stays with the list: the button pressed goes with the person.
  const everyone = useRef<HTMLElement>(null);
  const remove = (id: string) => {
    onRemove(id);
    everyone.current?.focus();
  };
  return (
    <section
      ref={everyone}
      aria-label="Everyone"
      tabIndex={-1}
      className="flex flex-col gap-5 outline-none"
    >
      <ul aria-label="Players" className="flex flex-col gap-3">
        {view.seats.map((seat) => (
          <Person
            key={seat.id}
            name={seat.name}
            onRemove={
              host && seat.id !== view.you && !seat.open ? () => remove(seat.id) : null
            }
            consequence={
              view.phase === 'playing'
                ? 'The game plays on for them until someone takes the seat.'
                : null
            }
            connected={connected}
          >
            {seat.id === view.you && onShuffle !== null ? (
              <button
                type="button"
                aria-label="Shuffle your owl"
                title="Shuffle your owl"
                disabled={!connected}
                onClick={onShuffle}
                className="relative cursor-pointer rounded-full focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none disabled:cursor-default"
              >
                <Avatar
                  owl={seat.owl}
                  name={seat.name}
                  host={seat.id === view.hostSeatId}
                  away={!seat.connected}
                />
                {/* Says it can be tapped: there is another owl to be had. */}
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-accent text-felt-3 shadow"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-3.5"
                  >
                    <path d="M3 7h3c4 0 6 10 10 10h5M18 14l3 3-3 3M3 17h3c1.6 0 2.8-1.6 3.9-3.6M14 8.6C15 7.6 15.8 7 16 7h5M18 4l3 3-3 3" />
                  </svg>
                </span>
              </button>
            ) : (
              <Avatar
                owl={seat.owl}
                name={seat.name}
                host={seat.id === view.hostSeatId}
                away={!seat.connected}
              />
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <Name
                name={seat.open ? 'Empty seat' : seat.name}
                you={seat.id === view.you}
              />
              {seat.id === view.hostSeatId ? (
                <span className="text-sm text-ink-muted">Host</span>
              ) : !seat.connected && !seat.open ? (
                <span className="text-sm text-ink-muted">Away</span>
              ) : null}
            </span>
            {view.phase === 'lobby' ? (
              <span className={seat.ready ? 'text-accent' : 'text-ink-muted'}>
                {seat.ready ? 'Ready' : 'Not ready'}
              </span>
            ) : null}
          </Person>
        ))}
      </ul>
      {view.watchers.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink-muted">Watching</h3>
          <ul aria-label="Watching" className="flex flex-col gap-3">
            {view.watchers.map((watcher) => (
              <Person
                key={watcher.id}
                name={watcher.name}
                onRemove={host ? () => remove(watcher.id) : null}
                consequence={null}
                connected={connected}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <Name name={watcher.name} you={watcher.id === view.watcher} />
                  {watcher.next ? (
                    <span className="text-sm text-ink-muted">Joins the next game</span>
                  ) : null}
                </span>
              </Person>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}

function Name({ name, you }: { name: string; you: boolean }) {
  return (
    <span className="flex min-w-0 items-baseline gap-1.5">
      <span className="truncate font-semibold">{name}</span>
      {you ? <span className="text-sm text-ink-muted">(you)</span> : null}
    </span>
  );
}

/** One line of the list, with a way to remove them that asks first. */
function Person({
  name,
  onRemove,
  consequence,
  connected,
  children,
}: {
  name: string;
  onRemove: (() => void) | null;
  /** What removing them means for the others, if anything. */
  consequence: string | null;
  connected: boolean;
  children: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const remove = useRef<HTMLButtonElement>(null);
  // Asking moves the focus to the harmless answer, and keeping them moves it back.
  const asked = useRef(false);
  useEffect(() => {
    if (asking) keep.current?.focus();
    else if (asked.current) remove.current?.focus();
    asked.current = asking;
  }, [asking]);
  return (
    <li className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        {children}
        {onRemove !== null && !asking ? (
          <Button
            ref={remove}
            variant="quiet"
            aria-label={`Remove ${name}`}
            disabled={!connected}
            onClick={() => setAsking(true)}
          >
            Remove
          </Button>
        ) : null}
      </div>
      {onRemove !== null && asking ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-ink/15 bg-black/20 p-4">
          <p className="font-semibold">Remove {name}?</p>
          {consequence !== null ? (
            <p className="text-sm text-ink-muted">{consequence}</p>
          ) : null}
          <div className="flex gap-3">
            <Button
              disabled={!connected}
              onClick={() => {
                asked.current = false;
                setAsking(false);
                onRemove();
              }}
            >
              Remove
            </Button>
            <Button ref={keep} variant="quiet" onClick={() => setAsking(false)}>
              Keep
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
