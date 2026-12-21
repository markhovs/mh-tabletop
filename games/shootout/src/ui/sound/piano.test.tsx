import { soundEngine } from '@mh-tabletop/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';

import { BETWEEN, FIRST } from './pianist';
import { usePiano } from './play';

function Saloon({ open }: { open: boolean }) {
  usePiano(open);
  return (
    <button type="button" onClick={() => soundEngine().unlock()}>
      Come in
    </button>
  );
}

/** Waits a frame: the clock that is faked here is the one for timers, not for frames. */
const frame = () => new Promise((done) => requestAnimationFrame(done));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// WebKit on Windows has no Web Audio; on every device people use, there is.
describe.runIf(typeof AudioContext !== 'undefined')('the saloon’s piano', () => {
  it('plays now and then while the game is on, and stops when it is over', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const keys = vi.spyOn(OscillatorNode.prototype, 'start');
    const screen = await render(<Saloon open />);
    await userEvent.click(screen.getByRole('button'));
    while (soundEngine().context?.state !== 'running') await frame();

    expect(keys).not.toHaveBeenCalled();
    vi.advanceTimersByTime(FIRST.to);
    const tune = keys.mock.calls.length;
    expect(tune).toBeGreaterThan(40);

    await screen.rerender(<Saloon open={false} />);
    vi.advanceTimersByTime(10 * (30_000 + BETWEEN.to));
    expect(keys.mock.calls.length).toBe(tune);
  });

  it('keeps quiet with the music off, and plays once it is on again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const keys = vi.spyOn(OscillatorNode.prototype, 'start');
    const screen = await render(<Saloon open />);
    await userEvent.click(screen.getByRole('button'));
    while (soundEngine().context?.state !== 'running') await frame();
    soundEngine().change({ music: false });

    vi.advanceTimersByTime(FIRST.to * 3);
    expect(keys).not.toHaveBeenCalled();

    soundEngine().change({ music: true });
    vi.advanceTimersByTime(FIRST.to);
    expect(keys.mock.calls.length).toBeGreaterThan(40);
  });
});
