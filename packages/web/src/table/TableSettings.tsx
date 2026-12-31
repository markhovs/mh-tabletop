import {
  type ClientMessage,
  type RoomSettings,
  type RoomView,
  zPassword,
} from '@mh-tabletop/platform';
import { Button, type Refusal } from '@mh-tabletop/ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import type { GameEntry } from '../games';
import { Field, PasswordInput } from '../shell/form';
import { SettingsFields, SettingsSummary } from '../shell/SettingsFields';

type SettingsMessage = Extract<ClientMessage, { t: 'settings' | 'password' }>;

/** The table's settings: the host's to change while no game is running, else read out. */
export function TableSettings({
  view,
  entry,
  connected,
  refusal,
  send,
}: {
  view: RoomView<unknown>;
  entry: Pick<GameEntry, 'timers' | 'options' | 'settings'>;
  /** Whether messages can reach the room right now. */
  connected: boolean;
  /** The last thing the room turned down. */
  refusal: Refusal | null;
  send(msg: SettingsMessage): void;
}) {
  const host = view.you !== null && view.you === view.hostSeatId;
  const playing = view.phase === 'playing';
  const players = playing ? view.players.length : view.seats.length;
  if (!host || playing) {
    return (
      <SettingsSummary
        settings={view.settings}
        options={entry.options}
        own={entry.settings}
        players={players}
        password={view.password}
      />
    );
  }
  return (
    <div className="flex flex-col gap-7">
      <ChosenSettings
        settings={view.settings}
        entry={entry}
        players={players}
        connected={connected}
        refusal={refusal}
        onChange={(settings) => send({ t: 'settings', settings })}
      >
        <PasswordSetting
          on={view.password}
          disabled={!connected}
          onSet={(password) => send({ t: 'password', password })}
        />
      </ChosenSettings>
    </div>
  );
}

/**
 * The settings as the host has chosen them. Each message carries them all, so a
 * change made before the room has answered the last one has to build on it.
 */
function ChosenSettings({
  settings,
  entry,
  players,
  connected,
  refusal,
  onChange,
  children,
}: {
  settings: RoomSettings;
  entry: Pick<GameEntry, 'timers' | 'options' | 'settings'>;
  players: number;
  connected: boolean;
  refusal: Refusal | null;
  onChange(settings: RoomSettings): void;
  children: ReactNode;
}) {
  /**
   * Sent, and not yet the room's. Void once the room turns something down, or
   * the connection goes: it may never have arrived.
   */
  const [sent, setSent] = useState<{
    settings: RoomSettings;
    refusal: Refusal | null;
  } | null>(null);
  const answered =
    sent !== null &&
    (!connected || sent.refusal !== refusal || same(sent.settings, settings));
  if (answered) setSent(null);
  return (
    <SettingsFields
      settings={sent === null || answered ? settings : sent.settings}
      onChange={(chosen) => {
        setSent({ settings: chosen, refusal });
        onChange(chosen);
      }}
      timers={entry.timers}
      options={entry.options}
      own={entry.settings}
      players={players}
      disabled={!connected}
    >
      {children}
    </SettingsFields>
  );
}

const same = (a: RoomSettings, b: RoomSettings) =>
  JSON.stringify(a) === JSON.stringify(b);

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
