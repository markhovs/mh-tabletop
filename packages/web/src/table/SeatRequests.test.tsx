import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { playingView } from '../test/fixtures';
import { SeatRequests } from './SeatRequests';

const asked = playingView({ claims: [{ id: 'claim_1', seatId: 'seat_ben' }] });

describe('SeatRequests', () => {
  it('asks who may come back, and passes on the answer', async () => {
    const onAnswer = vi.fn();
    const screen = await render(<SeatRequests view={asked} onAnswer={onAnswer} />);
    await expect
      .element(screen.getByText('Someone wants to continue as Ben'))
      .toBeVisible();
    await screen.getByRole('button', { name: 'Not now' }).click();
    expect(onAnswer).toHaveBeenLastCalledWith('claim_1', false);
    await screen.getByRole('button', { name: 'Allow' }).click();
    expect(onAnswer).toHaveBeenLastCalledWith('claim_1', true);
  });

  it('is there before anyone asks, so a screen reader notices it fill', async () => {
    const onAnswer = () => {};
    const screen = await render(
      <SeatRequests view={playingView()} onAnswer={onAnswer} />,
    );
    const heard = screen.getByRole('status');
    await expect.element(heard).toBeInTheDocument();
    await screen.rerender(<SeatRequests view={asked} onAnswer={onAnswer} />);
    await expect.element(heard).toMatchTextContent('Someone wants to continue as Ben');
  });

  it('never covers the table while nobody asks', async () => {
    const screen = await render(
      <SeatRequests view={playingView()} onAnswer={() => {}} />,
    );
    const box = screen.getByRole('status').element().getBoundingClientRect();
    expect(box.height).toBe(0);
  });
});
