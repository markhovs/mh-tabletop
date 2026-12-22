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

  it('turns accent at 20 s and urgent at 10 s', async () => {
    for (const [ms, urgency] of [
      [30_000, 'calm'],
      [15_000, 'soon'],
      [9_000, 'urgent'],
    ] as const) {
      const screen = await render(
        <TurnTimer deadline={Date.now() + ms} timeLeft={timeLeft} />,
      );
      await expect
        .element(screen.getByRole('timer'))
        .toHaveAttribute('data-urgency', urgency);
      await screen.unmount();
    }
  });

  it('never counts up within a turn', async () => {
    let left = 20_000;
    const screen = await render(<TurnTimer deadline={1} timeLeft={() => left} />);
    const timer = screen.getByRole('timer');
    await expect.element(timer).toHaveTextContent('0:20');
    // A clock correction makes the server's deadline look further away.
    left = 23_000;
    await new Promise((resolve) => setTimeout(resolve, 600));
    await expect.element(timer).toHaveTextContent('0:20');
    // A new turn starts afresh.
    await screen.rerender(<TurnTimer deadline={2} timeLeft={() => left} />);
    await expect.element(timer).toHaveTextContent('0:23');
  });
});

describe('TurnAnnouncer', () => {
  it('says "Your turn" politely when the turn comes round, clears after, and says how the game ended', async () => {
    const screen = await render(<TurnAnnouncer yours={false} ended={null} />);
    const region = screen.getByRole('status');
    await expect.element(region).toHaveAttribute('aria-live', 'polite');
    await expect.element(region).toHaveTextContent('');
    await screen.rerender(<TurnAnnouncer yours ended={null} />);
    await expect.element(region).toHaveTextContent('Your turn');
    await screen.rerender(<TurnAnnouncer yours={false} ended={null} />);
    await expect.element(region).toHaveTextContent('');
    await screen.rerender(<TurnAnnouncer yours={false} ended="Ana won" />);
    await expect.element(region).toHaveTextContent('Ana won');
  });
});
