import { PROTOCOL_VERSION } from '@mh-tabletop/platform';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BASE, type Client, connect, ORIGIN, serve, start, table, take } from './testing';

const MINUTE = 60_000;

const info = async (code: string) => {
  const response = await serve(`${BASE}/rooms/${code}`);
  return (await response.json()) as { phase: string; deserted: number | null };
};
const end = (code: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  serve(`${BASE}/rooms/${code}/end`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

/** A running game that both players have left. */
async function left(password?: string) {
  const { code, players } = await table(1);
  const [host] = players as [Client, Client];
  if (password !== undefined) {
    host.send({ t: 'password', password });
    for (const p of players) await p.next();
  }
  await start(players);
  for (const p of players) p.ws.close(1000);
  await expect
    .poll(async () => {
      const response = await serve(`${BASE}/rooms/${code}`);
      return ((await response.json()) as { away: unknown[] }).away.length;
    })
    .toBe(2);
  return code;
}
const later = (minutes: number) =>
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + minutes * MINUTE });

afterEach(() => {
  vi.useRealTimers();
});

describe('a table everybody left in the middle of a game', () => {
  it('says so after ten minutes, and lets anyone with the link end the game', async () => {
    const code = await left();
    expect((await info(code)).deserted).toBeNull();
    const early = await end(code);
    expect(early.status).toBe(409);
    expect(await early.json()).toEqual({
      code: 'not_away',
      message: 'Someone was at the table just now.',
    });
    later(11);
    expect((await info(code)).deserted).toBeGreaterThanOrEqual(11 * MINUTE);
    expect((await end(code)).status).toBe(204);
    expect(await info(code)).toMatchObject({ phase: 'finished', deserted: null });
    // An answer that got lost can be asked for again.
    expect((await end(code)).status).toBe(204);
  });

  it('tells whoever watches', async () => {
    const code = await left();
    const wim = await connect(code);
    wim.send({ t: 'watch', v: PROTOCOL_VERSION, page: 'wim-page', name: 'Wim' });
    await take(wim, 1);
    later(11);
    await end(code);
    const told = await wim.next();
    expect(told).toMatchObject({
      t: 'room',
      view: { phase: 'finished', endedBy: 'absence', game: null },
    });
  });

  it('asks for the table’s password, and counts wrong ones', async () => {
    const code = await left('open sesame');
    later(11);
    const refusal = async (body: unknown) => {
      const response = await end(code, body);
      return [response.status, ((await response.json()) as { code: string }).code];
    };
    expect(await refusal({})).toEqual([403, 'needs_password']);
    for (let i = 0; i < 10; i++) {
      expect(await refusal({ password: 'open says me' })).toEqual([
        403,
        'wrong_password',
      ]);
    }
    expect(await refusal({ password: 'open sesame' })).toEqual([403, 'too_many_guesses']);
    expect((await info(code)).phase).toBe('playing');
    later(11);
    expect((await end(code, { password: 'open sesame' })).status).toBe(204);
  });

  it('answers only this app, about tables there are, to requests it understands', async () => {
    const code = await left();
    later(11);
    expect((await end(code, {}, { Origin: 'https://elsewhere.test' })).status).toBe(403);
    expect((await end('ZZZZ2222')).status).toBe(404);
    expect((await end('nonsense!')).status).toBe(404);
    expect((await end(code, 'not json')).status).toBe(400);
    expect((await end(code, { more: 1 })).status).toBe(400);
    expect((await end(code, 'x'.repeat(100_000))).status).toBe(413);
    expect((await serve(`${BASE}/rooms/${code}/end`)).status).toBe(405);
    expect((await info(code)).phase).toBe('playing');
  });
});
