import { beforeEach, describe, expect, it } from 'vitest';

import { DEFAULT_SOUND, readSound, writeSound } from './settings';

describe('sound settings', () => {
  beforeEach(() => localStorage.clear());

  it('start at the defaults', () => {
    expect(readSound(localStorage)).toEqual(DEFAULT_SOUND);
    expect(DEFAULT_SOUND).toEqual({ volume: 0.8, muted: false, music: true });
  });

  it('are remembered on the device', () => {
    writeSound(localStorage, { volume: 0.35, muted: true, music: false });
    expect(readSound(localStorage)).toEqual({ volume: 0.35, muted: true, music: false });
  });

  it('keep what is sound of a damaged entry and default the rest', () => {
    localStorage.setItem(
      'owlgames:sound',
      JSON.stringify({ volume: 7, muted: true, music: 'yes' }),
    );
    expect(readSound(localStorage)).toEqual({ volume: 0.8, muted: true, music: true });
    localStorage.setItem('owlgames:sound', '{not json');
    expect(readSound(localStorage)).toEqual(DEFAULT_SOUND);
  });

  it('fall back to the defaults without storage', () => {
    expect(readSound(null)).toEqual(DEFAULT_SOUND);
    expect(() => writeSound(null, DEFAULT_SOUND)).not.toThrow();
  });
});
