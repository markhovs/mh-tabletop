import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';

import { lobbyView, playingView } from '../test/fixtures';
import { People } from './People';

const wim = { id: 'watcher_wim', name: 'Wim', next: false };

const show = (view = playingView(), over: { connected?: boolean } = {}) => {
  const onRemove = vi.fn();
  return {
    onRemove,
    rendered: render(<People view={view} connected onRemove={onRemove} {...over} />),
  };
};

describe('People', () => {
  it('lists who plays, who hosts, who is away, and who watches', async () => {
    const [ana, ben] = playingView().seats;
    if (ana === undefined || ben === undefined) throw new Error('two players');
    const view = playingView({
      seats: [ana, { ...ben, connected: false }],
      watchers: [wim],
    });
    const screen = await show(view).rendered;
    const players = screen.getByRole('list', { name: 'Players' }).getByRole('listitem');
    await expect.element(players.nth(0)).toMatchTextContent(/Ana.*\(you\).*Host/);
    await expect.element(players.nth(1)).toMatchTextContent(/Ben.*Away/);
    await expect
      .element(screen.getByRole('list', { name: 'Watching' }).getByRole('listitem'))
      .toMatchTextContent('Wim');
  });

  it('says which watchers join the next game', async () => {
    const xan = { id: 'watcher_x', name: 'Xan', next: true };
    const screen = await show(playingView({ watchers: [wim, xan] })).rendered;
    const watching = screen.getByRole('list', { name: 'Watching' }).getByRole('listitem');
    await expect.element(watching.nth(1)).toMatchTextContent(/Xan.*Joins the next game/);
    await expect.element(watching.nth(0)).not.toMatchTextContent(/Joins/);
  });

  it('asks before removing someone, and can be talked out of it', async () => {
    const { onRemove, rendered } = show();
    const screen = await rendered;
    await screen.getByRole('button', { name: 'Remove Ben' }).click();
    await expect.element(screen.getByText('Remove Ben?')).toBeVisible();
    await expect
      .element(
        screen.getByText(/The game plays on for them until someone takes the seat/),
      )
      .toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Keep' })).toHaveFocus();
    await screen.getByRole('button', { name: 'Keep' }).click();
    await expect.element(screen.getByText('Remove Ben?')).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole('button', { name: 'Remove Ben' }))
      .toHaveFocus();
    expect(onRemove).not.toHaveBeenCalled();
    await screen.getByRole('button', { name: 'Remove Ben' }).click();
    await screen.getByRole('button', { name: 'Remove', exact: true }).click();
    expect(onRemove).toHaveBeenCalledExactlyOnceWith('seat_ben');
    // Their button goes with them: the list keeps the focus.
    await expect.element(screen.getByRole('region', { name: 'Everyone' })).toHaveFocus();
  });

  it('removes watchers too', async () => {
    const { onRemove, rendered } = show(playingView({ watchers: [wim] }));
    const screen = await rendered;
    await screen.getByRole('button', { name: 'Remove Wim' }).click();
    await expect.element(screen.getByText(/The game plays on/)).not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Remove', exact: true }).click();
    expect(onRemove).toHaveBeenCalledWith('watcher_wim');
  });

  it('says nothing about a game that isn’t running', async () => {
    const screen = await show(lobbyView()).rendered;
    await screen.getByRole('button', { name: 'Remove Ben' }).click();
    await expect.element(screen.getByText('Remove Ben?')).toBeVisible();
    await expect.element(screen.getByText(/The game plays on/)).not.toBeInTheDocument();
  });

  it('offers the host no way to remove themselves, nor an empty seat', async () => {
    const seats = playingView().seats.map((s) =>
      s.id === 'seat_ben' ? { ...s, open: true, connected: false } : s,
    );
    const screen = await show(playingView({ seats })).rendered;
    await expect.element(screen.getByText('Empty seat')).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: /Remove/ }))
      .not.toBeInTheDocument();
  });

  it('is only a list for everyone else', async () => {
    const view = playingView({ you: 'seat_ben', watchers: [wim] });
    const screen = await show(view).rendered;
    await expect.element(screen.getByText('Wim')).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: /Remove/ }))
      .not.toBeInTheDocument();
  });

  it('holds back while the room is out of reach', async () => {
    const screen = await show(playingView(), { connected: false }).rendered;
    await expect
      .element(screen.getByRole('button', { name: 'Remove Ben' }))
      .toBeDisabled();
  });
});
