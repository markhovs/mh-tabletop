import { owlFor } from '@mh-tabletop/platform';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { roomInfo as fixture } from '../test/fixtures';
import { ApiError, createRoom, endGame, roomInfo, socketUrl } from './api';

const respond = (status: number, body?: unknown) =>
  vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(
      new Response(body === undefined ? null : JSON.stringify(body), { status }),
    );

afterEach(() => vi.restoreAllMocks());

describe('createRoom', () => {
  it('posts the request as JSON and returns the seat', async () => {
    const fetch = respond(201, { code: 'ABCD2345', seatId: 'seat_1', seatSecret: 'x' });
    const created = await createRoom({
      gameId: 'sandbox',
      hostName: 'Ana',
    });
    expect(created).toEqual({ code: 'ABCD2345', seatId: 'seat_1', seatSecret: 'x' });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe('/rooms');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init?.body))).toEqual({
      gameId: 'sandbox',
      hostName: 'Ana',
    });
  });

  it('throws an ApiError carrying the status when the server refuses', async () => {
    respond(400);
    const error = await createRoom({
      gameId: 'x',
      hostName: 'A',
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(400);
  });
});

describe('endGame', () => {
  it('asks the table to end the game everybody left', async () => {
    const fetch = respond(204);
    expect(await endGame('ABCD2345', { password: 'open sesame' })).toBeNull();
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe('/rooms/ABCD2345/end');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ password: 'open sesame' });
  });

  it('says why the table would not', async () => {
    const refusal = { code: 'not_away', message: 'Someone is at the table again.' };
    respond(409, refusal);
    expect(await endGame('ABCD2345', {})).toEqual(refusal);
    respond(403, { code: 'wrong_password', message: 'No.' });
    expect(await endGame('ABCD2345', {})).toMatchObject({ code: 'wrong_password' });
  });

  it('fails when the server has no such answer', async () => {
    respond(503);
    await expect(endGame('ABCD2345', {})).rejects.toBeInstanceOf(ApiError);
  });
});

describe('a server that never answers', () => {
  it.each([
    ['a new room', () => createRoom({ gameId: 'sandbox', hostName: 'Ana' })],
    ['a room’s description', () => roomInfo('ABCD2345')],
    ['the end of a game', () => endGame('ABCD2345', {})],
  ])('is given up on after ten seconds, for %s', async (_what, ask) => {
    const late = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(late.signal);
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      (_url, init) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    const answer = expect(ask()).rejects.toThrow();
    late.abort();
    await answer;
    expect(timeout).toHaveBeenCalledWith(10_000);
  });
});

describe('createRoom answers', () => {
  it('rejects a created room without its seat', async () => {
    respond(201, { code: 'ABCD2345' });
    const error = await createRoom({
      gameId: 'sandbox',
      hostName: 'Ana',
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(201);
  });
});

describe('roomInfo', () => {
  it('returns what the server says about the room', async () => {
    const info = fixture({
      seats: 3,
      away: [{ id: 'seat_ana', name: 'Ana', owl: owlFor('seat_ana'), open: false }],
    });
    const fetch = respond(200, info);
    expect(await roomInfo('ABCD2345')).toEqual(info);
    expect(fetch.mock.calls[0]?.[0]).toBe('/rooms/ABCD2345');
  });

  it('returns null for a room that does not exist', async () => {
    respond(404);
    expect(await roomInfo('ABCD2345')).toBeNull();
  });

  it('rejects a malformed room description', async () => {
    respond(200, { gameId: 'sandbox', phase: 'lunch', seats: '3' });
    const error = await roomInfo('ABCD2345').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(200);
  });

  it('throws for any other failure, so callers can retry', async () => {
    respond(503);
    await expect(roomInfo('ABCD2345')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('socketUrl', () => {
  it('leads to the room at this page’s own address', () => {
    expect(socketUrl('ABCD2345')).toBe(`ws://${location.host}/rooms/ABCD2345/ws`);
  });

  it('is as secure as the page', () => {
    expect(socketUrl('ABCD2345', 'https://x.dev')).toBe('wss://x.dev/rooms/ABCD2345/ws');
  });
});
