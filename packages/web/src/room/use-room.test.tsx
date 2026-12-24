import { afterEach, beforeEach, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { FakeSocket } from '../test/fake-socket';
import type { RoomClientDeps } from './client';
import { deployWatch } from './deploys';
import { localSeatStore } from './seats';
import { useRoom } from './use-room';

const CODE = 'ABCD2345';

const testDeps = (): RoomClientDeps => ({
  socketUrl: 'wss://rooms.test/rooms/ABCD2345/ws',
  seats: localSeatStore(localStorage),
  page: { id: 'test-page', fresh: false },
  info: async () => null,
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

function Probe() {
  const { snapshot } = useRoom(CODE, testDeps);
  return <p>status: {snapshot.status.kind}</p>;
}

beforeEach(() => {
  FakeSocket.reset();
  localStorage.clear();
});
afterEach(() => localStorage.clear());

it('connects a stored seat, shows each change, and closes the socket on unmount', async () => {
  localSeatStore(localStorage).put({
    code: CODE,
    gameId: 'sandbox',
    seatId: 'seat_me',
    seatSecret: 'a'.repeat(43),
    name: 'Ana',
    savedAt: 1,
  });
  const screen = await render(<Probe />);
  await expect.element(screen.getByText('status: connecting')).toBeVisible();
  FakeSocket.last.open();
  await expect.element(screen.getByText('status: open')).toBeVisible();
  const socket = FakeSocket.last;
  await screen.unmount();
  expect(socket.readyState).toBe(FakeSocket.CLOSED);
});

it('waits for a name when this browser holds no seat', async () => {
  const screen = await render(<Probe />);
  await expect.element(screen.getByText('status: idle')).toBeVisible();
  expect(FakeSocket.instances).toHaveLength(0);
});
