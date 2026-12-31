import {
  DEFAULT_SETTINGS,
  type RoomSettings,
  zName,
  zPassword,
} from '@mh-tabletop/platform';
import { Button } from '@mh-tabletop/ui';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';

import { gameEntry } from '../games';
import { ApiError, createRoom } from '../room/api';
import { localSeatStore } from '../room/seats';
import { BackLink } from '../shell/BackLink';
import { Field, NameInput, Page, PasswordInput } from '../shell/form';
import { NotFound } from '../shell/NotFound';
import { OwlPicker, owlToStart } from '../shell/OwlPicker';
import { SettingsFields } from '../shell/SettingsFields';

/** Hosting: a name and the room settings, then a new table. */
export function NewTable({ gameId }: { gameId: string }) {
  const entry = gameEntry(gameId);
  const navigate = useNavigate();
  const [name, setName] = useState(() => localSeatStore(localStorage).lastName() ?? '');
  const [owl, setOwl] = useState(() => owlToStart());
  const [settings, setSettings] = useState<RoomSettings>({
    ...DEFAULT_SETTINGS,
    ...entry?.defaults,
  });
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  /** Why the last try failed: too many new tables, or anything else. */
  const [failed, setFailed] = useState<'busy' | 'other' | null>(null);
  if (entry === undefined) return <NotFound />;

  const parsedName = zName.safeParse(name);
  const parsedPassword = zPassword.safeParse(password);
  const passwordFits = password.trim() === '' || parsedPassword.success;

  return (
    <Page>
      <div className="flex flex-col gap-1">
        <BackLink />
        <h1 className="font-display text-3xl font-extrabold">New {entry.title} table</h1>
      </div>
      <form
        className="flex flex-col gap-7"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!parsedName.success || !passwordFits || busy) return;
          setBusy(true);
          setFailed(null);
          try {
            const room = await createRoom({
              gameId: entry.id,
              hostName: parsedName.data,
              hostOwl: owl,
              settings,
              ...(parsedPassword.success ? { password: parsedPassword.data } : {}),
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
            seats.setLastOwl(owl);
            await navigate({ to: '/play', hash: room.code });
          } catch (error) {
            setFailed(
              error instanceof ApiError && error.status === 429 ? 'busy' : 'other',
            );
            setBusy(false);
          }
        }}
      >
        <Field label="Your name">
          {(id) => <NameInput id={id} value={name} onChange={setName} />}
        </Field>
        <OwlPicker owl={owl} onChange={setOwl} />
        <SettingsFields
          settings={settings}
          onChange={setSettings}
          timers={entry.timers}
          options={entry.options}
          own={entry.settings}
        >
          <div className="flex flex-col gap-1.5">
            <Field label="Table password (optional)">
              {(id) => (
                <PasswordInput
                  id={id}
                  value={password}
                  onChange={setPassword}
                  describedBy={passwordFits ? undefined : 'password-rule'}
                />
              )}
            </Field>
            {passwordFits ? null : (
              <p id="password-rule" className="text-sm text-ink-muted">
                At least 4 characters
              </p>
            )}
          </div>
        </SettingsFields>
        {failed !== null ? (
          <p role="alert" className="text-[#ffb4a2]">
            {failed === 'busy'
              ? 'That’s a lot of new tables at once. Try again in a minute.'
              : 'Couldn’t create the table. Check your connection and try again.'}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={!parsedName.success || !passwordFits}
          pending={busy}
        >
          Create table
        </Button>
      </form>
    </Page>
  );
}
