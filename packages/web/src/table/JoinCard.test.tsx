import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { localSeatStore } from '../room/seats';
import { renderWithRouter } from '../test/router';
import { JoinCard } from './JoinCard';

const info = {
  gameId: 'sandbox',
  phase: 'lobby' as const,
  seats: 3,
  maxPlayers: 8,
  away: [],
};
const ana = { id: 'seat_ana', name: 'Ana', open: false };
const idle = {
  onJoin: () => {},
  claiming: null,
  reached: true,
  onClaim: () => {},
  onCancel: () => {},
};

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

describe('JoinCard', () => {
  it('previews the table: the game and how many seats are taken', async () => {
    const { screen } = await renderWithRouter(<JoinCard info={info} {...idle} />);
    await expect
      .element(screen.getByRole('heading', { name: 'Join a Sandbox table' }))
      .toBeVisible();
    await expect.element(screen.getByText('3 of 8 seats taken')).toBeVisible();
  });

  it('joins under a visible name, offering the one used last time', async () => {
    localSeatStore(localStorage).setLastName('Ana');
    const onJoin = vi.fn();
    const { screen } = await renderWithRouter(
      <JoinCard info={info} {...idle} onJoin={onJoin} />,
    );
    const name = screen.getByRole('textbox', { name: 'Your name' });
    await expect.element(name).toHaveValue('Ana');
    await userEvent.fill(name, '   ');
    await expect.element(screen.getByRole('button', { name: 'Join' })).toBeDisabled();
    await userEvent.fill(name, ' Cleo ');
    await screen.getByRole('button', { name: 'Join' }).click();
    expect(onJoin).toHaveBeenCalledWith('Cleo');
  });

  it('says so when the table is full, instead of offering a seat', async () => {
    const { screen } = await renderWithRouter(
      <JoinCard info={{ ...info, seats: 8 }} {...idle} />,
    );
    await expect.element(screen.getByText('This table is full.')).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: 'Join' }))
      .not.toBeInTheDocument();
  });

  it('says so when the game is already under way', async () => {
    const { screen } = await renderWithRouter(
      <JoinCard info={{ ...info, phase: 'playing' }} {...idle} />,
    );
    await expect
      .element(screen.getByText('This game has already started.'))
      .toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: 'Join' }))
      .not.toBeInTheDocument();
  });

  it('shows why the server turned a join down', async () => {
    const { screen } = await renderWithRouter(
      <JoinCard info={info} {...idle} problem="This room is full." />,
    );
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('This room is full.');
  });

  it('offers the seats of players who are away to someone who was playing', async () => {
    const onClaim = vi.fn();
    const { screen } = await renderWithRouter(
      <JoinCard
        info={{ ...info, phase: 'playing', away: [ana] }}
        {...idle}
        onClaim={onClaim}
      />,
    );
    await expect
      .element(screen.getByText('Were you playing? Pick your seat.'))
      .toBeVisible();
    await screen.getByRole('button', { name: 'Ana, offline' }).click();
    expect(onClaim).toHaveBeenCalledWith(ana);
  });

  it('says how to free a seat that is still open on another device', async () => {
    const { screen } = await renderWithRouter(
      <JoinCard info={{ ...info, phase: 'playing' }} {...idle} />,
    );
    await expect
      .element(screen.getByText(/Were you playing on another device\?/))
      .toBeVisible();
  });

  it('keeps joining first in the lobby, with the seats of those who are away below', async () => {
    const { screen } = await renderWithRouter(
      <JoinCard info={{ ...info, away: [ana] }} {...idle} />,
    );
    await expect.element(screen.getByRole('button', { name: 'Join' })).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: 'Ana, offline' }))
      .toBeVisible();
  });

  it('waits for the table’s answer, and can be called off', async () => {
    const onCancel = vi.fn();
    const { screen } = await renderWithRouter(
      <JoinCard
        info={{ ...info, phase: 'playing', away: [ana] }}
        {...idle}
        claiming={ana}
        onCancel={onCancel}
      />,
    );
    await expect
      .element(screen.getByText('Waiting for someone at the table to let you in as Ana…'))
      .toHaveAttribute('role', 'status');
    await expect
      .element(screen.getByRole('button', { name: 'Ana, offline' }))
      .not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Cancel' }).click();
    expect(onCancel).toHaveBeenCalled();
  });

  it('doesn’t promise an answer while it can’t reach the table', async () => {
    const { screen } = await renderWithRouter(
      <JoinCard info={info} {...idle} claiming={ana} reached={false} />,
    );
    await expect.element(screen.getByText('Connecting to the table…')).toBeVisible();
    await expect.element(screen.getByText(/Waiting for someone/)).not.toBeInTheDocument();
  });
});
