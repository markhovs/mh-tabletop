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

const scoring: GameUi<unknown, unknown> = {
  Table: () => null,
  Score: ({ games, you }) => (
    <p>
      {games.length} games for {you}
    </p>
  ),
};

const idle = { send: vi.fn(), minPlayers: 2, onSettings: vi.fn(), onSit: null };

describe('Finished', () => {
  it('names the winners when the game has no result screen of its own', async () => {
    const { screen } = await renderWithRouter(
      <Finished view={done} ui={plain} {...idle} />,
    );
    await expect.element(screen.getByRole('heading', { name: 'Ben won' })).toBeVisible();
  });

  it('shows the game’s own result screen when it has one', async () => {
    const { screen } = await renderWithRouter(
      <Finished view={done} ui={withResult} {...idle} />,
    );
    await expect.element(screen.getByText('Game result for seat_ana')).toBeVisible();
  });

  it('lets the host call a rematch', async () => {
    const send = vi.fn();
    const { screen } = await renderWithRouter(
      <Finished view={done} ui={plain} {...idle} send={send} />,
    );
    await screen.getByRole('button', { name: 'Rematch' }).click();
    expect(send).toHaveBeenCalledWith({ t: 'rematch' });
  });

  it('shows Rematch as busy until the room answers', async () => {
    const { screen } = await renderWithRouter(
      <Finished view={done} ui={plain} {...idle} waiting />,
    );
    await expect
      .element(screen.getByRole('button', { name: 'Rematch' }))
      .toHaveAttribute('aria-busy', 'true');
  });

  it('lets everyone else wait for the host or leave', async () => {
    const send = vi.fn();
    const { screen } = await renderWithRouter(
      <Finished view={{ ...done, you: 'seat_ben' }} ui={plain} {...idle} send={send} />,
    );
    await expect
      .element(screen.getByRole('button', { name: 'Rematch' }))
      .not.toBeInTheDocument();
    await expect.element(screen.getByText('The host can start a rematch')).toBeVisible();
    await screen.getByRole('button', { name: 'Leave' }).click();
    expect(send).toHaveBeenCalledWith({ t: 'leave' });
  });

  it('leads the host to the settings for the next game', async () => {
    const onSettings = vi.fn();
    const { screen } = await renderWithRouter(
      <Finished view={done} ui={plain} {...idle} onSettings={onSettings} />,
    );
    await screen.getByRole('button', { name: 'Change settings' }).click();
    expect(onSettings).toHaveBeenCalled();
  });

  it('says who joins the next game', async () => {
    const dana = { ...(done.seats[0] ?? raise()), id: 'seat_dana', name: 'Dana' };
    const joined = { ...done, seats: [...done.seats, dana] };
    const { screen } = await renderWithRouter(
      <Finished view={joined} ui={plain} {...idle} />,
    );
    await expect.element(screen.getByText('Dana joins the next game.')).toBeVisible();
  });

  it('welcomes a newcomer, whom the last game doesn’t know', async () => {
    const dana = { ...(done.seats[0] ?? raise()), id: 'seat_dana', name: 'Dana' };
    const joined = { ...done, seats: [...done.seats, dana], you: 'seat_dana' };
    const { screen } = await renderWithRouter(
      <Finished view={joined} ui={withResult} {...idle} />,
    );
    await expect.element(screen.getByText('You’re in the next game.')).toBeVisible();
    await expect.element(screen.getByText('Game result for')).toBeVisible();
  });

  it('keeps Rematch shut while there are too few players', async () => {
    const seats = done.seats.map((s) => ({ ...s, open: s.id === 'seat_ben' }));
    const { screen } = await renderWithRouter(
      <Finished view={{ ...done, seats }} ui={plain} {...idle} />,
    );
    await expect.element(screen.getByRole('button', { name: 'Rematch' })).toBeDisabled();
    await expect.element(screen.getByText('Needs at least 2 players')).toBeVisible();
    // The result still names everyone who played.
    await expect.element(screen.getByRole('heading', { name: 'Ben won' })).toBeVisible();
  });

  it('offers a watcher a seat, when there is one', async () => {
    const onSit = vi.fn();
    const watching = { ...done, you: null, watcher: 'watcher_wim' };
    const { screen } = await renderWithRouter(
      <Finished view={watching} ui={plain} {...idle} onSit={onSit} />,
    );
    await screen.getByRole('button', { name: 'Sit down' }).click();
    expect(onSit).toHaveBeenCalled();
    await expect
      .element(screen.getByRole('button', { name: 'Change settings' }))
      .not.toBeInTheDocument();
  });

  it.each([
    ['update', 'This game ended with an update'],
    ['absence', 'This game ended because everyone had left'],
  ] as const)(
    'says when an %s ended the game, and offers the next',
    async (endedBy, why) => {
      const ended = { ...done, game: null, result: null, endedBy };
      const { screen } = await renderWithRouter(
        <Finished view={ended} ui={withResult} {...idle} />,
      );
      await expect.element(screen.getByRole('heading', { name: why })).toBeVisible();
      await expect.element(screen.getByText(/Nobody won/)).not.toBeInTheDocument();
      await expect.element(screen.getByRole('button', { name: 'Rematch' })).toBeVisible();
    },
  );

  describe('the score at the table', () => {
    const game = (number: number, winner: string) => ({
      number,
      players: [
        { id: 'seat_ana', name: 'Ana' },
        { id: 'seat_ben', name: 'Ben' },
      ],
      winners: [winner],
      summary: null,
    });
    const twice = { ...done, scores: [game(1, 'seat_ana'), game(2, 'seat_ben')] };

    it('isn’t shown after the first game, whose result says it all', async () => {
      const once = { ...done, scores: [game(1, 'seat_ben')] };
      const { screen } = await renderWithRouter(
        <Finished view={once} ui={plain} {...idle} />,
      );
      await expect.element(screen.getByRole('button', { name: 'Rematch' })).toBeVisible();
      await expect
        .element(screen.getByRole('table', { name: 'Score at this table' }))
        .not.toBeInTheDocument();
    });

    it('is shown after one game too, when the next was cut short', async () => {
      const once = { ...done, scores: [game(1, 'seat_ben')] };
      const { screen } = await renderWithRouter(
        <Finished
          view={{ ...once, game: null, result: null, endedBy: 'absence' }}
          ui={plain}
          {...idle}
        />,
      );
      await expect
        .element(screen.getByRole('table', { name: 'Score at this table' }))
        .toBeVisible();
    });

    it('shows how everyone has done from the second game on', async () => {
      const { screen } = await renderWithRouter(
        <Finished view={twice} ui={plain} {...idle} />,
      );
      await expect
        .element(screen.getByRole('table', { name: 'Score at this table' }))
        .toBeVisible();
    });

    it('is the game’s own score when it keeps one', async () => {
      const { screen } = await renderWithRouter(
        <Finished view={twice} ui={scoring} {...idle} />,
      );
      await expect.element(screen.getByText('2 games for seat_ana')).toBeVisible();
      await expect
        .element(screen.getByRole('table', { name: 'Score at this table' }))
        .not.toBeInTheDocument();
    });
  });
});

function raise(): never {
  throw new Error('someone played');
}
