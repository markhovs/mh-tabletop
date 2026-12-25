import { DEFAULT_SETTINGS, owlFor, type RoomView } from '@mh-tabletop/platform';
import type {
  GameUi,
  LogEntry,
  StageInsets,
  StageSize,
  TableProps,
} from '@mh-tabletop/ui';
import { createContext, type ReactNode, use, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { page, server, userEvent } from 'vitest/browser';
import { cleanup } from 'vitest-browser-react';

import { game, gameEntry } from '../games';
import type { RoomSnapshot } from '../room/client';
import { chatMessage, playingView } from '../test/fixtures';
import { renderWithRouter } from '../test/router';
import { fakeSignals } from '../test/signals';
import { browserPans } from '../test/touch';
import { TableShell } from './TableShell';

interface ProbeView {
  n: number;
}
interface ProbeIntent {
  go: true;
}

const probe: GameUi<ProbeView, ProbeIntent> = {
  Table: ({ layout, pending, refusal, send, connected, stage, insets, seats }) => (
    <div>
      <p data-testid="metrics">{JSON.stringify({ stage, insets, seats })}</p>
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
  Tray: () => <div style={{ height: 80, width: 200 }}>tray content</div>,
  Rules: ({ options, players }) => (
    <p>
      How the probe is played by {players}
      {options.quick === true ? ', quickly' : ''}
    </p>
  ),
};

const Shared = createContext({ taps: 0, tap: () => {} });

function CountsTaps({ children }: { children: ReactNode }) {
  const [taps, setTaps] = useState(0);
  return <Shared value={{ taps, tap: () => setTaps(taps + 1) }}>{children}</Shared>;
}

function Taps({ where }: { where: string }) {
  return (
    <span>
      {where} sees {use(Shared).taps}
    </span>
  );
}

function TapButton() {
  return (
    <button type="button" onClick={use(Shared).tap}>
      Tap
    </button>
  );
}

/** A game whose stage and players show what was tapped in the tray. */
const sharing: typeof probe = {
  ...probe,
  Provider: CountsTaps,
  Table: () => <Taps where="the stage" />,
  Player: {
    size: () => ({ width: 90, height: 40 }),
    view: ({ name }) => <Taps where={name} />,
  },
  Tray: TapButton,
};

const wideTray: typeof probe = {
  ...probe,
  Tray: () => <div style={{ height: 80, width: '100%' }}>tray content</div>,
};

/** A game with a scrolling part of its own. */
function ScrollingTable() {
  return (
    <div data-testid="scroller" style={{ height: 500, overflowY: 'auto' }}>
      <div style={{ height: 2000 }} />
    </div>
  );
}

const PICTURE = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E';

/** A game with words and a picture to press. */
function PictureTable() {
  return (
    <div style={{ paddingTop: 100 }}>
      <p>Somebody shoots</p>
      <button type="button">
        <img src={PICTURE} alt="A poster" width={80} height={80} />
      </button>
    </div>
  );
}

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
    chatSeenAt: 0,
    disconnectedSince: null,
    synced: true,
    waiting: null,
    claiming: null,
    watching: false,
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
  height = 700,
) {
  const client = {
    act: vi.fn(() => true),
    send: vi.fn(() => true),
    signals: fakeSignals(),
    readChat: () => {},
    connect: vi.fn(),
    claim: vi.fn(),
    timeLeft: (deadline: number) => Math.max(0, deadline - Date.now()),
  };
  const snap = snapshot(over);
  const view = snap.view;
  if (view === null) throw new Error('the shell needs a view');
  const rendered = renderWithRouter(
    <div style={{ width, height }}>
      <TableShell entry={entry(ui, load)} view={view} snapshot={snap} client={client} />
    </div>,
  );
  return { client, rendered };
}

function BrokenTable(): never {
  throw new Error('this table breaks');
}

interface LiveRoom {
  snap: RoomSnapshot;
  log: readonly LogEntry[];
}

function Live({
  shown,
  initial,
  onReady,
}: {
  shown: ReturnType<typeof entry>;
  initial: LiveRoom;
  onReady(set: (next: LiveRoom) => void): void;
}) {
  const [{ snap, log }, set] = useState(initial);
  useEffect(() => onReady(set), [onReady]);
  if (snap.view === null) return null;
  return (
    <div style={{ width: 390, height: 700 }}>
      <TableShell
        entry={shown}
        view={snap.view}
        snapshot={snap}
        client={{
          act: () => true,
          send: () => true,
          signals: fakeSignals(),
          timeLeft: () => 0,
          readChat: () => {},
          connect: () => {},
          claim: () => {},
        }}
        tableLog={log}
      />
    </div>
  );
}

/** A table whose room can change while it is on screen. */
async function live(over: Partial<RoomSnapshot> = {}, ui = probe) {
  let now: LiveRoom = { snap: snapshot(over), log: [] };
  let set = (_next: LiveRoom) => {};
  const onReady = (change: typeof set) => {
    set = change;
  };
  const { screen } = await renderWithRouter(
    <Live shown={entry(ui)} initial={now} onReady={onReady} />,
  );
  const update = (change: Partial<RoomSnapshot>, log = now.log) => {
    now = { snap: { ...now.snap, ...change }, log };
    flushSync(() => set(now));
  };
  return { screen, update };
}

/** A game that, like the real ones, knows nobody but its own players. */
const known = (id: string | null) => {
  if (id !== null && !['seat_ana', 'seat_ben'].includes(id)) {
    throw new Error(`${id} isn’t in this game`);
  }
  return id ?? 'an onlooker';
};
const strict: typeof probe = {
  ...probe,
  Table: ({ you }) => <p>table for {known(you)}</p>,
  Tray: ({ you }) => <p>tray for {known(you)}</p>,
  Seat: ({ seatId }) => <span>extra for {known(seatId)}</span>,
};

/** A stage that is left when someone has seen enough. */
const Patient = ({ showResult }: Pick<TableProps<unknown, unknown>, 'showResult'>) => (
  <button type="button" className="absolute top-1/3 left-1/2" onClick={showResult}>
    Enough
  </button>
);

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

  it('fills the frame with the game’s stage', async () => {
    const { screen } = await setup({}, 1280).rendered;
    const stage = screen.getByRole('main', { name: 'Table' }).element();
    const frame = stage.closest('.og-frame');
    if (frame === null) throw new Error('the stage sits in the frame');
    const [a, b] = [stage.getBoundingClientRect(), frame.getBoundingClientRect()];
    expect([a.left, a.top, a.width, a.height]).toEqual([
      b.left,
      b.top,
      b.width,
      b.height,
    ]);
  });

  for (const width of [390, 1280]) {
    it(`keeps every control in the frame and clear of your seat at ${width} px`, async () => {
      const { screen } = await setup({}, width).rendered;
      const tray = screen.getByRole('region', { name: 'Your seat' });
      await expect.element(tray).toMatchTextContent('tray content');
      // On a phone your seat spans the frame: what counts is what's in it.
      const parts = [...tray.element().children].map((el) => el.getBoundingClientRect());
      expect(parts).toHaveLength(2);
      const frame = tray.element().closest('.og-frame')?.getBoundingClientRect();
      if (frame === undefined) throw new Error('the tray sits in the frame');
      for (const name of ['Menu', /^Chat/, 'Log']) {
        const box = screen
          .getByRole('button', { name })
          .element()
          .getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(frame.left);
        expect(box.top).toBeGreaterThanOrEqual(frame.top);
        expect(box.right).toBeLessThanOrEqual(frame.right);
        expect(box.bottom).toBeLessThanOrEqual(frame.bottom);
        const overlaps = parts.some(
          (part) =>
            box.left < part.right &&
            part.left < box.right &&
            box.top < part.bottom &&
            part.top < box.bottom,
        );
        expect(overlaps, String(name)).toBe(false);
      }
    });
  }

  it('tells the game how big its stage is and how far the frame reaches into it', async () => {
    const { screen } = await setup({}, 1280).rendered;
    const stage = screen
      .getByRole('main', { name: 'Table' })
      .element()
      .getBoundingClientRect();
    const tray = screen
      .getByRole('region', { name: 'Your seat' })
      .element()
      .getBoundingClientRect();
    const menu = screen
      .getByRole('button', { name: 'Menu' })
      .element()
      .getBoundingClientRect();
    const metrics = () =>
      JSON.parse(screen.getByTestId('metrics').element().textContent ?? '{}') as {
        stage: { width: number; height: number; unit: number };
        insets: { top: number; right: number; bottom: number; left: number };
      };
    await expect.poll(() => metrics().stage.width).toBe(Math.round(stage.width));
    const { stage: size, insets } = metrics();
    expect(size.height).toBe(Math.round(stage.height));
    expect(size.unit).toBeGreaterThanOrEqual(16);
    expect(insets.bottom).toBeGreaterThanOrEqual(Math.round(tray.height));
    expect(insets.top).toBeGreaterThanOrEqual(Math.round(menu.bottom - stage.top));
  });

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

  it.each(['chat', 'signal'] as const)('keeps a refused %s from the game', async (of) => {
    const { screen } = await setup({
      refusal: { code: 'rate_limited', message: 'Too fast.', of },
    }).rendered;
    await expect.element(screen.getByText('refusal: none')).toBeVisible();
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
    // You sit in your own seat at the bottom, not among the others.
    await expect
      .element(
        screen
          .getByRole('region', { name: 'Your seat' })
          .getByRole('img', { name: 'Ana, playing now, host' }),
      )
      .toBeVisible();
    await expect
      .element(screen.getByText('Your turn', { exact: true }))
      .toBeInTheDocument();
  });

  it('shows the turn timer when the turn has a deadline', async () => {
    const view = playingView({
      turn: { activeSeatIds: ['seat_ben'], deadline: Date.now() + 24_000, seconds: 60 },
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

  it('mutes from the top bar, and sets the sound in the menu', async () => {
    const { screen } = await setup().rendered;
    const mute = screen.getByRole('button', { name: 'Mute sound' });
    await mute.click();
    await expect.element(mute).toHaveAttribute('aria-pressed', 'true');
    await screen.getByRole('button', { name: 'Menu' }).click();
    await screen.getByRole('button', { name: 'Sound' }).click();
    await expect.element(screen.getByRole('slider', { name: 'Volume' })).toBeVisible();
    await expect.element(screen.getByRole('switch', { name: 'Mute' })).toBeChecked();
    await screen.getByRole('switch', { name: 'Mute' }).click();
    await expect.element(mute).toHaveAttribute('aria-pressed', 'false');
  });

  it('opens the game’s rules from the menu', async () => {
    const { screen } = await setup().rendered;
    await screen.getByRole('button', { name: 'Menu' }).click();
    await screen.getByRole('button', { name: 'How to play' }).click();
    await expect.element(screen.getByText('How the probe is played by 2')).toBeVisible();
    // Closing them leads back to where the menu was opened.
    await userEvent.keyboard('{Escape}');
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Menu' })).toHaveFocus();
  });

  it('gives the rules what the table plays with, and how many play', async () => {
    const view = playingView();
    const { screen } = await setup({
      view: { ...view, settings: { ...view.settings, options: { quick: true } } },
    }).rendered;
    await screen.getByRole('button', { name: 'Menu' }).click();
    await screen.getByRole('button', { name: 'How to play' }).click();
    await expect
      .element(screen.getByText('How the probe is played by 2, quickly'))
      .toBeVisible();
  });

  it('shows the table code beside the game’s name', async () => {
    const { screen } = await setup().rendered;
    await expect.element(screen.getByText('ABCD 2345')).toBeVisible();
  });

  it('keeps the game’s name whole on a phone while someone watches', async () => {
    const view = playingView({
      watchers: [{ id: 'watcher_wim', name: 'Wim', next: false }],
    });
    const { screen } = await setup({ view }, 390).rendered;
    await expect
      .element(screen.getByRole('button', { name: '1 watching' }))
      .toBeVisible();
    const title = screen.getByRole('heading', { level: 1 }).element();
    expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth);
  });

  it('always shows how the connection is doing', async () => {
    const { screen } = await setup().rendered;
    await expect.element(screen.getByRole('img', { name: 'Connected' })).toBeVisible();
    await screen.unmount();
    const down = await setup({
      status: { kind: 'reconnecting', attempt: 1 },
      synced: false,
    }).rendered;
    await expect
      .element(down.screen.getByRole('img', { name: 'Reconnecting' }))
      .toBeVisible();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    onTestFinished(() => void vi.restoreAllMocks());
    window.dispatchEvent(new Event('offline'));
    await expect.element(down.screen.getByRole('img', { name: 'Offline' })).toBeVisible();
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
      .element(
        screen.getByText(
          'You can come back from “Your tables” on the first page while the game runs.',
        ),
      )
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

  it('lets the last move land before the result covers the table', async () => {
    const { screen, update } = await live();
    await expect.element(screen.getByTestId('metrics')).toBeVisible();
    update({
      view: playingView({
        phase: 'finished',
        turn: null,
        result: { winners: ['seat_ana'] },
      }),
    });
    const result = screen.getByRole('heading', { name: 'Ana won' });
    await new Promise((done) => setTimeout(done, 300));
    await expect.element(result).not.toBeInTheDocument();
    await expect.element(result).toBeVisible();
    // The table it ended on stays, under the result.
    await expect.element(screen.getByTestId('metrics')).toBeInTheDocument();
  });

  it('keeps your seat as it was while the last move lands', async () => {
    const { screen, update } = await live();
    const tray = screen.getByText('tray content');
    await expect.element(tray).toBeVisible();
    update({
      view: playingView({ phase: 'finished', turn: null, result: { winners: [] } }),
    });
    await expect.element(tray).toBeVisible();
  });

  it('waits with the result for as long as the game says its ending takes', async () => {
    const { screen, update } = await live(
      { view: playingView({ game: { n: 1 } }) },
      { ...probe, endingTime: ({ n }) => n * 1000 },
    );
    await expect.element(screen.getByTestId('metrics')).toBeVisible();
    const began = performance.now();
    update({
      view: playingView({
        phase: 'finished',
        turn: null,
        game: { n: 2 },
        result: { winners: [] },
      }),
    });
    await expect
      .element(screen.getByRole('heading', { name: 'Nobody won' }))
      .toBeVisible();
    expect(performance.now() - began).toBeGreaterThan(1990);
  });

  it('shows the result early, and at the side, for a game that wants it', async () => {
    const { screen, update } = await live(
      {},
      {
        ...probe,
        endingTime: () => 60_000,
        resultAside: true,
        Table: Patient,
      },
    );
    const enough = screen.getByRole('button', { name: 'Enough' });
    // There is nothing to show yet.
    await enough.click();
    update({
      view: playingView({ phase: 'finished', turn: null, result: { winners: [] } }),
    });
    const result = screen.getByRole('heading', { name: 'Nobody won' });
    await new Promise((done) => setTimeout(done, 100));
    expect(result.elements()).toEqual([]);
    await enough.click();
    await expect.element(result).toBeVisible();
    const box = result.element().getBoundingClientRect();
    // On this upright phone, that is below.
    expect(box.top).toBeGreaterThan(window.innerHeight / 2);
  });

  it('shows the result to whoever is ahead of what the frame has told', async () => {
    const { screen, update } = await live(
      { view: playingView({ game: { n: 1 } }) },
      { ...probe, playTime: () => 60_000, endingTime: () => 60_000, Table: Patient },
    );
    const enough = screen.getByRole('button', { name: 'Enough' });
    await expect.element(enough).toBeVisible();
    update({
      view: playingView({
        phase: 'finished',
        turn: null,
        game: { n: 2 },
        result: { winners: [] },
      }),
    });
    await enough.click();
    await expect
      .element(screen.getByRole('heading', { name: 'Nobody won' }))
      .toBeVisible();
  });

  it('says nothing ahead of what the game still plays', async () => {
    const turn = (id: string) => ({ activeSeatIds: [id], deadline: null, seconds: 0 });
    const { screen, update } = await live(
      { view: playingView({ game: { n: 1 }, turn: turn('seat_ben') }) },
      {
        ...probe,
        playTime: (before, after) => (after.n - before.n) * 700,
        endingTime: () => 700,
        log: ({ n }) => [{ id: `${n}`, text: `move ${n}` }],
      },
    );
    await expect.element(screen.getByTestId('metrics')).toBeVisible();
    await screen.getByRole('button', { name: 'Log' }).click();
    const yours = screen.getByText('Your turn', { exact: true });
    const began = performance.now();
    update({ view: playingView({ game: { n: 2 }, turn: turn('seat_ana') }) });
    await expect.element(screen.getByText('move 1')).toBeVisible();
    expect(yours.elements()).toEqual([]);
    // More news on the way: it waits its turn, and nothing starts over.
    update({ view: playingView({ game: { n: 2 }, turn: turn('seat_ana') }) });
    await expect.element(screen.getByText('move 2')).toBeVisible();
    await expect.element(yours).toBeInTheDocument();
    expect(performance.now() - began).toBeGreaterThan(690);
    update({
      view: playingView({
        phase: 'finished',
        turn: null,
        game: { n: 3 },
        result: { winners: [] },
      }),
    });
    await expect
      .element(screen.getByRole('heading', { name: 'Nobody won' }))
      .toBeVisible();
    // The last move first, then the ending.
    expect(performance.now() - began).toBeGreaterThan(2_090);
  });

  it('does not play out all that a page missed while it was asleep', async () => {
    const { screen, update } = await live(
      { view: playingView({ game: { n: 0 } }) },
      {
        ...probe,
        playTime: () => 3_000,
        log: ({ n }) => [{ id: `${n}`, text: `move ${n}` }],
      },
    );
    await screen.getByRole('button', { name: 'Log' }).click();
    for (let n = 1; n <= 8; n++) update({ view: playingView({ game: { n } }) });
    await expect.element(screen.getByText('move 8'), { timeout: 2_000 }).toBeVisible();
  });

  it('shows no result for a game that is followed by a rematch at once', async () => {
    const { screen, update } = await live();
    await expect.element(screen.getByTestId('metrics')).toBeVisible();
    update({
      view: playingView({ phase: 'finished', turn: null, result: { winners: [] } }),
    });
    update({ view: playingView() });
    await new Promise((done) => setTimeout(done, 1_100));
    await expect
      .element(screen.getByRole('heading', { name: 'Nobody won' }))
      .not.toBeInTheDocument();
  });

  it('still offers Rematch when the game’s table cannot show the end', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    onTestFinished(() => void vi.restoreAllMocks());
    const view = playingView({ phase: 'finished', turn: null, result: { winners: [] } });
    const { screen } = await setup({ view }, 390, { ...probe, Table: BrokenTable })
      .rendered;
    await expect.element(screen.getByRole('button', { name: 'Rematch' })).toBeVisible();
  });

  it('gives the stage, the players and the tray one place to share things, also after a rematch', async () => {
    const first = playingView();
    const { screen, update } = await live({ view: first }, sharing);
    await screen.getByRole('button', { name: 'Tap' }).click();
    await expect.element(screen.getByText('the stage sees 1')).toBeVisible();
    await expect.element(screen.getByText('You sees 1')).toBeVisible();
    update({ view: { ...first, gameNumber: first.gameNumber + 1 } });
    await expect.element(screen.getByText('the stage sees 1')).toBeVisible();
  });

  it('starts a rematch on a fresh table', async () => {
    const { screen, update } = await live({
      view: playingView({ phase: 'finished', turn: null, result: { winners: [] } }),
    });
    await expect
      .element(screen.getByRole('heading', { name: 'Nobody won' }))
      .toBeVisible();
    const before = screen.getByTestId('metrics').element();
    update({ view: playingView({ gameNumber: 2 }) });
    await expect
      .element(screen.getByRole('heading', { name: 'Nobody won' }))
      .not.toBeInTheDocument();
    expect(before.isConnected).toBe(false);
  });

  it('starts a rematch on a fresh table, also for a player who missed the end', async () => {
    const { screen, update } = await live();
    await expect.element(screen.getByTestId('metrics')).toBeVisible();
    const before = screen.getByTestId('metrics').element();
    // Offline for the last move, the result and the rematch.
    update({ view: playingView({ gameNumber: 2 }) });
    expect(before.isConnected).toBe(false);
  });

  it('lists what happened in order, the platform’s lines among the game’s', async () => {
    const ui = {
      ...probe,
      log: (game: ProbeView, nameOf: (seatId: string) => string) =>
        Array.from({ length: game.n }, (_, i) => ({
          id: `m${i}`,
          text: `move ${i} on ${nameOf('seat_ben')}`,
        })),
    };
    const { screen, update } = await live({ view: playingView({ game: { n: 1 } }) }, ui);
    await expect.element(screen.getByTestId('metrics')).toBeVisible();
    update({}, [{ id: 'table-0', text: 'Ben left' }]);
    update({ view: playingView({ game: { n: 3 } }) });
    update({}, [
      { id: 'table-0', text: 'Ben left' },
      { id: 'table-1', text: 'Ana won' },
    ]);
    await screen.getByRole('button', { name: 'Log' }).click();
    const lines = screen.getByRole('dialog').getByRole('listitem');
    await expect
      .poll(() => lines.elements().map((line) => line.textContent))
      .toEqual([
        'move 0 on Ben',
        'Ben left',
        'move 1 on Ben',
        'move 2 on Ben',
        'Ana won',
      ]);
  });
});

describe('the table’s room', () => {
  afterEach(async () => {
    await page.viewport(414, 896);
  });

  for (const [width, height] of [
    [390, 844],
    [1180, 820],
  ] as const) {
    it(`stays the same whoever’s turn it is, with a turn clock, at ${width}×${height}`, async () => {
      await page.viewport(width, height);
      const bottom = async (active: string) => {
        const view = playingView({
          settings: { ...DEFAULT_SETTINGS, turnTimerSec: 60 },
          turn: { activeSeatIds: [active], deadline: Date.now() + 40_000, seconds: 60 },
        });
        const { screen } = await setup({ view }, width, probe, undefined, height)
          .rendered;
        const metrics = screen.getByTestId('metrics');
        await expect.element(metrics).toBeInTheDocument();
        await expect
          .element(screen.getByRole('region', { name: 'Your seat' }))
          .toMatchTextContent('tray content');
        const read = () =>
          JSON.parse(metrics.element().textContent ?? '{}').insets.bottom;
        await expect.poll(read).toBeGreaterThan(0);
        const found: number = read();
        await cleanup();
        return found;
      };
      const theirs = await bottom('seat_ben');
      expect(await bottom('seat_ana')).toBe(theirs);
    });
  }
});

describe('seating', () => {
  afterEach(async () => {
    await page.viewport(414, 896);
  });

  /** Five players, Cleo to play with 24 s of a 60 s turn left, seen by Ana. */
  const five = () =>
    playingView({
      seats: ['Ana', 'Ben', 'Cleo', 'Dev', 'Eve'].map((name) => ({
        id: `seat_${name.toLowerCase()}`,
        name,
        owl: owlFor(`seat_${name.toLowerCase()}`),
        connected: true,
        ready: true,
        open: false,
      })),
      settings: { ...DEFAULT_SETTINGS, turnTimerSec: 60 },
      turn: { activeSeatIds: ['seat_cleo'], deadline: Date.now() + 24_000, seconds: 60 },
    });

  const overlaps = (a: DOMRect, b: DOMRect) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  for (const seating of ['around', 'rail'] as const) {
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [1180, 820],
      [1920, 1080],
    ] as const) {
      it(`seats everyone ${seating} at ${width}×${height}, clear of the tray and the controls`, async () => {
        await page.viewport(width, height);
        const { screen } = await setup(
          { view: five() },
          width,
          { ...probe, seating },
          undefined,
          height,
        ).rendered;
        const tray = screen.getByRole('region', { name: 'Your seat' });
        await expect.element(tray).toMatchTextContent('tray content');
        const seatBoxes = screen
          .getByRole('list', { name: 'Seats' })
          .getByRole('listitem');
        await expect
          .poll(() => seatBoxes.elements().length)
          .toBe(seating === 'rail' ? 5 : 4);
        const trayBox = tray.element().getBoundingClientRect();
        const controls = [
          screen.getByRole('heading', { name: 'Probe' }),
          screen.getByRole('button', { name: 'Menu' }),
          screen.getByRole('button', { name: /^Chat/ }),
          screen.getByRole('button', { name: 'Log' }),
        ].map((c) => c.element().getBoundingClientRect());
        // What shows of each seat: a rail that doesn't fit scrolls, and clips the rest.
        const list = screen
          .getByRole('list', { name: 'Seats' })
          .element()
          .getBoundingClientRect();
        for (const seat of seatBoxes.elements()) {
          const whole = seat.getBoundingClientRect();
          const box = DOMRect.fromRect({
            x: whole.left,
            y: Math.max(whole.top, list.top),
            width: whole.width,
            height: Math.max(
              0,
              Math.min(whole.bottom, list.bottom) - Math.max(whole.top, list.top),
            ),
          });
          // A row scrolled wholly out of the rail shows nothing.
          if (box.height === 0) continue;
          expect(overlaps(box, trayBox), seat.textContent ?? '').toBe(false);
          for (const control of controls) {
            expect(overlaps(box, control), seat.textContent ?? '').toBe(false);
          }
          if (seating === 'around') expect(box.bottom).toBeLessThanOrEqual(trayBox.top);
        }
        // Every seat's anchor is the centre of its avatar, in stage coordinates.
        const stageBox = screen
          .getByRole('main', { name: 'Table' })
          .element()
          .getBoundingClientRect();
        const anchors = () =>
          (
            JSON.parse(screen.getByTestId('metrics').element().textContent ?? '{}') as {
              seats: Record<string, { x: number; y: number }>;
            }
          ).seats;
        await expect.poll(() => Object.keys(anchors()).length).toBeGreaterThanOrEqual(4);
        for (const [id, at] of Object.entries(anchors())) {
          const avatar = document
            .querySelector(`[data-seat-anchor="${id}"]`)
            ?.getBoundingClientRect();
          if (avatar === undefined) throw new Error(`no avatar for ${id}`);
          expect(
            Math.abs(avatar.left + avatar.width / 2 - stageBox.left - at.x),
          ).toBeLessThanOrEqual(1);
          expect(
            Math.abs(avatar.top + avatar.height / 2 - stageBox.top - at.y),
          ).toBeLessThanOrEqual(1);
        }
      });
    }
  }

  describe('with players the game draws', () => {
    /** As large as a wanted poster would be: a sixth of the screen's height, less on short ones. */
    const size = ({ width, height }: { width: number; height: number }) => {
      const w = width < 640 ? 78 : Math.round(Math.max(72, height * 0.155));
      return { width: w, height: Math.round(w * 1.27) };
    };
    const player: NonNullable<(typeof probe)['Player']> = {
      size,
      view: ({ seatId, name, active }) => (
        <div data-testid={`drawn-${seatId}`}>
          {name} {active ? 'plays' : 'waits'}
        </div>
      ),
    };
    const drawn: typeof probe = { ...probe, Player: player };
    const names = ['Ana', 'Ben', 'Cleo', 'Dev', 'Eve', 'Fay', 'Gus'];
    /** A full table of seven, Cleo to play, Ben away, seen by Ana. */
    const seven = () =>
      playingView({
        players: names.map((name) => `seat_${name.toLowerCase()}`),
        seats: names.map((name) => ({
          id: `seat_${name.toLowerCase()}`,
          name,
          owl: owlFor(`seat_${name.toLowerCase()}`),
          connected: name !== 'Ben',
          ready: true,
          open: false,
        })),
        turn: {
          activeSeatIds: ['seat_cleo'],
          deadline: Date.now() + 24_000,
          seconds: 60,
        },
      });

    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [1180, 820],
      [1600, 900],
    ] as const) {
      it(`keeps seven apart, and off the tray and the controls, at ${width}×${height}`, async () => {
        await page.viewport(width, height);
        const { screen } = await setup({ view: seven() }, width, drawn, undefined, height)
          .rendered;
        await expect.element(screen.getByTestId('drawn-seat_gus')).toBeVisible();
        const box = (el: Element) => el.getBoundingClientRect();
        const seats = [...document.querySelectorAll('[data-seat-anchor]')];
        expect(seats).toHaveLength(7);
        const stage = box(screen.getByRole('main', { name: 'Table' }).element());
        const controls = [
          screen.getByRole('heading', { name: 'Probe' }),
          screen.getByRole('button', { name: 'Menu' }),
          screen.getByRole('button', { name: /^Chat/ }),
          screen.getByRole('button', { name: 'Log' }),
        ].map((c) => box(c.element()));
        const others = seats.filter(
          (el) => el.getAttribute('data-seat-anchor') !== 'seat_ana',
        );
        const tray = box(screen.getByRole('region', { name: 'Your seat' }).element());
        for (const [k, el] of others.entries()) {
          const seat = box(el);
          const id = el.getAttribute('data-seat-anchor') ?? '';
          expect([seat.width, seat.height], id).toEqual(
            Object.values(size({ width, height: stage.height })),
          );
          expect(seat.left, id).toBeGreaterThanOrEqual(stage.left);
          expect(seat.right, id).toBeLessThanOrEqual(stage.right);
          for (const other of [...controls, tray, ...others.slice(k + 1).map(box)]) {
            expect(overlaps(seat, other), id).toBe(false);
          }
        }
      });
    }

    it('lets a player be tapped to make a move, unless one is under way', async () => {
      const tapped: typeof probe = {
        ...probe,
        Player: {
          ...player,
          view: ({ name, send, pending, connected }) => (
            <button
              type="button"
              className="pointer-events-auto"
              disabled={pending !== null || !connected}
              onClick={() => send({ go: true })}
            >
              Aim at {name}
            </button>
          ),
        },
      };
      const { client, rendered } = setup({ view: seven() }, 390, tapped);
      const { screen } = await rendered;
      await screen.getByRole('button', { name: 'Aim at Cleo' }).click();
      expect(client.act).toHaveBeenCalledWith({ go: true });
      await screen.unmount();
      for (const busy of [{ pending: { go: true } }, { synced: false }]) {
        const later = await setup({ view: seven(), ...busy }, 390, tapped).rendered;
        for (const name of ['Aim at Cleo', 'Aim at You']) {
          await expect.element(later.screen.getByRole('button', { name })).toBeDisabled();
        }
        await later.screen.unmount();
      }
    });

    it('lets the game place the others, in turn order and each in its own size', async () => {
      await page.viewport(1180, 820);
      const places = vi.fn((count: number, _stage: StageSize, insets: StageInsets) =>
        Array.from({ length: count }, (_, i) => ({
          x: 20 + i * 100,
          y: insets.top + i,
          width: 80 + i,
          height: 60,
        })),
      );
      const placing: typeof probe = { ...drawn, Player: { ...player, places } };
      const { screen } = await setup(
        { view: { ...seven(), you: 'seat_cleo' } },
        1180,
        placing,
        undefined,
        820,
      ).rendered;
      await expect.element(screen.getByTestId('drawn-seat_gus')).toBeVisible();
      const stage = screen.getByRole('main', { name: 'Table' }).element();
      const header = document.querySelector('[data-frame-edge="top"]');
      const at = (id: string) => {
        const s = stage.getBoundingClientRect();
        const r = document
          .querySelector(`[data-seat-anchor="${id}"]`)
          ?.getBoundingClientRect();
        return r && [r.left - s.left, r.top - s.top, r.width, r.height].map(Math.round);
      };
      const top = Math.round(header?.getBoundingClientRect().height ?? 0);
      const after = ['dev', 'eve', 'fay', 'gus', 'ana', 'ben'];
      for (const [i, name] of after.entries()) {
        await expect
          .poll(() => at(`seat_${name}`), { message: name })
          .toEqual([20 + i * 100, top + i, 80 + i, 60]);
      }
      expect(at('seat_cleo')?.slice(2)).toEqual(
        Object.values(size({ width: 1180, height: 820 })),
      );
    });

    it('puts the seat’s anchor in the middle of the drawn player', async () => {
      await page.viewport(1180, 820);
      const { screen } = await setup({ view: seven() }, 1180, drawn).rendered;
      const player = screen.getByTestId('drawn-seat_dev');
      await expect.element(player).toBeVisible();
      const stage = screen.getByRole('main', { name: 'Table' }).element();
      const middle = () => {
        const r = document
          .querySelector('[data-seat-anchor="seat_dev"]')
          ?.getBoundingClientRect();
        const s = stage.getBoundingClientRect();
        return r === undefined
          ? []
          : [r.left + r.width / 2 - s.left, r.top + r.height / 2 - s.top].map(Math.round);
      };
      const anchor = () => {
        const { seats } = JSON.parse(
          screen.getByTestId('metrics').element().textContent ?? '{}',
        ) as { seats: Record<string, { x: number; y: number }> };
        return [seats.seat_dev?.x, seats.seat_dev?.y];
      };
      await expect.poll(anchor).toEqual(middle());
    });

    it('adds whose turn it is, the clock and who is away', async () => {
      await page.viewport(1180, 820);
      const { screen } = await setup({ view: seven() }, 1180, drawn).rendered;
      await expect
        .element(screen.getByTestId('drawn-seat_cleo'))
        .toHaveTextContent('Cleo plays');
      const seat = (name: string) =>
        screen.getByRole('listitem').filter({ hasText: name });
      await expect
        .element(seat('Cleo').getByRole('timer', { name: /Cleo/ }))
        .toMatchTextContent(/0:2[34]/);
      await expect.element(seat('Ben').getByText('Away')).toBeVisible();
      const mine = screen.getByRole('region', { name: 'Your seat' });
      await expect
        .element(mine.getByTestId('drawn-seat_ana'))
        .toHaveTextContent('You waits');
      // A game's own drawing may have stars of its own: the people panel says who is host.
      expect(mine.getByText('★').elements()).toEqual([]);
      // The avatars are gone: the game draws everyone.
      expect(screen.getByRole('img', { name: /Cleo|Ana|Ben/ }).elements()).toEqual([]);
    });

    it('shows whoever sat down after the game as the platform does', async () => {
      await page.viewport(1180, 820);
      const view = seven();
      const late = { ...view, players: view.players.slice(0, 6) };
      const { screen } = await setup({ view: late }, 1180, drawn).rendered;
      await expect.element(screen.getByRole('img', { name: /Gus/ })).toBeVisible();
      expect(screen.getByTestId('drawn-seat_gus').elements()).toEqual([]);
    });
  });

  it('lets the host tap Rematch and Leave on the result screen, with five at a phone table', async () => {
    await page.viewport(390, 844);
    const view = {
      ...five(),
      phase: 'finished' as const,
      result: { winners: ['seat_ben'] },
    };
    const { screen } = await setup({ view }, 390).rendered;
    for (const name of ['Rematch', 'Leave']) {
      const button = screen.getByRole('button', { name, exact: true });
      await expect.element(button).toBeVisible();
      const box = button.element().getBoundingClientRect();
      const hit = document.elementFromPoint(
        box.left + box.width / 2,
        box.top + box.height / 2,
      );
      expect(button.element().contains(hit), name).toBe(true);
    }
  });

  const wim = { id: 'watcher_wim', name: 'Wim', next: false };
  const [ana, ben] = playingView().seats;
  if (ana === undefined || ben === undefined) throw new Error('two players');
  const empty = { ...ben, open: true, connected: false };

  it('gives a watcher the table without a tray or a seat', async () => {
    const view = playingView({ you: null, watcher: wim.id, watchers: [wim] });
    const { screen } = await setup({ view }, 390).rendered;
    await expect.element(screen.getByText('You’re watching')).toBeVisible();
    await expect.element(screen.getByText('tray content')).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole('region', { name: 'Your seat' }))
      .not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Menu' }).click();
    await screen.getByRole('button', { name: 'Leave the table' }).click();
    await expect.element(screen.getByText(/You can come back/)).not.toBeInTheDocument();
  });

  it('lets a watcher ask for a seat nobody sits in', async () => {
    const view = playingView({
      you: null,
      watcher: wim.id,
      watchers: [wim],
      seats: [ana, empty],
    });
    const { client, rendered } = setup({ view }, 390);
    const { screen } = await rendered;
    await screen.getByRole('button', { name: 'Take Ben’s seat' }).click();
    // With an owl of their own, in a colour nobody at the table has.
    expect(client.claim).toHaveBeenCalledWith(
      { id: 'seat_ben', name: 'Ben', owl: owlFor('seat_ben'), open: true },
      { name: 'Wim', owl: expect.any(Object) },
    );
    expect(client.claim.mock.lastCall?.[1]?.owl?.colour).not.toBe(ana.owl.colour);
    // The client's own method, not torn off it.
    expect(client.claim.mock.contexts).toEqual([client]);
  });

  describe('a watcher who wants to play the next game', () => {
    const next = 'Join the next game';
    const watched = (over: Partial<RoomView<unknown>> = {}) =>
      playingView({ you: null, watcher: wim.id, watchers: [wim], ...over });
    const xan = { id: 'watcher_x', name: 'Xan', next: true };

    it('can say so, and think again', async () => {
      const { client, rendered } = setup({ view: watched() }, 390);
      const { screen } = await rendered;
      await screen.getByRole('button', { name: next }).click();
      expect(client.send).toHaveBeenLastCalledWith({ t: 'next', join: true });
    });

    it('is told they are in it, and can still get out', async () => {
      const view = watched({ watchers: [{ ...wim, next: true }] });
      const { client, rendered } = setup({ view }, 390);
      const { screen } = await rendered;
      await expect.element(screen.getByText('You’re in the next game')).toBeVisible();
      await expect.element(screen.getByText('You’re watching')).not.toBeInTheDocument();
      await screen.getByRole('button', { name: 'Cancel' }).click();
      expect(client.send).toHaveBeenLastCalledWith({ t: 'next', join: false });
    });

    it('is not offered a seat that others are waiting for', async () => {
      const seats = Array.from({ length: 9 }, (_, i) => ({ ...ana, id: `seat_${i}` }));
      const view = watched({ seats, watchers: [xan, wim] });
      const { screen } = await setup({ view }, 390).rendered;
      await expect.element(screen.getByText('You’re watching')).toBeVisible();
      await expect
        .element(screen.getByRole('button', { name: next }))
        .not.toBeInTheDocument();
    });

    it('hears it when there may be no seat for them after all', async () => {
      const seats = Array.from({ length: 9 }, (_, i) => ({ ...ana, id: `seat_${i}` }));
      const view = watched({ seats, watchers: [xan, { ...wim, next: true }] });
      const { screen } = await setup({ view }, 390).rendered;
      await expect.element(screen.getByText('Waiting for a free seat')).toBeVisible();
    });

    it('is not asked once the game is over', async () => {
      const view = watched({ phase: 'finished', turn: null });
      const { screen } = await setup({ view }, 390).rendered;
      await expect.element(screen.getByText('You’re watching')).toBeVisible();
      await expect
        .element(screen.getByRole('button', { name: next }))
        .not.toBeInTheDocument();
    });
  });

  it('lets a watcher sit down after the game', async () => {
    const view = playingView({
      phase: 'finished',
      turn: null,
      result: { winners: ['seat_ana'] },
      you: null,
      watcher: wim.id,
      watchers: [wim],
    });
    const { client, rendered } = setup({ view }, 390);
    const { screen } = await rendered;
    await screen.getByRole('button', { name: 'Sit down' }).click();
    expect(client.connect).toHaveBeenCalledWith({ name: 'Wim' });
  });

  it('says how many are watching, and who', async () => {
    const view = playingView({
      watchers: [wim, { id: 'watcher_x', name: 'Xan', next: false }],
    });
    const { client, rendered } = setup({ view }, 1280);
    const { screen } = await rendered;
    await screen.getByRole('button', { name: '2 watching' }).click();
    await expect
      .element(screen.getByRole('dialog', { name: 'People' }).getByText('Xan'))
      .toBeVisible();
    await screen.getByRole('button', { name: 'Remove Xan' }).click();
    await screen.getByRole('button', { name: 'Remove', exact: true }).click();
    expect(client.send).toHaveBeenCalledWith({ t: 'remove', id: 'watcher_x' });
  });

  it('keeps people and settings in the menu', async () => {
    const { screen } = await setup({}, 390).rendered;
    await screen.getByRole('button', { name: 'Menu' }).click();
    await screen.getByRole('button', { name: 'People' }).click();
    await expect.element(screen.getByRole('list', { name: 'Players' })).toBeVisible();
    await screen.getByRole('button', { name: 'Close' }).click();
    await screen.getByRole('button', { name: 'Menu' }).click();
    await screen.getByRole('button', { name: 'Settings' }).click();
    await expect.element(screen.getByText('Turn timer: Off')).toBeVisible();
  });

  it('tells a screen reader how the game ended', async () => {
    const view = playingView({
      phase: 'finished',
      turn: null,
      result: { winners: ['seat_ana'] },
    });
    const { screen } = await setup({ view }, 390).rendered;
    await expect
      .element(screen.getByRole('status').filter({ hasText: 'Ana won' }))
      .toBeInTheDocument();
  });

  it('opens the settings from the result, to change them', async () => {
    const view = playingView({
      phase: 'finished',
      turn: null,
      result: { winners: ['seat_ana'] },
    });
    const { client, rendered } = setup({ view }, 390);
    const { screen } = await rendered;
    await screen.getByRole('button', { name: 'Change settings' }).click();
    await screen.getByRole('switch', { name: 'Friends can watch' }).click();
    expect(client.send).toHaveBeenCalledWith({
      t: 'settings',
      settings: { ...DEFAULT_SETTINGS, watching: false },
    });
  });

  it('marks a seat nobody sits in', async () => {
    const { screen } = await setup({ view: playingView({ seats: [ana, empty] }) }, 1280)
      .rendered;
    await expect.element(screen.getByText('Empty seat')).toBeVisible();
  });

  it('keeps a newcomer out of the last game’s hands', async () => {
    const dana = { ...ana, id: 'seat_dana', name: 'Dana' };
    const view = playingView({
      phase: 'finished',
      turn: null,
      result: { winners: ['seat_ana'] },
      seats: [ana, ben, dana],
      you: 'seat_dana',
    });
    const { screen } = await setup({ view }, 1280, strict).rendered;
    await expect.element(screen.getByText('table for an onlooker')).toBeVisible();
    await expect.element(screen.getByText(/tray for/)).not.toBeInTheDocument();
    await expect.element(screen.getByText('You’re in the next game.')).toBeVisible();
  });

  it('gives the tray the whole width of a phone, with you between Chat and Log below it', async () => {
    await page.viewport(390, 844);
    const { screen } = await setup({ view: five() }, 390, wideTray, undefined, 844)
      .rendered;
    const box = (el: Element) => el.getBoundingClientRect();
    const tray = box(screen.getByText('tray content').element());
    expect(tray.width).toBeGreaterThanOrEqual(350);
    const you = box(
      document.querySelector('[data-seat-anchor="seat_ana"]') ?? document.body,
    );
    const chat = box(screen.getByRole('button', { name: /^Chat/ }).element());
    const log = box(screen.getByRole('button', { name: 'Log' }).element());
    for (const low of [you, chat, log])
      expect(low.top).toBeGreaterThanOrEqual(tray.bottom);
    expect(you.left).toBeGreaterThan(chat.right);
    expect(you.right).toBeLessThan(log.left);
    // The buttons under the edges of your seat still take a tap.
    await screen.getByRole('button', { name: 'Log' }).click();
    await expect.element(screen.getByRole('dialog', { name: 'Table log' })).toBeVisible();
  });

  it('drains a ring around the player whose turn it is', async () => {
    const { screen } = await setup({ view: five() }).rendered;
    const ring = screen.getByRole('timer', { name: /Cleo/ });
    await expect.element(ring).toMatchTextContent(/0:2[34]/);
    const fraction = Number(
      ring.element().closest('[data-fraction]')?.getAttribute('data-fraction'),
    );
    expect(fraction).toBeGreaterThan(0.37);
    expect(fraction).toBeLessThanOrEqual(0.4);
  });

  it('drains the ring from the length of a step shorter than a turn', async () => {
    const view = five();
    const turn = {
      activeSeatIds: ['seat_cleo'],
      deadline: Date.now() + 10_000,
      seconds: 20,
    };
    const { screen } = await setup({ view: { ...view, turn } }).rendered;
    const ring = screen.getByRole('timer', { name: /Cleo/ });
    await expect.element(ring).toBeVisible();
    const fraction = Number(
      ring.element().closest('[data-fraction]')?.getAttribute('data-fraction'),
    );
    expect(fraction).toBeGreaterThan(0.4);
    expect(fraction).toBeLessThanOrEqual(0.5);
  });

  it('shows your seconds in your seat on your turn', async () => {
    const view = playingView({
      settings: { ...DEFAULT_SETTINGS, turnTimerSec: 60 },
      turn: { activeSeatIds: ['seat_ana'], deadline: Date.now() + 24_000, seconds: 60 },
    });
    const { screen } = await setup({ view }).rendered;
    const seat = screen.getByRole('region', { name: 'Your seat' });
    await expect.element(seat.getByRole('timer')).toMatchTextContent(/0:2[34]/);
  });
});

// Only Chromium lets a test drag a real finger.
const fingers = server.browser === 'chromium';

describe('touch', () => {
  for (const [direction, dx, dy] of [
    ['up', 0, -60],
    ['sideways', 60, 0],
  ] as const) {
    it.runIf(fingers)(
      `keeps the page still when a finger drags ${direction} on the table or your seat`,
      async () => {
        const { screen } = await setup().rendered;
        const tray = screen.getByText('tray content');
        await expect.element(tray).toBeVisible();
        const stage = screen.getByRole('main', { name: 'Table' });
        expect(await browserPans(stage.element(), dx, dy), 'the stage').toBe(false);
        expect(await browserPans(tray.element(), dx, dy), 'your seat').toBe(false);
      },
    );
  }

  it('selects neither text nor pictures, whatever is held or dragged over', async () => {
    const { screen } = await setup({}, 390, {
      ...probe,
      Table: PictureTable,
    }).rendered;
    for (const text of ['Somebody shoots', 'tray content', 'Probe']) {
      const words = screen.getByText(text, { exact: true });
      await expect.element(words).toBeVisible();
      await words.tripleClick();
      expect(getSelection()?.toString(), text).toBe('');
    }
    // A long press would open the phone's menu for the picture it lands on.
    const picture = screen.getByRole('img', { name: 'A poster' }).element();
    const { left, top } = picture.getBoundingClientRect();
    expect(document.elementFromPoint(left + 40, top + 40)?.tagName).toBe('BUTTON');
  });

  it('still lets you copy a chat message and the table code, and edit what you type', async () => {
    const { screen } = await setup({
      chat: [chatMessage({ text: 'bring snacks' })],
    }).rendered;
    await screen.getByRole('button', { name: /^Chat/ }).click();
    await screen.getByText('bring snacks').tripleClick();
    expect(getSelection()?.toString()).toContain('bring snacks');
    const input = screen.getByRole('textbox', { name: 'Message' });
    await input.fill('hello');
    await input.tripleClick();
    await userEvent.keyboard('bye');
    await expect.element(input).toHaveValue('bye');
    await screen.getByRole('button', { name: 'Close' }).click();
    await screen.getByRole('button', { name: 'Menu' }).click();
    await screen.getByRole('dialog').getByText('ABCD 2345').tripleClick();
    expect(getSelection()?.toString()).toContain('ABCD 2345');
  });

  it.runIf(fingers)('still lets a game scroll a part of its own', async () => {
    const { screen } = await setup({}, 390, {
      ...probe,
      Table: ScrollingTable,
    }).rendered;
    const scroller = screen.getByTestId('scroller');
    await expect.element(scroller).toBeVisible();
    expect(await browserPans(scroller.element(), 0, -60)).toBe(true);
    await expect.poll(() => scroller.element().scrollTop).toBeGreaterThan(0);
  });

  it.runIf(CSS.supports('overscroll-behavior', 'none'))(
    'turns off bounce and pull-to-refresh for the page while a table is open',
    async () => {
      const { screen } = await setup().rendered;
      await expect.element(screen.getByText('tray content')).toBeVisible();
      expect(getComputedStyle(document.documentElement).overscrollBehaviorY).toBe('none');
    },
  );
});
