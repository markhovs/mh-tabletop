import { readSound, type SoundSettings, writeSound } from './settings';

/**
 * One page's sound: the frame owns the volume and the switches, a game brings
 * its own sounds and plays them into `effects` or `music`.
 */
export interface SoundEngine {
  /** Null until the first tap or key on the page, and where the browser has no Web Audio. */
  readonly context: BaseAudioContext | null;
  /** Where a game plays its sounds, and its music; null while there is no context. */
  readonly effects: AudioNode | null;
  readonly music: AudioNode | null;
  /** Called from a tap or a key: browsers only let sound start from one. */
  unlock(): void;
  /** Fetches these files now, to be ready once there is sound; again if it failed before. */
  want(urls: readonly string[]): void;
  /** A wanted file, once it is fetched and ready to play. */
  buffer(url: string): AudioBuffer | null;
  settings(): SoundSettings;
  change(settings: Partial<SoundSettings>): void;
  /** Called when the settings change, and when sound becomes possible. */
  subscribe(listener: () => void): () => void;
}

/** How quickly a level follows a change, in seconds: soon, without a click. */
const EASE = 0.03;

/** Loudness is heard by its square, so the slider's middle sounds like the middle. */
const levelOf = ({ volume, muted }: SoundSettings) => (muted ? 0 : volume ** 2);

/** On an iPhone, the ringer switch silences the page, as it does games. */
function asAmbient() {
  if (!('audioSession' in navigator)) return;
  const session: unknown = navigator.audioSession;
  if (typeof session === 'object' && session !== null)
    Reflect.set(session, 'type', 'ambient');
}

const browserContext = () =>
  typeof AudioContext === 'undefined'
    ? null
    : new AudioContext({ latencyHint: 'interactive' });

function safeStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

export function createSoundEngine({
  storage = safeStorage(),
  makeContext = browserContext,
}: {
  storage?: Storage | null;
  makeContext?: () => BaseAudioContext | null;
} = {}): SoundEngine {
  let settings = readSound(storage);
  let context: BaseAudioContext | null = null;
  let master: GainNode | null = null;
  let effects: GainNode | null = null;
  let music: GainNode | null = null;
  const listeners = new Set<() => void>();
  const bytes = new Map<string, Promise<ArrayBuffer | null>>();
  const ready = new Map<string, AudioBuffer>();
  const decoding = new Set<string>();

  const tell = () => {
    for (const listener of listeners) listener();
  };

  const decode = (url: string) => {
    const audio = context;
    const fetched = bytes.get(url);
    if (audio === null || fetched === undefined || decoding.has(url) || ready.has(url))
      return;
    decoding.add(url);
    fetched
      .then((data) => (data === null ? null : audio.decodeAudioData(data)))
      .then(
        (decoded) => {
          if (decoded !== null) ready.set(url, decoded);
        },
        () => undefined,
      )
      .finally(() => decoding.delete(url));
  };

  const level = (node: GainNode | null, value: number) => {
    if (node === null || context === null) return;
    node.gain.setTargetAtTime(value, context.currentTime, EASE);
  };

  const live = () => (context instanceof AudioContext ? context : null);

  const onVisibility = () => {
    const audio = live();
    if (audio === null) return;
    if (document.hidden) void audio.suspend();
    else void audio.resume();
  };

  return {
    get context() {
      return context;
    },
    get effects() {
      return effects;
    },
    get music() {
      return music;
    },
    unlock() {
      if (context !== null) {
        if (!document.hidden) void live()?.resume();
        return;
      }
      const made = makeContext();
      if (made === null) return;
      asAmbient();
      context = made;
      master = made.createGain();
      master.gain.value = levelOf(settings);
      master.connect(made.destination);
      effects = made.createGain();
      effects.connect(master);
      music = made.createGain();
      music.gain.value = settings.music ? 1 : 0;
      music.connect(master);
      document.addEventListener('visibilitychange', onVisibility);
      void live()?.resume();
      for (const url of bytes.keys()) decode(url);
      tell();
    },
    want(urls) {
      for (const url of urls) {
        if (!bytes.has(url)) {
          bytes.set(
            url,
            // The table comes first; sounds are for later.
            fetch(url, { priority: 'low' })
              .then((response) => (response.ok ? response.arrayBuffer() : null))
              .catch(() => null)
              .then((data) => {
                // Whoever wants it next tries again.
                if (data === null) bytes.delete(url);
                return data;
              }),
          );
        }
        decode(url);
      }
    },
    buffer: (url) => ready.get(url) ?? null,
    settings: () => settings,
    change(changed) {
      settings = { ...settings, ...changed };
      writeSound(storage, settings);
      level(master, levelOf(settings));
      level(music, settings.music ? 1 : 0);
      tell();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
