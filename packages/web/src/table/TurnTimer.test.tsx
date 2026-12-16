import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';

import { TurnAnnouncer, TurnTimer } from './TurnTimer';

const timeLeft = (deadline: number) => Math.max(0, deadline - Date.now());

describe('TurnTimer', () => {
  it('counts down the time left by the server’s clock', async () => {
    const screen = await render(
      <TurnTimer deadline={Date.now() + 24_000} timeLeft={timeLeft} />,
    );
    await expect.element(screen.getByRole('timer')).toHaveTextContent('0:24');
  });

  it('never shows a negative time', async () => {
    const screen = await render(
      <TurnTimer deadline={Date.now() - 5_000} timeLeft={timeLeft} />,
    );
    await expect.element(screen.getByRole('timer')).toHaveTextContent('0:00');
  });

  it('turns urgent in the last 10 seconds', async () => {
    const calm = await render(
      <TurnTimer deadline={Date.now() + 30_000} timeLeft={timeLeft} />,
    );
    await expect.element(calm.getByRole('timer')).toHaveAttribute('data-urgent', 'false');
    await calm.unmount();
    const urgent = await render(
      <TurnTimer deadline={Date.now() + 9_000} timeLeft={timeLeft} />,
    );
    await expect
      .element(urgent.getByRole('timer'))
      .toHaveAttribute('data-urgent', 'true');
  });
});

describe('TurnAnnouncer', () => {
  it('says "Your turn" politely when the turn comes round, and clears after', async () => {
    const screen = await render(<TurnAnnouncer yours={false} />);
    const region = screen.getByRole('status');
    await expect.element(region).toHaveAttribute('aria-live', 'polite');
    await expect.element(region).toHaveTextContent('');
    await screen.rerender(<TurnAnnouncer yours />);
    await expect.element(region).toHaveTextContent('Your turn');
    await screen.rerender(<TurnAnnouncer yours={false} />);
    await expect.element(region).toHaveTextContent('');
  });
});
