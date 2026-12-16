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

const { Table, Tray, Seat, Result, log } = sandboxUi;
if (Tray === undefined) throw new Error('the sandbox has a tray');

/** An 800×600 stage with the frame's header and tray over it, Ben seated top left and you at the bottom. */
const onStage = (over: Partial<TableProps<SandboxView, SandboxIntent>> = {}) =>
  props({
    stage: { width: 800, height: 600, unit: 16 },
    insets: { top: 120, right: 0, bottom: 150, left: 0 },
    seats: { seat_ben: { x: 100, y: 100 }, seat_me: { x: 400, y: 560 } },
    ...over,
  });

/** Where an element sits inside the 800×600 stage box. */
function within(stage: Element, el: Element) {
  const [s, e] = [stage.getBoundingClientRect(), el.getBoundingClientRect()];
  return {
    left: e.left - s.left,
    top: e.top - s.top,
    right: e.right - s.left,
    bottom: e.bottom - s.top,
    x: e.left + e.width / 2 - s.left,
    y: e.top + e.height / 2 - s.top,
  };
}

const staged = (p: TableProps<SandboxView, SandboxIntent>) =>
  render(
    <div data-testid="stage" style={{ position: 'relative', width: 800, height: 600 }}>
      <Table {...p} />
    </div>,
  );

/** Renders the way the app does: inside the motion provider. */
const render = (ui: ReactNode) => renderReact(<MotionProvider>{ui}</MotionProvider>);

describe('the sandbox table', () => {
  it('shows your hand as cards and plays the one you tap twice', async () => {
    const p = props();
    const screen = await render(<Tray {...p} />);
    const seven = screen.getByRole('button', { name: '7' });
    await seven.click();
    await seven.click();
    expect(p.send).toHaveBeenCalledWith({ type: 'play', card: 'c07' });
  });

  it('passes', async () => {
    const p = props();
    const screen = await render(<Tray {...p} />);
    await screen.getByRole('button', { name: 'Pass' }).click();
    expect(p.send).toHaveBeenCalledWith({ type: 'pass' });
  });

  it('holds everything while a move is waiting for the server', async () => {
    const p = props({ pending: { type: 'pass' } });
    const screen = await render(<Tray {...p} />);
    await expect.element(screen.getByRole('button', { name: '7' })).toBeDisabled();
    await expect
      .element(screen.getByRole('button', { name: 'Pass' }))
      .toHaveAttribute('aria-busy', 'true');
  });

  it('lets you look but not play when it is someone else’s turn', async () => {
    const p = props({ view: game({ active: 'seat_ben' }) });
    const tray = await render(<Tray {...p} />);
    await expect.element(tray.getByRole('button', { name: '7' })).toBeDisabled();
    await expect.element(tray.getByRole('button', { name: 'Pass' })).toBeDisabled();
    await tray.unmount();
    const table = await staged(onStage(p));
    await expect.element(table.getByText('Ben is playing')).toBeVisible();
  });

  it('shows each player’s last card and what is left in the deck', async () => {
    const screen = await staged(onStage());
    await expect
      .element(screen.getByRole('region', { name: 'Played by Ben' }))
      .toMatchTextContent('10');
    await expect
      .element(screen.getByRole('region', { name: 'Played by you' }))
      .toMatchTextContent('5');
    await expect.element(screen.getByText('28 left')).toBeVisible();
  });

  it('puts each player’s last card between their seat and the middle of the table', async () => {
    const screen = await staged(onStage());
    const stage = screen.getByTestId('stage').element();
    const ben = within(
      stage,
      screen.getByRole('region', { name: 'Played by Ben' }).element(),
    );
    const deck = within(stage, screen.getByRole('region', { name: 'Deck' }).element());
    // On the way from Ben's seat (100, 100) to the middle, not at either end.
    expect(ben.x).toBeGreaterThan(100);
    expect(ben.x).toBeLessThan(deck.x);
    expect(ben.y).toBeGreaterThan(100);
    expect(ben.y).toBeLessThan(deck.y);
    const mine = within(
      stage,
      screen.getByRole('region', { name: 'Played by you' }).element(),
    );
    expect(mine.y).toBeGreaterThan(deck.y);
  });

  // Seat places as the frame lays them out on an 844×390 landscape phone.
  const landscape = {
    3: { seat_eve: { x: 211, y: 160 }, seat_cleo: { x: 632, y: 160 } },
    5: {
      seat_eve: { x: 211, y: 160 },
      seat_ana: { x: 333, y: 90 },
      seat_ben: { x: 510, y: 90 },
      seat_cleo: { x: 632, y: 160 },
    },
  } as const;
  for (const players of [3, 5] as const) {
    it(`keeps every played card in sight on a landscape phone with ${players} players`, async () => {
      const others = landscape[players];
      const ids = ['seat_me', ...Object.keys(others)];
      const view = game({
        handCounts: Object.fromEntries(ids.map((id) => [id, 3])),
        played: Object.fromEntries(ids.map((id, i) => [id, [`c0${i + 1}`]])),
        scores: Object.fromEntries(ids.map((id) => [id, 0])),
      });
      const seated = {
        ...room(view),
        seats: ids.map((id) => ({ id, name: id.slice(5), connected: true, ready: true })),
      };
      const p = props({
        view,
        room: seated,
        stage: { width: 844, height: 390, unit: 16 },
        insets: { top: 50, right: 0, bottom: 118, left: 0 },
        seats: { ...others, seat_me: { x: 288, y: 324 } },
      });
      const screen = await render(
        <div
          data-testid="stage"
          style={{ position: 'relative', width: 844, height: 390 }}
        >
          <Table {...p} />
        </div>,
      );
      const stage = screen.getByTestId('stage').element();
      const boxes = ids.map((id) =>
        within(
          stage,
          screen
            .getByRole('region', {
              name: id === 'seat_me' ? 'Played by you' : `Played by ${id.slice(5)}`,
            })
            .element(),
        ),
      );
      for (const [i, a] of boxes.entries()) {
        for (const b of boxes.slice(i + 1)) {
          const overlap =
            a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
          expect(overlap).toBe(false);
        }
      }
    });
  }

  it('keeps the deck, the round and the played cards clear of the frame', async () => {
    const screen = await staged(onStage());
    const stage = screen.getByTestId('stage').element();
    for (const el of [
      screen.getByRole('region', { name: 'Deck' }),
      screen.getByText('28 left'),
      screen.getByRole('region', { name: 'Played by Ben' }),
      screen.getByRole('region', { name: 'Played by you' }),
    ]) {
      const box = within(stage, el.element());
      expect(box.top).toBeGreaterThanOrEqual(120);
      expect(box.bottom).toBeLessThanOrEqual(600 - 150);
    }
  });
});

describe('the sandbox table while reconnecting', () => {
  it('holds moves until the connection is back', async () => {
    const screen = await render(<Tray {...props({ connected: false })} />);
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
