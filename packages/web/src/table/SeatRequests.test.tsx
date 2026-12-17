import { Sheet, ToastProvider } from '@mh-tabletop/ui';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { playingView } from '../test/fixtures';
import { SeatRequests } from './SeatRequests';

const claims = [
  { id: 'claim_1', seatId: 'seat_ben', name: null },
  { id: 'claim_2', seatId: 'seat_ana', name: null },
];
const asked = (n: number) => playingView({ claims: claims.slice(0, n) });
/** Longer than a card ignores taps that were meant for the table. */
const considered = () => new Promise((done) => setTimeout(done, 600));

const show = (view = asked(1), over: { connected?: boolean } = {}) => {
  const onAnswer = vi.fn();
  const ui = (view: Parameters<typeof SeatRequests>[0]['view'], chat = false) => (
    <ToastProvider>
      <SeatRequests view={view} connected onAnswer={onAnswer} {...over} />
      <Sheet open={chat} onClose={() => {}} title="Chat" side="bottom">
        messages
      </Sheet>
    </ToastProvider>
  );
  return { onAnswer, ui, rendered: render(ui(view)) };
};

describe('SeatRequests', () => {
  it('says who wants a seat nobody sits in', async () => {
    const claims = [{ id: 'claim_1', seatId: 'seat_ben', name: 'Dana' }];
    const screen = await show(playingView({ claims })).rendered;
    await expect.element(screen.getByText('Dana wants to take Ben’s seat')).toBeVisible();
  });

  it('asks who may come back, and passes on the answer', async () => {
    const { onAnswer, rendered } = show();
    const screen = await rendered;
    await expect
      .element(screen.getByText('Someone wants to continue as Ben'))
      .toBeVisible();
    await considered();
    await screen.getByRole('button', { name: 'Not now' }).click();
    expect(onAnswer).toHaveBeenLastCalledWith('claim_1', false);
    await screen.getByRole('button', { name: 'Allow' }).click();
    expect(onAnswer).toHaveBeenLastCalledWith('claim_1', true);
  });

  it('takes no tap that was already on its way when the card appeared', async () => {
    const { onAnswer, rendered } = show();
    const screen = await rendered;
    const allow = screen.getByRole('button', { name: 'Allow' }).element() as HTMLElement;
    allow.click();
    expect(onAnswer).not.toHaveBeenCalled();
    await considered();
    allow.click();
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it('asks about one at a time, and starts afresh for the next', async () => {
    const { onAnswer, ui, rendered } = show(asked(2));
    const screen = await rendered;
    expect(screen.getByRole('button', { name: 'Allow' }).elements()).toHaveLength(1);
    await considered();
    await screen.rerender(ui(playingView({ claims: claims.slice(1) })));
    await expect
      .element(screen.getByText('Someone wants to continue as Ana'))
      .toBeVisible();
    (screen.getByRole('button', { name: 'Allow' }).element() as HTMLElement).click();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('can’t be answered while the connection is down', async () => {
    const screen = await show(asked(1), { connected: false }).rendered;
    await expect.element(screen.getByRole('button', { name: 'Allow' })).toBeDisabled();
    await expect.element(screen.getByRole('button', { name: 'Not now' })).toBeDisabled();
  });

  it('says so over an open sheet, which hides the card', async () => {
    const { ui, rendered } = show(playingView());
    const screen = await rendered;
    await screen.rerender(ui(playingView(), true));
    const sheet = screen.getByRole('dialog');
    await expect.element(sheet).toBeVisible();
    await screen.rerender(ui(asked(1), true));
    await expect
      .element(sheet.getByRole('status'))
      .toHaveTextContent('Someone wants to continue as Ben');
  });

  it('never covers the table while nobody asks', async () => {
    const screen = await show(playingView()).rendered;
    const box = screen.getByTestId('requests').element().getBoundingClientRect();
    expect(box.height).toBe(0);
  });
});
