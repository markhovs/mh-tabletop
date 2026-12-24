import {
  DEFAULT_SETTINGS,
  type GameOptions,
  owlFor,
  PROTOCOL_VERSION,
  type RoomView,
} from '@mh-tabletop/platform';
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { RoomInfo } from '../room/api';
import type { RoomClientDeps } from '../room/client';
import { deployWatch } from '../room/deploys';
import { localSeatStore } from '../room/seats';
import { FakeSocket } from '../test/fake-socket';
import { lobbyView, playingView, roomInfo } from '../test/fixtures';
import { renderWithRouter } from '../test/router';
import { TablePage } from './TablePage';

const CODE = 'ABCD2345';
const SECRET = 'a'.repeat(43);

function deps(info: RoomInfo | null = roomInfo()) {
  return (): RoomClientDeps => ({
    socketUrl: `wss://rooms.test/rooms/${CODE}/ws`,
    seats: localSeatStore(localStorage),
    page: { id: 'test-page', fresh: false },
    info: async () => info,
    end: async () => null,
    WebSocket: FakeSocket as unknown as typeof WebSocket,
    now: () => Date.now(),
    steady: () => performance.now(),
    chatSeen: { get: () => null, set: () => {} },
    random: () => 0.5,
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
    onWake: () => () => {},
    online: () => true,
    onOffline: () => () => {},
    deploys: deployWatch(),
    updated: () => {},
  });
}

const holdSeat = () =>
  localSeatStore(localStorage).put({
    code: CODE,
    gameId: 'sandbox',
    seatId: 'seat_ana',
    seatSecret: SECRET,
    name: 'Ana',
    savedAt: 1,
  });

beforeEach(() => {
  FakeSocket.reset();
  localStorage.clear();
});
afterEach(() => localStorage.clear());

describe('the table page', () => {
  it('offers a seat to someone who opens an invite, then shows the lobby', async () => {
    // The owl they were last time.
    const owl = { colour: 8, tufts: 3, eyes: 0, extra: 1 };
    localSeatStore(localStorage).setLastOwl(owl);
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps()} />,
    );
    await userEvent.fill(screen.getByRole('textbox', { name: 'Your name' }), 'Ana');
    await screen.getByRole('button', { name: 'Join' }).click();
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([
      { t: 'join', v: PROTOCOL_VERSION, page: 'test-page', name: 'Ana', owl },
    ]);
    FakeSocket.last.receive({
      t: 'welcome',
      seatId: 'seat_ana',
      seatSecret: SECRET,
    });
    FakeSocket.last.receive({ t: 'room', view: lobbyView(), now: Date.now() });
    await expect.element(screen.getByRole('list', { name: 'Players' })).toBeVisible();
    expect(localSeatStore(localStorage).lastName()).toBe('Ana');
  });

  it('goes straight back to the table for a seat this browser holds', async () => {
    holdSeat();
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps()} />,
    );
    FakeSocket.last.open();
    FakeSocket.last.receive({ t: 'room', view: lobbyView(), now: Date.now() });
    await expect.element(screen.getByRole('list', { name: 'Players' })).toBeVisible();
  });

  it('asks for as many players as the game needs with the table’s options', async () => {
    localSeatStore(localStorage).put({
      code: CODE,
      gameId: 'shootout',
      seatId: 'seat_ana',
      seatSecret: SECRET,
      name: 'Ana',
      savedAt: 1,
    });
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps(roomInfo({ gameId: 'shootout' }))} />,
    );
    FakeSocket.last.open();
    const three = (options: GameOptions) =>
      lobbyView({
        gameId: 'shootout',
        settings: { ...DEFAULT_SETTINGS, options },
        seats: ['ana', 'ben', 'cy'].map((name) => ({
          id: `seat_${name}`,
          name,
          owl: owlFor(`seat_${name}`),
          connected: true,
          ready: true,
          open: false,
        })),
      });
    FakeSocket.last.receive({ t: 'room', view: three({}), now: Date.now() });
    await expect.element(screen.getByText('Needs at least 4 players')).toBeVisible();
    FakeSocket.last.receive({
      t: 'room',
      view: three({ cowtown: true }),
      now: Date.now(),
    });
    await expect
      .element(screen.getByText('Needs at least 4 players'))
      .not.toBeInTheDocument();
  });

  it('moves from the lobby to the table when the game starts', async () => {
    holdSeat();
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps()} />,
    );
    FakeSocket.last.open();
    FakeSocket.last.receive({ t: 'room', view: lobbyView(), now: Date.now() });
    await expect.element(screen.getByRole('list', { name: 'Players' })).toBeVisible();
    FakeSocket.last.receive({
      t: 'room',
      view: playingView({ game: null }),
      now: Date.now(),
    });
    await expect.element(screen.getByRole('list', { name: 'Seats' })).toBeVisible();
    await expect
      .element(screen.getByRole('list', { name: 'Players' }))
      .not.toBeInTheDocument();
    await screen.getByRole('button', { name: 'Log' }).click();
    await expect.element(screen.getByText('Game started', { exact: true })).toBeVisible();
  });

  it('opens the lobby without flashing the table first', async () => {
    holdSeat();
    // Load the sandbox's table once, as an earlier game in this tab would have.
    const warm = await renderWithRouter(<TablePage code={CODE} makeDeps={deps()} />);
    FakeSocket.last.open();
    FakeSocket.last.receive({
      t: 'room',
      view: playingView({ game: null }),
      now: Date.now(),
    });
    await expect.element(warm.screen.getByRole('list', { name: 'Seats' })).toBeVisible();
    await warm.screen.unmount();

    let flashed = false;
    const watch = new MutationObserver(() => {
      if (document.querySelector('[aria-label="Seats"]') !== null) flashed = true;
    });
    watch.observe(document.body, { childList: true, subtree: true });
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps()} />,
    );
    FakeSocket.last.open();
    FakeSocket.last.receive({ t: 'room', view: lobbyView(), now: Date.now() });
    await expect.element(screen.getByRole('list', { name: 'Players' })).toBeVisible();
    watch.disconnect();
    expect(flashed).toBe(false);
  });

  it('follows a password being turned on and off, keeping what was typed', async () => {
    localSeatStore(localStorage).setLastName('Ana');
    let password = false;
    const changing = () => ({ ...deps()(), info: async () => roomInfo({ password }) });
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={changing} />,
    );
    const name = screen.getByRole('textbox', { name: 'Your name' });
    const field = screen.getByRole('textbox', { name: 'Table password' });
    await expect.element(name).toHaveValue('Ana');
    await userEvent.fill(name, 'Anouk');
    password = true;
    await expect.element(field).toBeVisible();
    await expect.element(name).toHaveValue('Anouk');
    password = false;
    await expect.element(field).not.toBeInTheDocument();
    await expect.element(name).toHaveValue('Anouk');
  });

  it('ends a game everybody left, and then offers a seat', async () => {
    let info = roomInfo({ phase: 'playing', deserted: 25 * 60_000, password: true });
    const over = { ...info, phase: 'finished' as const, deserted: null };
    const answers = [
      { code: 'wrong_password' as const, message: 'That isn’t the table’s password.' },
      null,
    ];
    const asked: unknown[] = [];
    const makeDeps = () => ({
      ...deps()(),
      info: async () => info,
      end: async (code: string, key: { password?: string }) => {
        asked.push([code, key]);
        const answer = answers.shift() ?? null;
        if (answer === null) info = over;
        return answer;
      },
    });
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={makeDeps} />,
    );
    const field = screen.getByRole('textbox', { name: 'Table password' });
    await userEvent.fill(field, 'open says me');
    await screen.getByRole('button', { name: 'End this game' }).click();
    await screen.getByRole('button', { name: 'Yes, end it' }).click();
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('That isn’t the table’s password.');
    await userEvent.fill(field, 'open sesame');
    await screen.getByRole('button', { name: 'Yes, end it' }).click();
    await expect.element(screen.getByRole('button', { name: 'Join' })).toBeVisible();
    await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
    expect(asked).toEqual([
      [CODE, { password: 'open says me' }],
      [CODE, { password: 'open sesame' }],
    ]);
  });

  it('says so when the table can’t be asked to end its game', async () => {
    const makeDeps = () => ({
      ...deps(roomInfo({ phase: 'playing', deserted: 25 * 60_000 }))(),
      end: () => Promise.reject(new Error('offline')),
    });
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={makeDeps} />,
    );
    await screen.getByRole('button', { name: 'End this game' }).click();
    await screen.getByRole('button', { name: 'Yes, end it' }).click();
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('The table didn’t answer. Try again.');
    await expect
      .element(screen.getByRole('button', { name: 'Yes, end it' }))
      .toBeEnabled();
  });

  it('keeps what was typed when the table turns a join down', async () => {
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps(roomInfo({ password: true }))} />,
    );
    await userEvent.fill(screen.getByRole('textbox', { name: 'Your name' }), 'Dana');
    const field = screen.getByRole('textbox', { name: 'Table password' });
    await userEvent.fill(field, 'open says me');
    await screen.getByRole('button', { name: 'Join' }).click();
    FakeSocket.last.open();
    expect(FakeSocket.last.messages[0]).toMatchObject({
      t: 'join',
      password: 'open says me',
    });
    const message = 'That isn’t the table’s password.';
    FakeSocket.last.receive({ t: 'error', code: 'wrong_password', message, of: 'join' });
    await expect.element(screen.getByRole('alert')).toHaveTextContent(message);
    await expect.element(field).toHaveValue('open says me');
    await expect
      .element(screen.getByRole('textbox', { name: 'Your name' }))
      .toHaveValue('Dana');
  });

  it('says a table has closed when the invite is stale', async () => {
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps(null)} />,
    );
    await expect
      .element(screen.getByRole('heading', { name: 'This table has closed' }))
      .toBeVisible();
  });

  it('offers to try again when the server can’t be reached', async () => {
    let calls = 0;
    const flaky = () => ({
      ...deps()(),
      info: async (): Promise<RoomInfo | null> => {
        calls++;
        if (calls === 1) throw new Error('offline');
        return roomInfo();
      },
    });
    const { screen } = await renderWithRouter(<TablePage code={CODE} makeDeps={flaky} />);
    await screen.getByRole('button', { name: 'Try again' }).click();
    await expect.element(screen.getByRole('button', { name: 'Join' })).toBeVisible();
  });

  it('shows why a join was turned down, on the join card', async () => {
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps()} />,
    );
    await userEvent.fill(screen.getByRole('textbox', { name: 'Your name' }), 'Ana');
    await screen.getByRole('button', { name: 'Join' }).click();
    FakeSocket.last.open();
    FakeSocket.last.receive({
      t: 'error',
      code: 'room_full',
      message: 'This room is full.',
      of: 'join',
    });
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('This room is full.');
  });

  it('lets a seat opened elsewhere be taken back', async () => {
    holdSeat();
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps()} />,
    );
    FakeSocket.last.open();
    FakeSocket.last.drop(4000);
    await screen.getByRole('button', { name: 'Use it here' }).click();
    expect(FakeSocket.instances).toHaveLength(2);
  });

  it('asks for a reload when OwlGames has been updated', async () => {
    holdSeat();
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps()} />,
    );
    FakeSocket.last.open();
    FakeSocket.last.receive({ t: 'error', code: 'version', message: 'x', of: null });
    await expect
      .element(screen.getByRole('heading', { name: 'OwlGames has been updated' }))
      .toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Reload' })).toBeVisible();
    // In case reloading doesn't help.
    await expect
      .element(screen.getByRole('link', { name: 'Back to OwlGames' }))
      .toBeVisible();
  });

  it('lets a player back in on another device, once the table says yes', async () => {
    let calls = 0;
    const closing = () => ({
      ...deps()(),
      info: async () =>
        roomInfo({
          phase: 'playing',
          seats: 2,
          away:
            calls++ === 0
              ? []
              : [{ id: 'seat_ana', name: 'Ana', owl: owlFor('seat_ana'), open: false }],
        }),
    });
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={closing} />,
    );
    await expect
      .element(screen.getByText(/This game has already started\./))
      .toBeVisible();
    // The other device is closed in the meantime: the seat shows up by itself.
    await screen.getByRole('button', { name: 'Ana, offline' }).click({ timeout: 8_000 });
    FakeSocket.last.open();
    await expect.element(screen.getByText(/let you in as Ana/)).toBeVisible();
    FakeSocket.last.receive({ t: 'welcome', seatId: 'seat_ana', seatSecret: SECRET });
    FakeSocket.last.receive({ t: 'room', view: lobbyView(), now: Date.now() });
    await expect.element(screen.getByRole('list', { name: 'Players' })).toBeVisible();
    expect(localSeatStore(localStorage).get(CODE)?.name).toBe('Ana');
  });

  it('asks the host about someone who wants their seat back', async () => {
    holdSeat();
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps()} />,
    );
    FakeSocket.last.open();
    FakeSocket.last.receive({
      t: 'room',
      view: lobbyView({ claims: [{ id: 'claim_1', seatId: 'seat_ben', name: null }] }),
      now: Date.now(),
    });
    const allow = screen.getByRole('button', { name: 'Allow' });
    await expect.element(allow).toBeVisible();
    // A card just shown takes no taps for a moment.
    await new Promise((done) => setTimeout(done, 600));
    await allow.click();
    expect(FakeSocket.last.messages.at(-1)).toEqual({
      t: 'admit',
      claim: 'claim_1',
      allow: true,
    });
  });

  it('keeps the question in reach over the result, also on a phone on its side', async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(844, 390);
    onTestFinished(() => page.viewport(innerWidth, innerHeight));
    holdSeat();
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps()} />,
    );
    FakeSocket.last.open();
    FakeSocket.last.receive({
      t: 'room',
      view: playingView({
        phase: 'finished',
        turn: null,
        game: null,
        result: { winners: ['seat_ana'] },
        claims: [{ id: 'claim_1', seatId: 'seat_ben', name: null }],
      }),
      now: Date.now(),
    });
    await expect.element(screen.getByRole('heading', { name: /won|wins/ })).toBeVisible();
    for (const name of ['Allow', 'Not now']) {
      const button = screen.getByRole('button', { name }).element();
      const hit = () => {
        const { left, top, width, height } = button.getBoundingClientRect();
        return document.elementFromPoint(left + width / 2, top + height / 2);
      };
      // Once the fade from the screen before is over; nothing can be hit until then.
      await expect.poll(() => button.contains(hit()), { message: name }).toBe(true);
    }
  });

  it('tells everyone when a seat moved to another device, and lists it in the log', async () => {
    holdSeat();
    const { screen } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps()} />,
    );
    const receive = (moves: RoomView<unknown>['moves']) =>
      FakeSocket.last.receive({
        t: 'room',
        view: playingView({ game: null, moves }),
        now: Date.now(),
      });
    const earlier = { id: 'move_1', name: 'Cleo', by: 'Ana' };
    FakeSocket.last.open();
    receive([earlier]);
    await expect.element(screen.getByRole('list', { name: 'Seats' })).toBeVisible();
    // News only: what happened before this page was here is in the log.
    await expect.element(screen.getByText(/Cleo is now/)).not.toBeInTheDocument();
    receive([earlier, { id: 'move_2', name: 'Ben', by: 'Ana' }]);
    const news = 'Ben is now on another device, allowed by Ana';
    await expect.element(screen.getByText(news).first()).toBeVisible();

    await screen.getByRole('button', { name: 'Log' }).click();
    const log = screen.getByRole('dialog').getByRole('listitem');
    await expect
      .poll(() => log.elements().map((line) => line.textContent))
      .toEqual(['Cleo is now on another device, allowed by Ana', news]);
  });

  it('goes home after leaving', async () => {
    holdSeat();
    const { screen, router } = await renderWithRouter(
      <TablePage code={CODE} makeDeps={deps()} />,
      `/play#${CODE}`,
    );
    FakeSocket.last.open();
    FakeSocket.last.receive({ t: 'room', view: lobbyView(), now: Date.now() });
    await screen.getByRole('button', { name: 'Leave' }).click();
    FakeSocket.last.drop(1000);
    await expect.poll(() => router.state.location.href).toBe('/');
    expect(localSeatStore(localStorage).get(CODE)).toBeNull();
  });
});
