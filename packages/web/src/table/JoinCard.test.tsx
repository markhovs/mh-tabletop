import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { localSeatStore } from '../room/seats';
import { renderWithRouter } from '../test/router';
import { JoinCard } from './JoinCard';

const info = { gameId: 'sandbox', phase: 'lobby' as const, seats: 3, maxPlayers: 8 };

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

describe('JoinCard', () => {
  it('previews the table: the game and how many seats are taken', async () => {
    const { screen } = await renderWithRouter(<JoinCard info={info} onJoin={() => {}} />);
    await expect
      .element(screen.getByRole('heading', { name: 'Join a Sandbox table' }))
      .toBeVisible();
    await expect.element(screen.getByText('3 of 8 seats taken')).toBeVisible();
  });

  it('joins under a visible name, offering the one used last time', async () => {
    localSeatStore(localStorage).setLastName('Ana');
    const onJoin = vi.fn();
    const { screen } = await renderWithRouter(<JoinCard info={info} onJoin={onJoin} />);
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
      <JoinCard info={{ ...info, seats: 8 }} onJoin={() => {}} />,
    );
    await expect.element(screen.getByText('This table is full.')).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: 'Join' }))
      .not.toBeInTheDocument();
  });

  it('says so when the game is already under way', async () => {
    const { screen } = await renderWithRouter(
      <JoinCard info={{ ...info, phase: 'playing' }} onJoin={() => {}} />,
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
      <JoinCard info={info} onJoin={() => {}} problem="This room is full." />,
    );
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('This room is full.');
  });
});
