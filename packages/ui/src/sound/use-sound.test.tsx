import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { soundEngine, useSound, useSoundUnlock } from './use-sound';

function Volume() {
  const { settings, change } = useSound();
  return (
    <button type="button" onClick={() => change({ volume: 0.2 })}>
      Volume {settings.volume}
    </button>
  );
}

function Unlocks() {
  useSoundUnlock();
  return <button type="button">Somewhere</button>;
}

describe('sound in React', () => {
  beforeEach(() => localStorage.clear());

  it('is one engine for the whole page', () => {
    expect(soundEngine()).toBe(soundEngine());
  });

  it('shows the settings as they change', async () => {
    await render(<Volume />);
    await userEvent.click(page.getByRole('button'));
    await expect.element(page.getByRole('button')).toHaveTextContent('Volume 0.2');
  });

  it('asks again as a finger lifts: a touch only counts for the browser then', async () => {
    await render(<Unlocks />);
    const unlock = vi.spyOn(soundEngine(), 'unlock').mockReturnValue();
    onTestFinished(() => unlock.mockRestore());
    window.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch' }));
    expect(unlock).toHaveBeenCalledOnce();
  });

  it.runIf(typeof AudioContext !== 'undefined')(
    'starts the sound on the first tap anywhere',
    async () => {
      await render(<Unlocks />);
      await userEvent.click(page.getByRole('button', { name: 'Somewhere' }));
      await expect.poll(() => soundEngine().context?.state).toBe('running');
    },
  );
});
