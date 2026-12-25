import { DEFAULT_SETTINGS, owlFor } from '@mh-tabletop/platform';
import { describe, expect, it, vi } from 'vitest';

import { gameEntry } from '../games';
import { localSeatStore } from '../room/seats';
import { lobbyView } from '../test/fixtures';
import { renderWithRouter } from '../test/router';
import { loadUi } from './game-ui';
import { Lobby } from './Lobby';

const everyoneReady = lobbyView({
  seats: [
    {
      id: 'seat_ana',
      name: 'Ana',
      owl: owlFor('seat_ana'),
      connected: true,
      ready: true,
      open: false,
    },
    {
      id: 'seat_ben',
      name: 'Ben',
      owl: owlFor('seat_ben'),
      connected: true,
      ready: true,
      open: false,
    },
  ],
});

type Extra = Partial<Omit<Parameters<typeof Lobby>[0], 'view' | 'send'>>;

const show = (view = lobbyView(), send = vi.fn(), extra: Extra = {}) =>
  renderWithRouter(
    <Lobby
      view={view}
      send={send}
      minPlayers={2}
      connected
      disconnectedSince={null}
      refusal={null}
      waiting={false}
      onSit={null}
      {...extra}
    />,
  );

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

  it.each(['shootout', 'temple', 'mutiny', 'skyfolk'])(
    'shows how %s is played, and leads back to the button',
    async (gameId) => {
      const { screen } = await show(lobbyView({ gameId }));
      const open = screen.getByRole('button', { name: 'How to play' });
      await open.click();
      const sheet = screen.getByRole('dialog', { name: 'How to play' });
      await expect.element(sheet.getByRole('article')).toBeVisible();
      // In the game's own colours, as at its table.
      const accent = getComputedStyle(sheet.element()).getPropertyValue('--og-accent');
      expect(accent).toBe(gameEntry(gameId)?.theme.accent);
      await sheet.getByRole('button', { name: 'Close' }).click();
      await expect.element(open).toHaveFocus();
    },
  );

  it('tells the rules how many are here so far', async () => {
    const view = lobbyView({ gameId: 'temple' });
    const seats = ['ana', 'ben', 'cleo', 'dev'].map((name) => ({
      ...(view.seats[0] as (typeof view.seats)[number]),
      id: `seat_${name}`,
      name,
    }));
    const { screen } = await show({ ...view, seats });
    await screen.getByRole('button', { name: 'How to play' }).click();
    await expect
      .element(screen.getByRole('row', { name: /^4 / }))
      .toHaveAttribute('aria-current', 'true');
  });

  it('offers no rules for a game that has none', async () => {
    const { screen } = await show(lobbyView({ gameId: 'sandbox' }));
    const entry = gameEntry('sandbox');
    if (entry === undefined) throw new Error('the sandbox is there');
    await loadUi(entry);
    await expect.element(screen.getByRole('button', { name: 'Start' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'How to play' }).elements()).toEqual([]);
  });

  it('lets the host remove someone', async () => {
    const send = vi.fn();
    const { screen } = await show(lobbyView(), send);
    await screen.getByRole('button', { name: 'Remove Ben' }).click();
    await screen.getByRole('button', { name: 'Remove', exact: true }).click();
    expect(send).toHaveBeenCalledWith({ t: 'remove', id: 'seat_ben' });
  });

  it('reminds everyone that friends need the password', async () => {
    const { screen } = await show(lobbyView({ password: true }));
    await expect
      .element(screen.getByText('Friends also need the table password.'))
      .toBeVisible();
  });

  it('shows a watcher the lobby, with a way to sit down instead of Ready', async () => {
    const onSit = vi.fn();
    const view = lobbyView({
      you: null,
      watcher: 'watcher_wim',
      watchers: [{ id: 'watcher_wim', name: 'Wim', next: false }],
    });
    const { screen } = await show(view, vi.fn(), { onSit });
    await expect.element(screen.getByText('You’re watching')).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: /ready/i }))
      .not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Sit down' }).click();
    expect(onSit).toHaveBeenCalled();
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
      seats: [
        {
          id: 'seat_ana',
          name: 'Ana',
          owl: owlFor('seat_ana'),
          connected: true,
          ready: true,
          open: false,
        },
      ],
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
      settings: { ...DEFAULT_SETTINGS, turnTimerSec: 60 },
    });
  });

  it('shows the host the game’s options, and everyone else what was chosen', async () => {
    const send = vi.fn();
    const settings = { ...DEFAULT_SETTINGS, options: { rounds: 1 } };
    const hosting = await show(lobbyView({ settings }), send);
    const rounds = hosting.screen.getByRole('combobox', { name: 'Rounds' });
    await expect.element(rounds).toHaveValue('1');
    await rounds.selectOptions('5');
    expect(send).toHaveBeenCalledWith({
      t: 'settings',
      settings: { ...DEFAULT_SETTINGS, options: { rounds: 5 } },
    });
    await hosting.screen.unmount();
    const { screen } = await show(lobbyView({ you: 'seat_ben', settings }));
    await expect.element(screen.getByText('Rounds: 1')).toBeVisible();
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

  it('lets you shuffle your own owl, to a colour nobody else at the table has', async () => {
    const send = vi.fn();
    const { screen } = await show(everyoneReady, send);
    await screen.getByRole('button', { name: 'Shuffle your owl' }).click();
    const msg = send.mock.lastCall?.[0];
    expect(msg).toMatchObject({ t: 'owl' });
    expect(msg.owl.colour).not.toBe(owlFor('seat_ben').colour);
    expect(localSeatStore(localStorage).lastOwl()).toEqual(msg.owl);
    // Only your own.
    await expect
      .element(screen.getByRole('button', { name: 'Shuffle your owl' }))
      .toBeVisible();
    expect(screen.getByRole('button', { name: /Shuffle/ }).all()).toHaveLength(1);
  });

  it('has no owl to shuffle for someone who watches', async () => {
    const { screen } = await show(lobbyView({ you: null, watcher: 'watcher_wim' }));
    await expect
      .element(screen.getByRole('button', { name: 'Shuffle your owl' }))
      .not.toBeInTheDocument();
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

  it('says why the room turned something down', async () => {
    const { screen } = await show(everyoneReady, vi.fn(), {
      refusal: { code: 'not_ready', message: 'Not everyone is ready yet.' },
    });
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Not everyone is ready yet.');
  });

  it('shows Start as busy until the room answers', async () => {
    const { screen } = await show(everyoneReady, vi.fn(), { waiting: true });
    await expect
      .element(screen.getByRole('button', { name: 'Start' }))
      .toHaveAttribute('aria-busy', 'true');
  });

  it('holds every button while the connection is down, and says so', async () => {
    const { screen } = await show(everyoneReady, vi.fn(), {
      connected: false,
      disconnectedSince: Date.now() - 3_000,
    });
    for (const name of ['Start', 'Not ready yet', 'Leave']) {
      await expect.element(screen.getByRole('button', { name })).toBeDisabled();
    }
    await expect.element(screen.getByText('Reconnecting…')).toBeVisible();
  });

  it('leaves the table', async () => {
    const send = vi.fn();
    const { screen } = await show(lobbyView(), send);
    await screen.getByRole('button', { name: 'Leave' }).click();
    expect(send).toHaveBeenCalledWith({ t: 'leave' });
  });
});
