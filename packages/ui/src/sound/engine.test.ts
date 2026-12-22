import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createSoundEngine } from './engine';

/** Web Audio is missing from some test browsers (WebKit on Windows); real ones have it. */
const audible = typeof OfflineAudioContext !== 'undefined';
const RATE = 8000;

/** Plays a steady tone into `into` for a second and says how loud the end of it was. */
async function loudness(
  engine: ReturnType<typeof createSoundEngine>,
  into: 'effects' | 'music',
  change?: () => void,
) {
  const { context } = engine;
  if (!(context instanceof OfflineAudioContext)) throw new Error('not rendered offline');
  const tone = context.createConstantSource();
  const node = engine[into];
  if (node === null) throw new Error('no sound');
  tone.connect(node);
  tone.start(0);
  change?.();
  const rendered = await context.startRendering();
  const samples = rendered.getChannelData(0);
  return samples[samples.length - 1] ?? 0;
}

describe('the sound engine', () => {
  beforeEach(() => localStorage.clear());

  it('stays silent and harmless where there is no Web Audio', () => {
    const engine = createSoundEngine({ storage: localStorage, makeContext: () => null });
    engine.unlock();
    engine.want(['/nothing.mp3']);
    expect(engine.context).toBeNull();
    expect(engine.effects).toBeNull();
    expect(engine.buffer('/nothing.mp3')).toBeNull();
    engine.change({ muted: true });
    expect(engine.settings().muted).toBe(true);
  });

  it('fetches its files behind everything the page needs to be seen', () => {
    const fetched = vi.spyOn(window, 'fetch').mockResolvedValue(new Response());
    createSoundEngine({ storage: localStorage }).want(['/later.mp3']);
    expect(fetched).toHaveBeenCalledExactlyOnceWith('/later.mp3', { priority: 'low' });
    fetched.mockRestore();
  });

  it('has no sound before the first tap or key', () => {
    const engine = createSoundEngine({ storage: localStorage });
    expect(engine.context).toBeNull();
  });

  it.runIf(typeof AudioContext !== 'undefined')('starts its sound on a tap', async () => {
    const engine = createSoundEngine({ storage: localStorage });
    const button = document.createElement('button');
    button.textContent = 'Tap';
    button.addEventListener('pointerdown', () => engine.unlock());
    document.body.append(button);
    await userEvent.click(button);
    expect(engine.context).toBeInstanceOf(AudioContext);
    await expect.poll(() => engine.context?.state).toBe('running');
    button.remove();
  });

  it('tells its listeners when sound becomes possible and when settings change', () => {
    const engine = createSoundEngine({
      storage: localStorage,
      makeContext: () => (audible ? new OfflineAudioContext(1, RATE, RATE) : null),
    });
    let told = 0;
    engine.subscribe(() => {
      told += 1;
    });
    engine.unlock();
    engine.change({ volume: 0.5 });
    expect(told).toBe(audible ? 2 : 1);
  });

  it('remembers its settings on the device', () => {
    createSoundEngine({ storage: localStorage }).change({ volume: 0.4, music: false });
    expect(createSoundEngine({ storage: localStorage }).settings()).toEqual({
      volume: 0.4,
      muted: false,
      music: false,
    });
  });

  describe.runIf(audible)('with Web Audio', () => {
    const offline = (settings = {}) => {
      createSoundEngine({ storage: localStorage }).change(settings);
      const engine = createSoundEngine({
        storage: localStorage,
        makeContext: () => new OfflineAudioContext(1, RATE, RATE),
      });
      engine.unlock();
      return engine;
    };

    it('plays at the square of the volume, so the slider sounds even', async () => {
      expect(await loudness(offline({ volume: 1 }), 'effects')).toBeCloseTo(1);
      expect(await loudness(offline({ volume: 0.5 }), 'effects')).toBeCloseTo(0.25);
    });

    it('is silent when muted, music and all', async () => {
      expect(await loudness(offline({ muted: true }), 'effects')).toBe(0);
      expect(await loudness(offline({ muted: true }), 'music')).toBe(0);
    });

    it('silences only the music when music is off', async () => {
      expect(await loudness(offline({ volume: 1, music: false }), 'music')).toBe(0);
      expect(await loudness(offline({ volume: 1, music: false }), 'effects')).toBeCloseTo(
        1,
      );
    });

    it('follows a change made while it plays', async () => {
      const engine = offline({ volume: 1 });
      expect(
        await loudness(engine, 'effects', () => engine.change({ muted: true })),
      ).toBeCloseTo(0);
    });

    it('fetches wanted files and has them ready to play', async () => {
      const engine = offline();
      const wav = silence(RATE / 10);
      const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
      engine.want([url]);
      await expect.poll(() => engine.buffer(url)?.duration).toBeCloseTo(0.1);
      URL.revokeObjectURL(url);
    });

    it('tries a file again that could not be fetched the first time', async () => {
      const engine = offline();
      const fetch = vi.spyOn(globalThis, 'fetch');
      onTestFinished(() => fetch.mockRestore());
      fetch.mockRejectedValueOnce(new TypeError('offline'));
      fetch.mockResolvedValueOnce(new Response(silence(RATE / 10)));
      engine.want(['/later.wav']);
      await new Promise((done) => setTimeout(done, 50));
      expect(engine.buffer('/later.wav')).toBeNull();
      engine.want(['/later.wav']);
      await expect.poll(() => engine.buffer('/later.wav')?.duration).toBeCloseTo(0.1);
      engine.want(['/later.wav']);
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('lets a missing file be missing', async () => {
      const engine = offline();
      engine.want(['/no-such-sound.mp3']);
      await new Promise((done) => setTimeout(done, 200));
      expect(engine.buffer('/no-such-sound.mp3')).toBeNull();
    });
  });
});

/** A short silent WAV file, `frames` long at the test rate. */
function silence(frames: number): ArrayBuffer {
  const data = new DataView(new ArrayBuffer(44 + frames * 2));
  const text = (at: number, value: string) => {
    for (let i = 0; i < value.length; i++) data.setUint8(at + i, value.charCodeAt(i));
  };
  text(0, 'RIFF');
  data.setUint32(4, 36 + frames * 2, true);
  text(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, RATE, true);
  data.setUint32(28, RATE * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  text(36, 'data');
  data.setUint32(40, frames * 2, true);
  return data.buffer;
}
