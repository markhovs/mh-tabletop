import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { ChatEntry } from '../room/client';
import { lobbyView } from '../test/fixtures';
import { renderWithRouter } from '../test/router';
import { Chat } from './Chat';

const seats = lobbyView().seats;
const fromBen = (text: string, at: number): ChatEntry => ({
  id: at,
  from: 'seat_ben',
  text,
  at,
});

describe('Chat', () => {
  it('sends what you type, tidied, and clears the box', async () => {
    const send = vi.fn(() => true);
    const { screen } = await renderWithRouter(
      <Chat chat={[]} seats={seats} you="seat_ana" layout="compact" send={send} />,
    );
    await screen.getByRole('button', { name: 'Chat' }).click();
    const box = screen.getByRole('textbox', { name: 'Message' });
    await userEvent.fill(box, '  good game  ');
    await userEvent.keyboard('{Enter}');
    expect(send).toHaveBeenCalledWith({ t: 'chat', text: 'good game' });
    await expect.element(box).toHaveValue('');
  });

  it('shows who said what', async () => {
    const { screen } = await renderWithRouter(
      <Chat
        chat={[fromBen('hi all', 1)]}
        seats={seats}
        you="seat_ana"
        layout="compact"
        send={vi.fn()}
      />,
    );
    await screen.getByRole('button', { name: /^Chat/ }).click();
    await expect.element(screen.getByText('Ben', { exact: true })).toBeVisible();
    await expect.element(screen.getByText('hi all', { exact: true })).toBeVisible();
  });

  it('counts unread messages from others while it is closed', async () => {
    const chat = [
      fromBen('one', 1),
      fromBen('two', 2),
      { id: 3, from: 'seat_ana', text: 'mine', at: 3 },
    ];
    const { screen } = await renderWithRouter(
      <Chat chat={chat} seats={seats} you="seat_ana" layout="compact" send={vi.fn()} />,
    );
    const button = screen.getByRole('button', { name: 'Chat, 2 unread' });
    await button.click();
    await screen.getByRole('button', { name: 'Close' }).click();
    await expect.element(screen.getByRole('button', { name: 'Chat' })).toBeVisible();
  });

  it('keeps the newest message and the input on screen with a long history', async () => {
    const chat = Array.from({ length: 60 }, (_, i) => fromBen(`message ${i}`, i + 1));
    const { screen } = await renderWithRouter(
      <Chat chat={chat} seats={seats} you="seat_ana" layout="compact" send={vi.fn()} />,
    );
    await screen.getByRole('button', { name: /^Chat/ }).click();
    await expect
      .element(screen.getByRole('textbox', { name: 'Message' }))
      .toBeInViewport();
    await expect
      .element(screen.getByText('message 59', { exact: true }))
      .toBeInViewport();
    await expect.element(screen.getByRole('button', { name: 'Close' })).toBeInViewport();
  });

  it('is a bottom sheet on phones and a side panel on wide screens', async () => {
    const phone = await renderWithRouter(
      <Chat chat={[]} seats={seats} you="seat_ana" layout="compact" send={vi.fn()} />,
    );
    await phone.screen.getByRole('button', { name: 'Chat' }).click();
    await expect
      .element(phone.screen.getByRole('dialog', { name: 'Chat' }))
      .toHaveAttribute('data-side', 'bottom');
  });

  it('opens at the side on wide screens', async () => {
    const wide = await renderWithRouter(
      <Chat chat={[]} seats={seats} you="seat_ana" layout="wide" send={vi.fn()} />,
    );
    await wide.screen.getByRole('button', { name: 'Chat' }).click();
    await expect
      .element(wide.screen.getByRole('dialog', { name: 'Chat' }))
      .toHaveAttribute('data-side', 'right');
  });
});
