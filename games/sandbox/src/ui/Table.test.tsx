import type { RoomView } from '@mh-tabletop/platform';
import { MotionProvider, type TableProps } from '@mh-tabletop/ui';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render as renderReact } from 'vitest-browser-react';

import type { SandboxIntent, SandboxView } from '../types';
import { sandboxUi } from './index';

const game = (over: Partial<SandboxView> = {}): SandboxView => ({
  you: 'seat_me',
  hand: ['c07', 'c12', 'c33'],
  handCounts: { seat_me: 3, seat_ben: 2 },
  played: { seat_me: ['c05'], seat_ben: ['c19', 'c20'] },
  scores: { seat_me: 5, seat_ben: 19 },
  deckCount: 28,
  round: 2,
  active: 'seat_me',
  winners: null,
  log: [{ seatId: 'seat_ben', card: 'c20' }],
  ...over,
});

const room = (view: SandboxView): RoomView<SandboxView> => ({
  code: 'ABCD2345',
  gameId: 'sandbox',
  phase: view.winners === null ? 'playing' : 'finished',
  you: 'seat_me',
  hostSeatId: 'seat_me',
  seats: [
    { id: 'seat_me', name: 'Ana', connected: true, ready: true },
    { id: 'seat_ben', name: 'Ben', connected: true, ready: true },
  ],
  settings: { turnTimerSec: 0, disconnectGraceSec: 60, seatOrder: 'joined' },
  turn: view.active === null ? null : { activeSeatIds: [view.active], deadline: null },
  game: view,
  result: view.winners === null ? null : { winners: view.winners },
});

function props(
  over: Partial<TableProps<SandboxView, SandboxIntent>> & { view?: SandboxView } = {},
): TableProps<SandboxView, SandboxIntent> {
  const view = over.view ?? game();
  return {
    view,
    room: room(view),
    you: 'seat_me',
    send: vi.fn(),
    pending: null,
    refusal: null,
    layout: 'compact',
    connected: true,
    stage: { width: 390, height: 700, unit: 16 },
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
    seats: {},
    ...over,
  };
}

const { Table, Seat, Result, log } = sandboxUi;

/** Renders the way the app does: inside the motion provider. */
const render = (ui: ReactNode) => renderReact(<MotionProvider>{ui}</MotionProvider>);

describe('the sandbox table', () => {
  it('shows your hand as cards and plays the one you tap twice', async () => {
    const p = props();
    const screen = await render(<Table {...p} />);
    const seven = screen.getByRole('button', { name: '7' });
    await seven.click();
    await seven.click();
    expect(p.send).toHaveBeenCalledWith({ type: 'play', card: 'c07' });
  });

  it('passes', async () => {
    const p = props();
    const screen = await render(<Table {...p} />);
    await screen.getByRole('button', { name: 'Pass' }).click();
    expect(p.send).toHaveBeenCalledWith({ type: 'pass' });
  });

  it('holds everything while a move is waiting for the server', async () => {
    const p = props({ pending: { type: 'pass' } });
    const screen = await render(<Table {...p} />);
    await expect.element(screen.getByRole('button', { name: '7' })).toBeDisabled();
    await expect
      .element(screen.getByRole('button', { name: 'Pass' }))
      .toHaveAttribute('aria-busy', 'true');
  });

  it('lets you look but not play when it is someone else’s turn', async () => {
    const p = props({ view: game({ active: 'seat_ben' }) });
    const screen = await render(<Table {...p} />);
    await expect.element(screen.getByRole('button', { name: '7' })).toBeDisabled();
    await expect.element(screen.getByRole('button', { name: 'Pass' })).toBeDisabled();
    await expect.element(screen.getByText('Ben is playing')).toBeVisible();
  });

  it('shows what each player has played and what is left in the deck', async () => {
    const screen = await render(<Table {...props()} />);
    await expect
      .element(screen.getByRole('region', { name: 'Played by Ben' }))
      .toMatchTextContent('910');
    await expect
      .element(
        screen
          .getByRole('region', { name: 'Played by Ben' })
          .getByText('Ben', { exact: true }),
      )
      .toBeVisible();
    await expect.element(screen.getByText('28 left')).toBeVisible();
  });
});

describe('the sandbox table while reconnecting', () => {
  it('holds moves until the connection is back', async () => {
    const screen = await render(<Table {...props({ connected: false })} />);
    await expect.element(screen.getByRole('button', { name: '7' })).toBeDisabled();
    await expect.element(screen.getByRole('button', { name: 'Pass' })).toBeDisabled();
  });
});

describe('the sandbox seat', () => {
  it('shows a player’s cards in hand and score', async () => {
    if (Seat === undefined) throw new Error('the sandbox has a Seat view');
    const screen = await render(
      <Seat seatId="seat_ben" view={game()} layout="compact" />,
    );
    await expect.element(screen.getByText('2 cards · 19')).toBeVisible();
  });
});

describe('the sandbox result', () => {
  it('names the winners with their scores', async () => {
    if (Result === undefined) throw new Error('the sandbox has a Result view');
    const view = game({ winners: ['seat_ben'], active: null });
    const screen = await render(<Result view={view} room={room(view)} you="seat_me" />);
    await expect.element(screen.getByRole('heading', { name: 'Ben wins' })).toBeVisible();
    await expect.element(screen.getByText('19 points')).toBeVisible();
  });
});

describe('the sandbox log', () => {
  it('describes plays and passes for the platform to name', () => {
    expect(
      log?.(
        game({
          log: [
            { seatId: 'seat_ben', card: 'c20' },
            { seatId: 'seat_me', card: null },
          ],
        }),
      ),
    ).toEqual([
      { id: '0', seatId: 'seat_ben', text: 'played a 10' },
      { id: '1', seatId: 'seat_me', text: 'passed' },
    ]);
  });
});
