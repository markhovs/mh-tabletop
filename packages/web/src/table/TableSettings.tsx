import { type ClientMessage, type RoomView, zPassword } from '@mh-tabletop/platform';
import { Button } from '@mh-tabletop/ui';
import { useEffect, useRef, useState } from 'react';

import type { GameEntry } from '../games';
import { Field, PasswordInput } from '../shell/form';
import { SettingsFields, SettingsSummary } from '../shell/SettingsFields';

type SettingsMessage = Extract<ClientMessage, { t: 'settings' | 'password' }>;

/** The table's settings: the host's to change while no game is running, else read out. */
export function TableSettings({
  view,
  entry,
  connected,
  send,
}: {
  view: RoomView<unknown>;
  entry: Pick<GameEntry, 'timers' | 'options'>;
  /** Whether messages can reach the room right now. */
  connected: boolean;
  send(msg: SettingsMessage): void;
}) {
  const host = view.you !== null && view.you === view.hostSeatId;
  if (!host || view.phase === 'playing') {
    return (
      <SettingsSummary
        settings={view.settings}
        options={entry.options}
        password={view.password}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <SettingsFields
        settings={view.settings}
        onChange={(settings) => send({ t: 'settings', settings })}
        timers={entry.timers}
        options={entry.options}
        disabled={!connected}
      />
      <PasswordSetting
        on={view.password}
        disabled={!connected}
        onSet={(password) => send({ t: 'password', password })}
      />
    </div>
  );
}

/** Sends a password only once it is typed out and saved: newcomers need it from then on. */
function PasswordSetting({
  on,
  disabled,
  onSet,
}: {
  on: boolean;
  disabled: boolean;
  onSet(password: string | null): void;
}) {
  /** What has been typed, or `null` while the field is closed. */
  const [typed, setTyped] = useState<string | null>(null);
  const typing = typed !== null;
  const field = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  // The focus follows the field as it opens, and goes back to the button after.
  const wasTyping = useRef(false);
  useEffect(() => {
    if (typing) field.current?.focus();
    else if (wasTyping.current) opener.current?.focus();
    wasTyping.current = typing;
  }, [typing]);

  if (typed !== null) {
    const parsed = zPassword.safeParse(typed);
    return (
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!parsed.success || disabled) return;
          onSet(parsed.data);
          setTyped(null);
        }}
      >
        <Field label="New table password">
          {(id) => (
            <PasswordInput
              id={id}
              value={typed}
              onChange={setTyped}
              describedBy="new-password-rule"
              ref={field}
            />
          )}
        </Field>
        <p id="new-password-rule" className="text-sm text-ink-muted">
          At least 4 characters. Tell your friends: the invite doesn’t show it.
        </p>
        <div className="flex gap-3">
          <Button type="submit" disabled={disabled || !parsed.success}>
            Save
          </Button>
          <Button variant="quiet" onClick={() => setTyped(null)}>
            Cancel
          </Button>
        </div>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm font-semibold text-ink-muted">
        Table password: {on ? 'On' : 'Off'}
      </p>
      <div className="flex gap-3">
        <Button
          ref={opener}
          variant="quiet"
          disabled={disabled}
          onClick={() => setTyped('')}
        >
          {on ? 'Change' : 'Set a password'}
        </Button>
        {on ? (
          <Button variant="quiet" disabled={disabled} onClick={() => onSet(null)}>
            Turn off
          </Button>
        ) : null}
      </div>
    </div>
  );
}
