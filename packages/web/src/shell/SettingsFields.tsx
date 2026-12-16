import { DISCONNECT_GRACE, type RoomSettings, TURN_TIMERS } from '@mh-tabletop/platform';

import { Field, Select } from './form';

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
  disabled = false,
}: {
  settings: RoomSettings;
  onChange(settings: RoomSettings): void;
  /** Whether this game supports turn timers. */
  timers: boolean;
  disabled?: boolean;
}) {
  const set = (patch: Partial<RoomSettings>) => onChange({ ...settings, ...patch });
  return (
    <>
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
              set({ disconnectGraceSec: Number(v) as RoomSettings['disconnectGraceSec'] })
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
      {/* Game options go here once a game has any. */}
    </>
  );
}

/** The room settings as plain lines, for everyone but the host. */
export function SettingsSummary({ settings }: { settings: RoomSettings }) {
  return (
    <ul className="flex flex-col gap-1 text-sm text-ink-muted">
      <li>Turn timer: {timerLabel(settings.turnTimerSec)}</li>
      <li>If someone drops out: {GRACE_LABELS[settings.disconnectGraceSec]}</li>
      <li>Seat order: {orderLabel(settings.seatOrder)}</li>
    </ul>
  );
}
