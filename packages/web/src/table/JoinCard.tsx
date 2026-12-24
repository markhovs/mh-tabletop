import { type Owl, zName, zPassword } from '@mh-tabletop/platform';
import { Avatar, Button, type Refusal } from '@mh-tabletop/ui';
import { type ReactNode, useId, useState } from 'react';

import { gameEntry } from '../games';
import type { AwaySeat, RoomInfo } from '../room/api';
import type { Entrant } from '../room/client';
import { BackLink } from '../shell/BackLink';
import { Field, NameInput, Page, Panel, PasswordInput } from '../shell/form';
import { HomeLink } from '../shell/HomeLink';
import { OwlPicker } from '../shell/OwlPicker';

/** What has been typed so far. The page keeps it, as the card comes and goes with each try. */
export interface Draft {
  name: string;
  password: string;
  /** The owl to sit down as. */
  owl: Owl;
}

const ABOUT_PASSWORD: ReadonlySet<Refusal['code']> = new Set([
  'needs_password',
  'wrong_password',
  'too_many_guesses',
]);

/**
 * Opening an invite without a seat: what the table is, and the ways in. Sit
 * down, watch, take a seat nobody sits in any more, or get one's own seat back
 * on another device.
 */
export function JoinCard({
  info,
  draft,
  onDraft,
  onJoin,
  onWatch,
  onClaim,
  claiming,
  reached,
  onCancel,
  onEnd,
  ending,
  problem,
}: {
  info: RoomInfo;
  draft: Draft;
  onDraft(draft: Draft): void;
  onJoin(as: Entrant): void;
  onWatch(as: Entrant): void;
  /** A seat nobody sits in needs a name; one's own only the table's password. */
  onClaim(seat: AwaySeat, as: Partial<Entrant>): void;
  /** The seat asked for, while the table hasn't answered. */
  claiming: AwaySeat | null;
  /** The request for a seat can get through. */
  reached: boolean;
  onCancel(): void;
  /** Ends the game everyone has left. */
  onEnd(key: { password?: string }): void;
  /** The table hasn't answered that yet. */
  ending: boolean;
  /** Why the last try was turned down. */
  problem: Refusal | null;
}) {
  const title = gameEntry(info.gameId)?.title ?? 'game';
  if (claiming !== null) {
    return (
      <Card title={title} info={info}>
        <p role="status">
          {!reached
            ? 'Connecting to the table…'
            : claiming.open
              ? `Waiting for the host to give you ${claiming.name}’s seat…`
              : `Waiting for someone at the table to let you in as ${claiming.name}…`}
        </p>
        <Button ref={focusOnce} variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </Card>
    );
  }

  const playing = info.phase === 'playing';
  const full = info.seats >= info.maxPlayers;
  const canJoin = !playing && !full;
  const empty = info.away.filter((seat) => seat.open);
  const away = info.away.filter((seat) => !seat.open);
  const entering = canJoin || info.watching || empty.length > 0;

  const name = zName.safeParse(draft.name);
  const password = zPassword.safeParse(draft.password);
  const key = info.password
    ? password.success
      ? { password: password.data }
      : null
    : {};
  const as = name.success && key !== null ? { name: name.data, ...key } : null;
  // Whoever sits down brings an owl; whoever watches has none.
  const seated = as === null ? null : { ...as, owl: draft.owl };
  const sitting = canJoin || empty.length > 0;

  const aboutPassword = problem !== null && ABOUT_PASSWORD.has(problem.code);
  // Once the host has turned the password off, there is nothing left to complain about.
  const complaint = aboutPassword && !info.password ? null : problem;

  return (
    <Card title={title} info={info}>
      {playing ? (
        <p>
          {info.deserted !== null
            ? `This game has already started, but nobody has been at the table for ${duration(info.deserted)}.`
            : info.watching
              ? 'This game has already started. You can sit down when this game ends.'
              : 'This game has already started.'}
        </p>
      ) : full ? (
        <p>This table is full.</p>
      ) : null}
      {entering || (info.password && away.length > 0) ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (as === null || seated === null) return;
            if (canJoin) onJoin(seated);
            else if (info.watching) onWatch(as);
          }}
        >
          {entering ? (
            <Field label="Your name">
              {(id) => (
                <NameInput
                  id={id}
                  value={draft.name}
                  onChange={(name) => onDraft({ ...draft, name })}
                />
              )}
            </Field>
          ) : null}
          {sitting ? (
            <OwlPicker owl={draft.owl} onChange={(owl) => onDraft({ ...draft, owl })} />
          ) : null}
          {info.password ? (
            <Field label="Table password">
              {(id) => (
                <PasswordInput
                  id={id}
                  value={draft.password}
                  onChange={(password) => onDraft({ ...draft, password })}
                  ref={aboutPassword ? focusOnce : undefined}
                  describedBy={aboutPassword ? PROBLEM : undefined}
                />
              )}
            </Field>
          ) : null}
          {complaint !== null && aboutPassword ? <Problem refusal={complaint} /> : null}
          {canJoin ? (
            <Button type="submit" disabled={as === null}>
              Join
            </Button>
          ) : null}
          {info.watching ? (
            <Button
              type={canJoin ? 'button' : 'submit'}
              variant={canJoin ? 'quiet' : 'primary'}
              disabled={as === null}
              onClick={canJoin ? () => as !== null && onWatch(as) : undefined}
            >
              {canJoin ? 'Just watch' : 'Watch'}
            </Button>
          ) : null}
          {empty.map((seat) => (
            <Button
              key={seat.id}
              variant="quiet"
              disabled={seated === null}
              onClick={() => seated !== null && onClaim(seat, seated)}
            >
              Take {seat.name}’s seat
            </Button>
          ))}
        </form>
      ) : null}
      {complaint !== null && !aboutPassword ? <Problem refusal={complaint} /> : null}
      {info.deserted !== null ? (
        <EndGame
          full={full}
          disabled={key === null}
          ending={ending}
          onEnd={() => key !== null && onEnd(key)}
        />
      ) : null}
      <AwaySeats
        seats={away}
        playing={playing}
        disabled={key === null}
        onClaim={(seat) => key !== null && onClaim(seat, key)}
      />
      {canJoin ? null : <HomeLink quiet={entering || away.length > 0} />}
    </Card>
  );
}

const PROBLEM = 'join-problem';

function Problem({ refusal }: { refusal: Refusal }) {
  return (
    <p id={PROBLEM} role="alert" className="text-[#ffb4a2]">
      {refusal.message}
    </p>
  );
}

function Card({
  title,
  info,
  children,
}: {
  title: string;
  info: RoomInfo;
  children: ReactNode;
}) {
  return (
    <Page>
      <BackLink />
      <Panel>
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-extrabold">Join a {title} table</h1>
          <p className="text-ink-muted">
            {info.seats} of {info.maxPlayers} seats taken
          </p>
        </div>
        {children}
      </Panel>
    </Page>
  );
}

const focusOnce = (element: HTMLElement | null) => element?.focus();

/** "25 minutes", "2 hours", "3 days": whole ones, rounded down. */
function duration(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const [count, unit] =
    minutes < 60
      ? [minutes, 'minute']
      : minutes < 24 * 60
        ? [Math.floor(minutes / 60), 'hour']
        : [Math.floor(minutes / (24 * 60)), 'day'];
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** The way out for a table everyone has left. It ends the others' game too: worth a second press. */
function EndGame({
  full,
  disabled,
  ending,
  onEnd,
}: {
  /** Every seat is somebody's, and stays theirs. */
  full: boolean;
  /** The table's password is still missing. */
  disabled: boolean;
  ending: boolean;
  onEnd(): void;
}) {
  const why = useId();
  const [asking, setAsking] = useState(false);
  const [kept, setKept] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <p id={why} className="text-ink-muted">
        You can end this game. Nobody wins it, and nobody’s cards are shown.
        {full ? null : ' Then you can sit down and start a new one.'}
      </p>
      {asking || ending ? (
        <div className="flex flex-wrap gap-3">
          <Button
            variant="quiet"
            className="flex-1"
            disabled={disabled}
            pending={ending}
            onClick={onEnd}
          >
            Yes, end it
          </Button>
          <Button
            ref={focusOnce}
            variant="quiet"
            className="flex-1"
            aria-describedby={why}
            onClick={() => {
              setAsking(false);
              setKept(true);
            }}
          >
            Keep it
          </Button>
        </div>
      ) : (
        <Button
          ref={kept ? focusOnce : null}
          variant="quiet"
          aria-describedby={why}
          disabled={disabled}
          onClick={() => setAsking(true)}
        >
          End this game
        </Button>
      )}
    </div>
  );
}

/** "Is one of these you?" A seat only shows here while its player is away. */
function AwaySeats({
  seats,
  playing,
  disabled,
  onClaim,
}: {
  seats: readonly AwaySeat[];
  playing: boolean;
  /** The table's password is still missing. */
  disabled: boolean;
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
              disabled={disabled}
              onClick={() => onClaim(seat)}
              className="justify-start! py-2"
            >
              <Avatar owl={seat.owl} name={seat.name} away />
              <span className="flex-1 text-left">{seat.name}</span>
              <span className="text-sm font-normal text-ink-muted">Offline</span>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
