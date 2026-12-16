import type { GameUi } from '@mh-tabletop/ui';
import { describe, expect, it, vi } from 'vitest';

import { game, gameEntry } from '../games';
import type { RoomSnapshot } from '../room/client';
import { renderWithRouter } from '../test/router';
import { playingView } from './fixtures';
import { TableShell } from './TableShell';

interface ProbeView {
  n: number;
}
interface ProbeIntent {
  go: true;
}

const probe: GameUi<ProbeView, ProbeIntent> = {
  Table: ({ layout, pending, refusal, send }) => (
    <div>
      <p>layout: {layout}</p>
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
const entry = (ui: GameUi<ProbeView, ProbeIntent> = probe) =>
  game({ ...base, id: 'probe', title: 'Probe', load: async () => ({ default: ui }) });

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
    ...over,
  };
}

function setup(over: Partial<RoomSnapshot> = {}, width = 390, ui = probe) {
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
      <TableShell entry={entry(ui)} view={view} snapshot={snap} client={client} />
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
