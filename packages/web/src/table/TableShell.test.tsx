import type { GameUi } from '@mh-tabletop/ui';
import { describe, expect, it, vi } from 'vitest';

import { game, gameEntry } from '../games';
import type { RoomSnapshot } from '../room/client';
import { playingView } from '../test/fixtures';
import { renderWithRouter } from '../test/router';
import { TableShell } from './TableShell';

interface ProbeView {
  n: number;
}
interface ProbeIntent {
  go: true;
}

const probe: GameUi<ProbeView, ProbeIntent> = {
  Table: ({ layout, pending, refusal, send, connected }) => (
    <div>
      <p>layout: {layout}</p>
      <p>connected: {String(connected)}</p>
      <p>pending: {JSON.stringify(pending)}</p>
      <p>refusal: {refusal?.message ?? 'none'}</p>
      <button type="button" onClick={() => send({ go: true })}>
        Go
      </button>
    </div>
  ),
  Seat: ({ seatId }) => <span>extra for {seatId}</span>,
  Rules: () => <p>How the probe is played</p>,
};

const base = gameEntry('sandbox');
if (base === undefined) throw new Error('the sandbox is registered');
const entry = (
  ui: GameUi<ProbeView, ProbeIntent> = probe,
  load: () => Promise<{ default: GameUi<ProbeView, ProbeIntent> }> = async () => ({
    default: ui,
  }),
) => game({ ...base, id: 'probe', title: 'Probe', load });

function snapshot(over: Partial<RoomSnapshot> = {}): RoomSnapshot {
  return {
    status: { kind: 'open' },
    view: playingView(),
    chat: [],
    refusal: null,
    pending: null,
    clockOffset: 0,
    outdated: false,
    disconnectedSince: null,
    synced: true,
    waiting: null,
    ...over,
  };
}

function setup(
  over: Partial<RoomSnapshot> = {},
  width = 390,
  ui = probe,
  load: () => Promise<{ default: GameUi<ProbeView, ProbeIntent> }> = async () => ({
    default: ui,
  }),
) {
  const client = {
    act: vi.fn(() => true),
    send: vi.fn(() => true),
    timeLeft: (deadline: number) => Math.max(0, deadline - Date.now()),
  };
  const snap = snapshot(over);
  const view = snap.view;
  if (view === null) throw new Error('the shell needs a view');
  const rendered = renderWithRouter(
    <div style={{ width, height: 700 }}>
      <TableShell entry={entry(ui, load)} view={view} snapshot={snap} client={client} />
    </div>,
  );
  return { client, rendered };
}

describe('the table shell', () => {
  for (const [width, layout] of [
    [390, 'compact'],
    [800, 'regular'],
    [1280, 'wide'],
  ] as const) {
    it(`tells the game it is ${layout} at ${width} px`, async () => {
      const { screen } = await setup({}, width).rendered;
      await expect.element(screen.getByText(`layout: ${layout}`)).toBeVisible();
    });
  }

  it('shows the felt while the game’s table loads', async () => {
    const { screen } = await setup({}, 390, probe, () => new Promise(() => {})).rendered;
    await expect
      .element(screen.getByRole('status', { name: 'Loading the table' }))
      .toBeVisible();
  });

  it('offers to try again when the game’s table cannot load', async () => {
    let calls = 0;
    const flaky = async () => {
      calls++;
      if (calls === 1) throw new Error('chunk failed');
      return { default: probe };
    };
    const { screen } = await setup({}, 390, probe, flaky).rendered;
    await expect.element(screen.getByText('This game didn’t load.')).toBeVisible();
    await screen.getByRole('button', { name: 'Try again' }).click();
    await expect.element(screen.getByText('layout: compact')).toBeVisible();
  });

  it('tells the game when moves cannot be sent', async () => {
    const { screen } = await setup({ synced: false }).rendered;
    await expect.element(screen.getByText('connected: false')).toBeVisible();
  });

  it('passes the waiting move and the refusal to the game, and shows the refusal', async () => {
    const { screen } = await setup({
      pending: { go: true },
      refusal: { code: 'illegal', message: 'That move is not allowed.' },
    }).rendered;
    await expect.element(screen.getByText('pending: {"go":true}')).toBeVisible();
    await expect
      .element(screen.getByText('refusal: That move is not allowed.'))
      .toBeVisible();
    await expect
      .element(screen.getByText('That move is not allowed.', { exact: true }))
      .toBeVisible();
  });

  it('sends the game’s moves as intents', async () => {
    const { client, rendered } = setup();
    const { screen } = await rendered;
    await screen.getByRole('button', { name: 'Go' }).click();
    expect(client.act).toHaveBeenCalledWith({ go: true });
  });

  it('shows every seat with the game’s extra, and whose turn it is', async () => {
    const { screen } = await setup().rendered;
    const seats = screen.getByRole('list', { name: 'Seats' });
    await expect.element(seats.getByText('extra for seat_ben')).toBeVisible();
    await expect
      .element(seats.getByRole('img', { name: 'Ana, playing now, host' }))
      .toBeVisible();
    await expect
      .element(screen.getByText('Your turn', { exact: true }))
      .toBeInTheDocument();
  });

  it('shows the turn timer when the turn has a deadline', async () => {
    const view = playingView({
      turn: { activeSeatIds: ['seat_ben'], deadline: Date.now() + 24_000 },
    });
    const { screen } = await setup({ view }).rendered;
    await expect.element(screen.getByRole('timer')).toMatchTextContent(/0:2[34]/);
  });

  it('confirms a copied invite above the open menu', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      share: undefined,
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    const { screen } = await setup().rendered;
    await screen.getByRole('button', { name: 'Menu' }).click();
    await screen.getByRole('button', { name: 'Invite' }).click();
    const note = screen.getByText('Link copied', { exact: true });
    await expect.element(note).toBeVisible();
    const box = note.element().getBoundingClientRect();
    const top = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    );
    expect(note.element().contains(top)).toBe(true);
    vi.unstubAllGlobals();
  });

  it('opens the game’s rules from the menu', async () => {
    const { screen } = await setup().rendered;
    await screen.getByRole('button', { name: 'Menu' }).click();
    await screen.getByRole('button', { name: 'How to play' }).click();
    await expect.element(screen.getByText('How the probe is played')).toBeVisible();
  });

  it('leaves out the rules when the game has none', async () => {
    const { screen } = await setup({}, 390, { Table: probe.Table }).rendered;
    await screen.getByRole('button', { name: 'Menu' }).click();
    await expect
      .element(screen.getByRole('button', { name: 'Leave the table' }))
      .toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: 'How to play' }))
      .not.toBeInTheDocument();
  });

  it('says a seat left mid-game can be taken back, then leaves', async () => {
    const { client, rendered } = setup();
    const { screen } = await rendered;
    await screen.getByRole('button', { name: 'Menu' }).click();
    await screen.getByRole('button', { name: 'Leave the table' }).click();
    await expect
      .element(screen.getByText('You can come back from Resume while the game runs.'))
      .toBeVisible();
    await screen.getByRole('button', { name: 'Leave', exact: true }).click();
    expect(client.send).toHaveBeenCalledWith({ t: 'leave' });
  });

  it('shows the connection is down only after two seconds', async () => {
    const { screen } = await setup({ disconnectedSince: Date.now() - 1_500 }).rendered;
    const banner = screen.getByText('Reconnecting…');
    await expect.element(banner).not.toBeInTheDocument();
    await expect.element(banner).toBeVisible();
  });

  it('shows the result when the game is over', async () => {
    const view = playingView({
      phase: 'finished',
      turn: null,
      result: { winners: ['seat_ana'] },
    });
    const { screen } = await setup({ view }).rendered;
    await expect.element(screen.getByRole('heading', { name: 'Ana won' })).toBeVisible();
  });
});
