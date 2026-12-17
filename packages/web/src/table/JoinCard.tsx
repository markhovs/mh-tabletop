import { zName } from '@mh-tabletop/platform';
import { Avatar, Button } from '@mh-tabletop/ui';
import { useState } from 'react';

import { gameEntry } from '../games';
import type { AwaySeat, RoomInfo } from '../room/api';
import { localSeatStore } from '../room/seats';
import { Field, NameInput, Page, Panel } from '../shell/form';
import { HomeLink } from '../shell/HomeLink';

/**
 * Opening an invite without a seat: what the table is, a name to sit down with,
 * and the seats of players who are away, for one who comes back on another device.
 */
export function JoinCard({
  info,
  onJoin,
  claiming,
  reached,
  onClaim,
  onCancel,
  problem = null,
}: {
  info: RoomInfo;
  onJoin(name: string): void;
  /** The seat asked for, while the table hasn't answered. */
  claiming: AwaySeat | null;
  /** The request for a seat can get through. */
  reached: boolean;
  onClaim(seat: AwaySeat): void;
  onCancel(): void;
  /** Why the last join, or request for a seat, was turned down. */
  problem?: string | null;
}) {
  const [name, setName] = useState(() => localSeatStore(localStorage).lastName() ?? '');
  const title = gameEntry(info.gameId)?.title ?? 'game';
  const parsed = zName.safeParse(name);
  const blocked =
    info.phase !== 'lobby'
      ? 'This game has already started.'
      : info.seats >= info.maxPlayers
        ? 'This table is full.'
        : null;

  return (
    <Page>
      <Panel>
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-extrabold">Join a {title} table</h1>
          <p className="text-ink-muted">
            {info.seats} of {info.maxPlayers} seats taken
          </p>
        </div>
        {claiming !== null ? (
          <>
            <p role="status">
              {reached
                ? `Waiting for someone at the table to let you in as ${claiming.name}…`
                : 'Connecting to the table…'}
            </p>
            <Button ref={focusOnce} variant="quiet" onClick={onCancel}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            {blocked !== null ? (
              <p>{blocked}</p>
            ) : (
              <form
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (parsed.success) onJoin(parsed.data);
                }}
              >
                <Field label="Your name">
                  {(id) => <NameInput id={id} value={name} onChange={setName} />}
                </Field>
                <Button type="submit" disabled={!parsed.success}>
                  Join
                </Button>
              </form>
            )}
            {problem !== null ? (
              <p role="alert" className="text-[#ffb4a2]">
                {problem}
              </p>
            ) : null}
            <AwaySeats seats={info.away} playing={blocked !== null} onClaim={onClaim} />
            {blocked !== null ? <HomeLink quiet={info.away.length > 0} /> : null}
          </>
        )}
      </Panel>
    </Page>
  );
}

const focusOnce = (element: HTMLElement | null) => element?.focus();

/** "Is one of these you?" A seat only shows here while its player is away. */
function AwaySeats({
  seats,
  playing,
  onClaim,
}: {
  seats: readonly AwaySeat[];
  playing: boolean;
  onClaim(seat: AwaySeat): void;
}) {
  if (seats.length === 0) {
    return playing ? (
      <p className="text-sm text-ink-muted">
        Were you playing on another device? Close the game there, and your seat shows up
        here.
      </p>
    ) : null;
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-ink-muted">Were you playing? Pick your seat.</p>
      <ul className="flex flex-col gap-2">
        {seats.map((seat) => (
          <li key={seat.id} className="grid">
            <Button
              variant="quiet"
              aria-label={`${seat.name}, offline`}
              onClick={() => onClaim(seat)}
              className="justify-start! py-2"
            >
              <Avatar seatId={seat.id} name={seat.name} away />
              <span className="flex-1 text-left">{seat.name}</span>
              <span className="text-sm font-normal text-ink-muted">Offline</span>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
