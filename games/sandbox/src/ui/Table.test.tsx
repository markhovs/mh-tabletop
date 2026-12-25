import { DEFAULT_SETTINGS, owlFor, type RoomView } from '@mh-tabletop/platform';
import { MotionProvider, type TableProps } from '@mh-tabletop/ui';
import type { ReactNode } from 'react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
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
  log: [{ move: 0, seatId: 'seat_ben', card: 'c20' }],
  ...over,
});

const room = (view: SandboxView): RoomView<SandboxView> => ({
  code: 'ABCD2345',
  gameId: 'sandbox',
  phase: view.winners === null ? 'playing' : 'finished',
  gameNumber: 1,
  endedBy: null,
  claims: [],
  moves: [],
  watcher: null,
  watchers: [],
  password: false,
  players: ['seat_me', 'seat_ben'],
  you: 'seat_me',
  hostSeatId: 'seat_me',
  seats: [
    {
      id: 'seat_me',
      name: 'Ana',
      owl: owlFor('seat_me'),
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
  settings: DEFAULT_SETTINGS,
  turn:
    view.active === null
      ? null
      : { activeSeatIds: [view.active], deadline: null, seconds: null },
  game: view,
  result: view.winners === null ? null : { winners: view.winners },
  scores: [],
});

/** A seat whose avatar is centred at `x`, `y`, as large as the frame draws one. */
const place = (x: number, y: number) => ({
  x,
  y,
  area: { x: x - 56, y: y - 22, width: 112, height: 84 },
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
    stage: { width: 390, height: 700, unit: 16, piece: 1 },
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
    seats: {},
    signals: { send: () => true, follow: () => () => {} },
    resultShown: false,
    showResult: vi.fn(),
    ...over,
  };
}

const { Table, Tray, Seat, Result, log } = sandboxUi;
if (Tray === undefined) throw new Error('the sandbox has a tray');

/** An 800×600 stage with the frame's header and tray over it, Ben seated top left and you at the bottom. */
const onStage = (over: Partial<TableProps<SandboxView, SandboxIntent>> = {}) =>
  props({
    stage: { width: 800, height: 600, unit: 16, piece: 1 },
    insets: { top: 120, right: 0, bottom: 150, left: 0 },
    seats: { seat_ben: place(100, 100), seat_me: place(400, 560) },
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

  it('reads out only the card on top of each pile', async () => {
    const screen = await staged(onStage());
    const pile = screen.getByRole('region', { name: 'Played by Ben' });
    await expect.element(pile.getByRole('img', { name: '10' })).toBeVisible();
    expect(pile.getByRole('img').elements()).toHaveLength(1);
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
    3: { seat_eve: place(211, 160), seat_cleo: place(632, 160) },
    5: {
      seat_eve: place(211, 160),
      seat_ana: place(333, 90),
      seat_ben: place(510, 90),
      seat_cleo: place(632, 160),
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
        seats: ids.map((id) => ({
          id,
          name: id.slice(5),
          owl: owlFor(id),
          connected: true,
          ready: true,
          open: false,
        })),
      };
      const p = props({
        view,
        room: seated,
        stage: { width: 844, height: 390, unit: 16, piece: 1 },
        insets: { top: 50, right: 0, bottom: 118, left: 0 },
        seats: { ...others, seat_me: place(288, 324) },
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

describe('cards on the move', () => {
  const frame = () => new Promise((done) => requestAnimationFrame(done));
  /** The stage with your tray over the bottom of it, as the frame lays them out. */
  const both = (p: TableProps<SandboxView, SandboxIntent>) => (
    <MotionProvider>
      <div data-testid="stage" style={{ position: 'relative', width: 800, height: 600 }}>
        <Table {...p} />
        <div style={{ position: 'absolute', bottom: 0, left: 300 }}>
          <Tray {...p} />
        </div>
      </div>
    </MotionProvider>
  );
  const settled = async () => {
    await frame();
    await frame();
    await expect.poll(() => document.getAnimations().length).toBe(0);
  };
  const playedBy = (stage: Element, name: string) =>
    stage.querySelectorAll(`[aria-label="Played by ${name}"] [role="img"]`);
  const lastBy = (stage: Element, name: string) => {
    const cards = playedBy(stage, name);
    const last = cards[cards.length - 1];
    if (last === undefined) throw new Error(`${name} has played`);
    return within(stage, last);
  };

  /**
   * Follows something frame by frame from now on, and says how near it came to a
   * spot. Looking only once after a render would miss the start on a slow machine.
   */
  function follow(where: () => { x: number; y: number } | null) {
    const path: Array<{ x: number; y: number }> = [];
    const look = () => {
      const spot = where();
      if (spot !== null) path.push(spot);
    };
    const step = () => {
      // Once everything that starts in this frame is in place.
      setTimeout(look);
      next = requestAnimationFrame(step);
    };
    let next = requestAnimationFrame(step);
    onTestFinished(() => cancelAnimationFrame(next));
    return (spot: { x: number; y: number }) =>
      Math.min(...path.map((at) => Math.hypot(at.x - spot.x, at.y - spot.y)));
  }
  /** Follows the next card `name` plays. */
  const followNext = (stage: Element, name: string) => {
    const already = new Set(playedBy(stage, name));
    return follow(() => {
      const card = [...playedBy(stage, name)].find((shown) => !already.has(shown));
      return card === undefined ? null : within(stage, card);
    });
  };

  it('deals your cards from the deck', async () => {
    const nearest = follow(() => {
      const stage = document.querySelector('[data-testid="stage"]');
      const held = [
        ...(stage?.querySelectorAll('[aria-label="Your hand"] button') ?? []),
      ];
      const last = held.at(-1);
      return stage === null || last === undefined ? null : within(stage, last);
    });
    const screen = await renderReact(both(onStage()));
    const stage = screen.getByTestId('stage').element();
    const deck = within(stage, screen.getByRole('region', { name: 'Deck' }).element());
    const hand = screen.getByRole('group', { name: 'Your hand' }).getByRole('button');
    const last = hand.elements().at(-1);
    if (last === undefined) throw new Error('you hold cards');
    await expect.poll(() => nearest(deck)).toBeLessThan(20);
    await settled();
    expect(within(stage, last).y).toBeGreaterThan(deck.y + 100);
  });

  it('brings another player’s card from their seat, and shows the cards already down at rest', async () => {
    const before = onStage();
    const screen = await renderReact(both(before));
    const stage = screen.getByTestId('stage').element();
    const first = lastBy(stage, 'Ben');
    await settled();
    const rest = lastBy(stage, 'Ben');
    expect(Math.hypot(first.x - rest.x, first.y - rest.y)).toBeLessThan(1);

    const nearest = followNext(stage, 'Ben');
    const played = before.view.played;
    await screen.rerender(
      both({
        ...before,
        view: {
          ...before.view,
          played: { ...played, seat_ben: [...(played.seat_ben ?? []), 'c31'] },
        },
      }),
    );
    const seat = { x: 100, y: 100 };
    const halfway = Math.hypot(rest.x - seat.x, rest.y - seat.y) / 2;
    // Take-off first: until its first frame, a card sits where it will land.
    await expect.poll(() => nearest(seat)).toBeLessThan(halfway);
    await expect.poll(() => Math.abs(lastBy(stage, 'Ben').x - rest.x)).toBeLessThan(1);
  });

  it('flies the card you play from your hand to the table', async () => {
    const before = onStage();
    const screen = await renderReact(both(before));
    await settled();
    const stage = screen.getByTestId('stage').element();
    const inHand = within(stage, screen.getByRole('button', { name: '7' }).element());
    const nearest = followNext(stage, 'you');
    const played = before.view.played;
    await screen.rerender(
      both({
        ...before,
        view: {
          ...before.view,
          hand: before.view.hand.filter((card) => card !== 'c07'),
          played: { ...played, seat_me: [...(played.seat_me ?? []), 'c07'] },
        },
      }),
    );
    await expect.poll(() => nearest(inHand)).toBeLessThan(60);
    await expect.poll(() => lastBy(stage, 'you').y).toBeLessThan(inHand.y - 60);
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
            { move: 4, seatId: 'seat_ben', card: 'c20' },
            { move: 5, seatId: 'seat_me', card: null },
          ],
        }),
        String,
      ),
    ).toEqual([
      { id: '4', seatId: 'seat_ben', text: 'played a 10' },
      { id: '5', seatId: 'seat_me', text: 'passed' },
    ]);
  });
});
