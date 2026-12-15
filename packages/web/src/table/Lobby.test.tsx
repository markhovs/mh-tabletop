import { describe, expect, it, vi } from 'vitest';

import { renderWithRouter } from '../test/router';
import { lobbyView } from './fixtures';
import { Lobby } from './Lobby';

const everyoneReady = lobbyView({
  seats: [
    { id: 'seat_ana', name: 'Ana', connected: true, ready: true },
    { id: 'seat_ben', name: 'Ben', connected: true, ready: true },
  ],
});

const show = (view = lobbyView(), send = vi.fn()) =>
  renderWithRouter(<Lobby view={view} send={send} minPlayers={2} />);

describe('Lobby', () => {
  it('lists the seats with who is ready', async () => {
    const { screen } = await show();
    const seats = screen.getByRole('list', { name: 'Players' }).getByRole('listitem');
    await expect.element(seats.nth(0).getByText('Ana', { exact: true })).toBeVisible();
    await expect.element(seats.nth(0).getByText('Ready', { exact: true })).toBeVisible();
    await expect.element(seats.nth(1).getByText('Ben', { exact: true })).toBeVisible();
    await expect
      .element(seats.nth(1).getByText('Not ready', { exact: true }))
      .toBeVisible();
  });

  it('keeps Start shut while someone is not ready', async () => {
    const { screen } = await show();
    await expect.element(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    await expect
      .element(screen.getByText('Waiting for everyone to be ready'))
      .toBeVisible();
  });

  it('lets the host start once everyone is ready', async () => {
    const send = vi.fn();
    const { screen } = await show(everyoneReady, send);
    await screen.getByRole('button', { name: 'Start' }).click();
    expect(send).toHaveBeenCalledWith({ t: 'start' });
  });

  it('waits for enough players before the host can start', async () => {
    const alone = lobbyView({
      seats: [{ id: 'seat_ana', name: 'Ana', connected: true, ready: true }],
    });
    const { screen } = await show(alone);
    await expect.element(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    await expect.element(screen.getByText('Needs at least 2 players')).toBeVisible();
  });

  it('shows the host the settings to change', async () => {
    const send = vi.fn();
    const { screen } = await show(lobbyView(), send);
    await screen.getByRole('combobox', { name: 'Turn timer' }).selectOptions('60');
    expect(send).toHaveBeenCalledWith({
      t: 'settings',
      settings: { turnTimerSec: 60, disconnectGraceSec: 60, seatOrder: 'joined' },
    });
  });

  it('tells everyone else they are waiting for the host, with the settings read-only', async () => {
    const { screen } = await show(lobbyView({ you: 'seat_ben' }));
    await expect.element(screen.getByText('Waiting for the host')).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: 'Start' }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole('combobox', { name: 'Turn timer' }))
      .not.toBeInTheDocument();
    await expect.element(screen.getByText('Turn timer: Off')).toBeVisible();
  });

  it('marks you ready', async () => {
    const send = vi.fn();
    const { screen } = await show(lobbyView({ you: 'seat_ben' }), send);
    await screen.getByRole('button', { name: 'I’m ready' }).click();
    expect(send).toHaveBeenCalledWith({ t: 'ready', ready: true });
  });

  it('takes your ready mark back', async () => {
    const send = vi.fn();
    const { screen } = await show(lobbyView(), send);
    await screen.getByRole('button', { name: 'Not ready yet' }).click();
    expect(send).toHaveBeenCalledWith({ t: 'ready', ready: false });
  });

  it('leaves the table', async () => {
    const send = vi.fn();
    const { screen } = await show(lobbyView(), send);
    await screen.getByRole('button', { name: 'Leave' }).click();
    expect(send).toHaveBeenCalledWith({ t: 'leave' });
  });
});
