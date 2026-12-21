import { Button, useSound } from '@mh-tabletop/ui';
import { useId } from 'react';

import { Toggle } from '../shell/form';

/** One tap silences the table, and the next brings it back. */
export function MuteButton() {
  const { settings, change } = useSound();
  const { muted } = settings;
  return (
    <Button
      variant="quiet"
      aria-label="Mute sound"
      aria-pressed={muted}
      onClick={() => change({ muted: !muted })}
      className="px-3!"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-5"
      >
        <path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z" />
        {muted ? (
          <path d="m16 9.5 5 5m0-5-5 5" />
        ) : (
          <path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
        )}
      </svg>
    </Button>
  );
}

/** How loud the table is on this device, and whether games may play music. */
export function SoundPanel() {
  const { settings, change } = useSound();
  const volumeId = useId();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={volumeId} className="text-sm font-semibold text-ink-muted">
          Volume
        </label>
        <input
          id={volumeId}
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.volume}
          aria-valuetext={`${Math.round(settings.volume * 100)}%`}
          onChange={(event) =>
            change({ volume: Number(event.target.value), muted: false })
          }
          className="h-11 w-full accent-accent focus-visible:ring-4 focus-visible:ring-accent/50 focus-visible:outline-none"
        />
      </div>
      <Toggle
        label="Music"
        hint="Background music, in games that have it."
        checked={settings.music}
        onChange={(music) => change({ music })}
      />
      <Toggle
        label="Mute"
        checked={settings.muted}
        onChange={(muted) => change({ muted })}
      />
    </div>
  );
}
