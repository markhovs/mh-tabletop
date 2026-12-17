import { DEFAULT_SETTINGS, type RoomSettings, zName } from '@mh-tabletop/platform';
import { Button } from '@mh-tabletop/ui';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';

import { roomsUrl } from '../config';
import { gameEntry } from '../games';
import { createRoom } from '../room/api';
import { localSeatStore } from '../room/seats';
import { Field, NameInput, Page } from '../shell/form';
import { NotFound } from '../shell/NotFound';
import { SettingsFields } from '../shell/SettingsFields';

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

  return (
    <Page>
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
          {(id) => <NameInput id={id} value={name} onChange={setName} />}
        </Field>
        <SettingsFields
          settings={settings}
          onChange={setSettings}
          timers={entry.timers}
          options={entry.options}
        />
        {failed ? (
          <p role="alert" className="text-[#ffb4a2]">
            Couldn’t create the table. Check your connection and try again.
          </p>
        ) : null}
        <Button type="submit" disabled={!parsedName.success} pending={busy}>
          Create table
        </Button>
      </form>
    </Page>
  );
}
