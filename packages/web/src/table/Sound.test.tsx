import { soundEngine } from '@mh-tabletop/ui';
import { beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { MuteButton, SoundPanel } from './Sound';

beforeEach(() => soundEngine().change({ volume: 0.8, muted: false, music: true }));

describe('the mute button', () => {
  it('silences the table with one tap, and brings it back with the next', async () => {
    await render(<MuteButton />);
    const mute = page.getByRole('button', { name: 'Mute sound' });
    await expect.element(mute).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(mute);
    await expect.element(mute).toHaveAttribute('aria-pressed', 'true');
    expect(soundEngine().settings().muted).toBe(true);
    await userEvent.click(mute);
    expect(soundEngine().settings().muted).toBe(false);
  });

  it('is remembered on the device', async () => {
    await render(<MuteButton />);
    await userEvent.click(page.getByRole('button', { name: 'Mute sound' }));
    expect(JSON.parse(localStorage.getItem('owlgames:sound') ?? '{}')).toMatchObject({
      muted: true,
    });
  });
});

describe('the sound panel', () => {
  it('sets the volume, and turning it up brings back muted sound', async () => {
    soundEngine().change({ muted: true });
    await render(<SoundPanel />);
    const volume = page.getByRole('slider', { name: 'Volume' });
    await expect.element(volume).toHaveValue('0.8');
    await userEvent.fill(volume, '0.4');
    expect(soundEngine().settings()).toMatchObject({ volume: 0.4, muted: false });
  });

  it('turns the music off and on', async () => {
    await render(<SoundPanel />);
    const music = page.getByRole('checkbox', { name: 'Music' });
    await expect.element(music).toBeChecked();
    await userEvent.click(music);
    expect(soundEngine().settings().music).toBe(false);
  });

  it('mutes everything', async () => {
    await render(<SoundPanel />);
    await userEvent.click(page.getByRole('checkbox', { name: 'Mute' }));
    expect(soundEngine().settings().muted).toBe(true);
  });
});
