import {
  DISCONNECT_GRACE,
  type GameOption,
  type OptionValue,
  optionValue,
  type RoomSettings,
  TURN_TIMERS,
} from '@mh-tabletop/platform';
import type { ReactNode } from 'react';

import type { GameEntry } from '../games';
import { Field, Group, hintOf, Select, Toggle } from './form';
import { OwnFields, OwnSummary } from './OwnSettings';

const GRACE_LABELS: Record<(typeof DISCONNECT_GRACE)[number], string> = {
  0: 'Wait for them',
  60: 'Play for them after 1 min',
  180: 'Play for them after 3 min',
};

const timerLabel = (s: RoomSettings['turnTimerSec']) =>
  s === 0 ? 'Off' : `${s} seconds`;
const orderLabel = (o: RoomSettings['seatOrder']) =>
  o === 'random' ? 'Shuffled at the start' : 'As people join';

/** The room settings as controls, for the host. */
export function SettingsFields({
  settings,
  onChange,
  timers,
  options,
  own,
  players = null,
  disabled = false,
  children,
}: {
  settings: RoomSettings;
  onChange(settings: RoomSettings): void;
  /** Whether this game supports turn timers. */
  timers: boolean;
  /** What this game lets the host choose. */
  options: readonly GameOption[];
  /** The game's own form for that, if it has one. */
  own?: GameEntry['settings'] | undefined;
  /** How many are at the table; `null` while there is no table yet. */
  players?: number | null;
  disabled?: boolean;
  /** What else there is to set about the table, such as its password. */
  children?: ReactNode;
}) {
  const set = (patch: Partial<RoomSettings>) => onChange({ ...settings, ...patch });
  const plain =
    options.length === 0 ? null : (
      <Group name="Game">
        {options.map((option) => (
          <OptionField
            key={option.key}
            option={option}
            value={optionValue(option, settings.options)}
            disabled={disabled}
            onChange={(value) =>
              set({ options: { ...settings.options, [option.key]: value } })
            }
          />
        ))}
      </Group>
    );
  return (
    <>
      {own === undefined ? null : (
        <OwnFields
          load={own}
          plain={plain}
          options={settings.options}
          players={players}
          disabled={disabled}
          onChange={(chosen) => set({ options: chosen })}
        />
      )}
      <Group name="Table">
        <Field label="Turn timer">
          {(id) => (
            <Select
              id={id}
              value={String(settings.turnTimerSec)}
              disabled={disabled || !timers}
              onChange={(v) =>
                set({ turnTimerSec: Number(v) as RoomSettings['turnTimerSec'] })
              }
              options={TURN_TIMERS.map((s) => [String(s), timerLabel(s)])}
            />
          )}
        </Field>
        <Field label="If someone drops out">
          {(id) => (
            <Select
              id={id}
              value={String(settings.disconnectGraceSec)}
              disabled={disabled}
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
              disabled={disabled}
              onChange={(v) => set({ seatOrder: v === 'random' ? 'random' : 'joined' })}
              options={[
                ['joined', orderLabel('joined')],
                ['random', orderLabel('random')],
              ]}
            />
          )}
        </Field>
        <Toggle
          label="Friends can watch"
          checked={settings.watching}
          onChange={(watching) => set({ watching })}
          disabled={disabled}
        />
        {children}
      </Group>
      {own === undefined ? plain : null}
    </>
  );
}

function OptionField({
  option,
  value,
  onChange,
  disabled,
}: {
  option: GameOption;
  value: OptionValue;
  onChange(value: OptionValue): void;
  disabled: boolean;
}) {
  if (option.kind === 'toggle') {
    return (
      <Toggle
        label={option.label}
        hint={option.hint}
        checked={value === true}
        onChange={onChange}
        disabled={disabled}
      />
    );
  }
  return (
    <Field label={option.label} hint={option.hint}>
      {(id) => (
        <Select
          id={id}
          value={String(value)}
          describedBy={option.hint === undefined ? undefined : hintOf(id)}
          disabled={disabled}
          onChange={(chosen) => {
            const choice = option.choices.find((c) => String(c.value) === chosen);
            if (choice !== undefined) onChange(choice.value);
          }}
          options={option.choices.map((c) => [String(c.value), c.label])}
        />
      )}
    </Field>
  );
}

const optionLabel = (option: GameOption, value: OptionValue): string =>
  option.kind === 'toggle'
    ? value === true
      ? 'On'
      : 'Off'
    : (option.choices.find((c) => c.value === value)?.label ?? String(value));

const LINES = 'flex flex-col gap-1 text-sm text-ink-muted';

/** The room settings as plain lines, for everyone but the host. */
export function SettingsSummary({
  settings,
  options,
  own,
  players = 0,
  password,
}: {
  settings: RoomSettings;
  options: readonly GameOption[];
  /** The game's own form for them, if it has one. */
  own?: GameEntry['settings'] | undefined;
  /** How many are at the table. */
  players?: number;
  /** The table has a password. */
  password: boolean;
}) {
  const plain =
    options.length === 0 ? null : (
      <ul className={LINES}>
        {options.map((option) => (
          <li key={option.key}>
            {option.label}: {optionLabel(option, optionValue(option, settings.options))}
          </li>
        ))}
      </ul>
    );
  return (
    <div className="flex flex-col gap-1">
      {own === undefined ? null : (
        <OwnSummary
          load={own}
          plain={plain}
          options={settings.options}
          players={players}
        />
      )}
      <ul className={LINES}>
        <li>Turn timer: {timerLabel(settings.turnTimerSec)}</li>
        <li>If someone drops out: {GRACE_LABELS[settings.disconnectGraceSec]}</li>
        <li>Seat order: {orderLabel(settings.seatOrder)}</li>
        <li>Watching: {settings.watching ? 'Allowed' : 'Off'}</li>
        <li>Table password: {password ? 'On' : 'Off'}</li>
      </ul>
      {own === undefined ? plain : null}
    </div>
  );
}
