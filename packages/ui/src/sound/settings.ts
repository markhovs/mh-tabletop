const KEY = 'owlgames:sound';

/** How this device plays a table's sound. */
export interface SoundSettings {
  /** From 0 to 1. */
  volume: number;
  muted: boolean;
  /** Whether a game may play music, such as a piano in the background. */
  music: boolean;
}

export const DEFAULT_SOUND: SoundSettings = { volume: 0.8, muted: false, music: true };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function parse(text: string | null): unknown {
  try {
    return text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

/** What `storage` remembers, field by field, with the default for anything missing or damaged. */
export function readSound(storage: Storage | null): SoundSettings {
  const kept = parse(storage?.getItem(KEY) ?? null);
  if (!isRecord(kept)) return DEFAULT_SOUND;
  const { volume, muted, music } = kept;
  return {
    volume:
      typeof volume === 'number' && volume >= 0 && volume <= 1
        ? volume
        : DEFAULT_SOUND.volume,
    muted: typeof muted === 'boolean' ? muted : DEFAULT_SOUND.muted,
    music: typeof music === 'boolean' ? music : DEFAULT_SOUND.music,
  };
}

/** Remembers `settings` where it can; a full or closed storage forgets them with the page. */
export function writeSound(storage: Storage | null, settings: SoundSettings): void {
  try {
    storage?.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private windows may refuse to keep anything: the settings still hold for this page.
  }
}
