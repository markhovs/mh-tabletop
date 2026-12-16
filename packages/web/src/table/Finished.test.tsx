import type { GameUi } from '@mh-tabletop/ui';
import { describe, expect, it, vi } from 'vitest';
import { playingView } from '../test/fixtures';
import { renderWithRouter } from '../test/router';
import { Finished } from './Finished';

const done = playingView({
  phase: 'finished',
  turn: null,
  result: { winners: ['seat_ben'] },
});
const plain: GameUi<unknown, unknown> = { Table: () => null };
const withResult: GameUi<unknown, unknown> = {
  Table: () => null,
  Result: ({ you }) => <p>Game result for {you}</p>,
};

describe('Finished', () => {
  it('names the winners when the game has no result screen of its own', async () => {
    const { screen } = await renderWithRouter(
      <Finished view={done} ui={plain} send={vi.fn()} />,
    );
    await expect.element(screen.getByRole('heading', { name: 'Ben won' })).toBeVisible();
  });

  it('shows the game’s own result screen when it has one', async () => {
    const { screen } = await renderWithRouter(
      <Finished view={done} ui={withResult} send={vi.fn()} />,
    );
    await expect.element(screen.getByText('Game result for seat_ana')).toBeVisible();
  });

  it('lets the host call a rematch', async () => {
    const send = vi.fn();
    const { screen } = await renderWithRouter(
      <Finished view={done} ui={plain} send={send} />,
    );
    await screen.getByRole('button', { name: 'Rematch' }).click();
    expect(send).toHaveBeenCalledWith({ t: 'rematch' });
  });

  it('shows Rematch as busy until the room answers', async () => {
    const { screen } = await renderWithRouter(
      <Finished view={done} ui={plain} send={vi.fn()} waiting />,
    );
    await expect
      .element(screen.getByRole('button', { name: 'Rematch' }))
      .toHaveAttribute('aria-busy', 'true');
  });

  it('lets everyone else wait for the host or leave', async () => {
    const send = vi.fn();
    const { screen } = await renderWithRouter(
      <Finished view={{ ...done, you: 'seat_ben' }} ui={plain} send={send} />,
    );
    await expect
      .element(screen.getByRole('button', { name: 'Rematch' }))
      .not.toBeInTheDocument();
    await expect.element(screen.getByText('The host can start a rematch')).toBeVisible();
    await screen.getByRole('button', { name: 'Leave' }).click();
    expect(send).toHaveBeenCalledWith({ t: 'leave' });
  });
});
