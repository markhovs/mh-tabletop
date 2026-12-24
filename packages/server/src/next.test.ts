import { PROTOCOL_VERSION } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { type Client, connect, start, table } from './testing';

/** Reads on until a message `fits`, and returns it. */
async function until<T>(client: Client, fits: (msg: unknown) => T | null): Promise<T> {
  for (;;) {
    const found = fits(await client.next());
    if (found !== null) return found;
  }
}
interface View {
  phase: string;
  you: string | null;
  players: string[];
  turn: { activeSeatIds: string[] } | null;
}
const view = (msg: unknown) =>
  (msg as { t: string }).t === 'room' ? (msg as { view: View }).view : null;
const welcome = (msg: unknown) =>
  (msg as { t: string }).t === 'welcome' ? (msg as { seatId: string }) : null;

/** Everyone passes whenever it is their turn, until the game is over. The first has theirs already. */
async function playOut(players: Client[]) {
  const pass = { t: 'intent', intent: { type: 'pass' } } as const;
  players[0]?.send(pass);
  await Promise.all(
    players.map(async (player) => {
      for (;;) {
        const { phase, you, turn } = await until(player, view);
        if (phase === 'finished') return;
        if (you !== null && turn?.activeSeatIds.includes(you)) player.send(pass);
      }
    }),
  );
}

const watching = {
  t: 'watch',
  v: PROTOCOL_VERSION,
  page: 'page-of-cy',
  name: 'Cy',
} as const;

describe('a watcher who joins the next game', () => {
  it('is seated on the same connection as the game ends, and plays the rematch', async () => {
    const { code, players } = await table(1);
    const [host] = players as [Client, Client];
    await start(players);
    const cy = await connect(code);
    cy.send(watching);
    cy.send({ t: 'next', join: true });
    await until(cy, (msg) => (view(msg) === null ? null : msg));
    await playOut(players);
    const { seatId } = await until(cy, welcome);
    expect(await until(cy, view)).toMatchObject({ phase: 'finished', you: seatId });
    host.send({ t: 'rematch' });
    const next = await until(cy, (msg) => {
      const now = view(msg);
      return now?.phase === 'playing' ? now : null;
    });
    expect(next.players).toContain(seatId);
    // The connection now speaks for the seat.
    cy.send({ t: 'chat', text: 'my first game' });
    expect(
      await until(host, (msg) => ((msg as { t: string }).t === 'chat' ? msg : null)),
    ).toMatchObject({ from: seatId, watching: false });
  });

  it('who was away as it ended gets the seat, and the chat, on coming back', async () => {
    const { code, players } = await table(1);
    await start(players);
    await playOut(players);
    players[0]?.send({ t: 'chat', text: 'good game' });
    const cy = await connect(code);
    cy.send({ ...watching, next: true });
    await until(cy, welcome);
    await until(cy, view);
    expect(await cy.next()).toMatchObject({
      t: 'chat_log',
      lines: [{ text: 'good game' }],
    });
  });
});
