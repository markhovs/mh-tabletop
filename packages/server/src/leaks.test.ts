import type { SandboxView } from '@mh-tabletop/game-sandbox';
import type { RoomView, ServerMessage } from '@mh-tabletop/platform';
import { PROTOCOL_VERSION } from '@mh-tabletop/platform';
import { expect, it } from 'vitest';
import { type Client, connect, start, table, take } from './testing';

interface Seat {
  client: Client;
  seatId: string;
  secret: string;
  view: RoomView<SandboxView> | null;
}

/** Whole-token match, so a card id inside a longer identifier is not a false alarm. */
const names = (msg: ServerMessage, token: string) =>
  new RegExp(`(?<![A-Za-z0-9_-])${token}(?![A-Za-z0-9_-])`).test(JSON.stringify(msg));

it('sends each socket only its own seat’s view through a whole game and a reconnect', async () => {
  const { code, players } = await table(2);
  await start(players);
  const watcher = await connect(code);
  watcher.send({ t: 'watch', v: PROTOCOL_VERSION, page: 'wim-page', name: 'Wim' });
  await watcher.next();
  for (const player of players) await player.next();
  const seats: Seat[] = players.map((client) => {
    const welcome = client.received.find((m) => m.t === 'welcome');
    if (welcome?.t !== 'welcome') throw new Error('no welcome');
    // From the first view on, every view this socket got was its own seat's.
    for (const msg of client.received) {
      if (msg.t === 'room') expect(msg.view.you).toBe(welcome.seatId);
    }
    const last = client.received.at(-1);
    return {
      client,
      seatId: welcome.seatId,
      secret: welcome.seatSecret,
      view: last?.t === 'room' ? (last.view as RoomView<SandboxView>) : null,
    };
  });

  /** Everyone receives exactly one new view; none of them names another seat's secrets. */
  const update = async () => {
    const batch = await Promise.all(seats.map((s) => s.client.next()));
    const seen = await watcher.next();
    if (seen.t !== 'room') throw new Error(`expected a room view, got ${seen.t}`);
    expect(seen.view).toMatchObject({ you: null, game: { hand: [] } });
    batch.forEach((msg, i) => {
      const seat = seats[i] as Seat;
      if (msg.t !== 'room') throw new Error(`expected a room view, got ${msg.t}`);
      expect(msg.view.you).toBe(seat.seatId);
      seat.view = msg.view as RoomView<SandboxView>;
    });
    for (const [j, seat] of seats.entries()) {
      for (const token of [seat.secret, ...(seat.view?.game?.hand ?? [])]) {
        expect(names(seen, token), `the watcher was sent seat ${j}'s ${token}`).toBe(
          false,
        );
      }
    }
    batch.forEach((msg, i) => {
      for (const [j, other] of seats.entries()) {
        if (i === j) continue;
        for (const token of [other.secret, ...(other.view?.game?.hand ?? [])]) {
          expect(names(msg, token), `seat ${i} was sent seat ${j}'s ${token}`).toBe(
            false,
          );
        }
      }
    });
  };

  expect(seats.map((s) => s.view?.phase)).toEqual(['playing', 'playing', 'playing']);
  let reconnected = false;
  for (let moves = 0; seats[0]?.view?.phase === 'playing'; moves++) {
    if (moves > 200) throw new Error('the game did not finish');
    if (moves === 4 && !reconnected) {
      // The second player's tab reloads mid-game.
      const seat = seats[1] as Seat;
      const fresh = await connect(code);
      fresh.send({
        t: 'rejoin',
        v: PROTOCOL_VERSION,
        page: 'page-of-P0',
        seatSecret: seat.secret,
      });
      const [welcome] = await take(fresh, 1);
      expect(welcome).toEqual({
        t: 'welcome',
        seatId: seat.seatId,
        seatSecret: seat.secret,
      });
      expect((await seat.client.closed).code).toBe(4000);
      seat.client = fresh;
      await update();
      reconnected = true;
      continue;
    }
    const active = seats.find((s) => s.seatId === s.view?.game?.active);
    if (active === undefined) throw new Error('nobody is active');
    const card = active.view?.game?.hand[moves % 4];
    active.client.send({
      t: 'intent',
      intent: card === undefined ? { type: 'pass' } : { type: 'play', card },
    });
    await update();
  }
  expect(reconnected).toBe(true);
  expect(seats[0]?.view?.phase).toBe('finished');
});
