import {
  DEFAULT_SETTINGS,
  DISCONNECT_GRACE,
  type RoomSettings,
  TURN_TIMERS,
  zName,
} from '@mh-tabletop/platform';
import { Button } from '@mh-tabletop/ui';
import { useNavigate } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';

import { roomsUrl } from '../config';
import { gameEntry } from '../games';
import { createRoom } from '../room/api';
import { localSeatStore } from '../room/seats';
import { NotFound } from '../shell/NotFound';

const GRACE_LABELS: Record<(typeof DISCONNECT_GRACE)[number], string> = {
  0: 'Wait for them',
  60: 'Play for them after 1 min',
  180: 'Play for them after 3 min',
};

/** Hosting: a name and the room settings, then a new table. */
export function NewTable({ gameId }: { gameId: string }) {
  const entry = gameEntry(gameId);
  const navigate = useNavigate();
  const [name, setName] = useState(() => localSeatStore(localStorage).lastName() ?? '');
  const [settings, setSettings] = useState<RoomSettings>(DEFAULT_SETTINGS);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (entry === undefined) return <NotFound />;

  const parsedName = zName.safeParse(name);
  const set = (patch: Partial<RoomSettings>) => setSettings((s) => ({ ...s, ...patch }));

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-10">
      <h1 className="font-display text-3xl font-extrabold">New {entry.title} table</h1>
      <form
        className="flex flex-col gap-5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!parsedName.success || busy) return;
          setBusy(true);
          setFailed(false);
          try {
            const room = await createRoom(roomsUrl(), {
              gameId: entry.id,
              hostName: parsedName.data,
              settings,
            });
            const seats = localSeatStore(localStorage);
            seats.put({
              code: room.code,
              gameId: entry.id,
              seatId: room.seatId,
              seatSecret: room.seatSecret,
              name: parsedName.data,
              savedAt: Date.now(),
            });
            seats.setLastName(parsedName.data);
            await navigate({ to: '/play', hash: room.code });
          } catch {
            setFailed(true);
            setBusy(false);
          }
        }}
      >
        <Field label="Your name">
          {(id) => (
            <input
              id={id}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={40}
              autoComplete="nickname"
              className="min-h-11 rounded-xl border border-ink/20 bg-black/25 px-3 text-ink focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
            />
          )}
        </Field>
        <Field label="Turn timer">
          {(id) => (
            <Select
              id={id}
              value={String(settings.turnTimerSec)}
              disabled={!entry.timers}
              onChange={(v) =>
                set({ turnTimerSec: Number(v) as RoomSettings['turnTimerSec'] })
              }
              options={TURN_TIMERS.map((s) => [
                String(s),
                s === 0 ? 'Off' : `${s} seconds`,
              ])}
            />
          )}
        </Field>
        <Field label="If someone drops out">
          {(id) => (
            <Select
              id={id}
              value={String(settings.disconnectGraceSec)}
              onChange={(v) =>
                set({
                  disconnectGraceSec: Number(v) as RoomSettings['disconnectGraceSec'],
                })
              }
              options={DISCONNECT_GRACE.map((s) => [String(s), GRACE_LABELS[s]])}
            />
          )}
        </Field>
        <Field label="Seat order">
          {(id) => (
            <Select
              id={id}
              value={settings.seatOrder}
              onChange={(v) => set({ seatOrder: v === 'random' ? 'random' : 'joined' })}
              options={[
                ['joined', 'As people join'],
                ['random', 'Shuffled at the start'],
              ]}
            />
          )}
        </Field>
        {/* Game options go here once a game has any. */}
        {failed ? (
          <p role="alert" className="text-[#ffb4a2]">
            Couldn’t create the table. Check your connection and try again.
          </p>
        ) : null}
        <Button type="submit" disabled={!parsedName.success} pending={busy}>
          Create table
        </Button>
      </form>
    </main>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: (id: string) => ReactNode;
}) {
  const id = `field-${label.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink/85">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

function Select({
  id,
  value,
  onChange,
  options,
  disabled = false,
}: {
  id: string;
  value: string;
  onChange(value: string): void;
  options: ReadonlyArray<readonly [string, string]>;
  disabled?: boolean;
}) {
  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className="min-h-11 rounded-xl border border-ink/20 bg-felt-3 px-3 text-ink focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none disabled:opacity-50"
    >
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  );
}
