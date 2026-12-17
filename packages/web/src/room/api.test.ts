import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, createRoom, roomInfo, socketUrl } from './api';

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
    const created = await createRoom('https://rooms.test', {
      gameId: 'sandbox',
      hostName: 'Ana',
    });
    expect(created).toEqual({ code: 'ABCD2345', seatId: 'seat_1', seatSecret: 'x' });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe('https://rooms.test/rooms');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init?.body))).toEqual({
      gameId: 'sandbox',
      hostName: 'Ana',
    });
  });

  it('throws an ApiError carrying the status when the server refuses', async () => {
    respond(400);
    const error = await createRoom('https://rooms.test', {
      gameId: 'x',
      hostName: 'A',
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(400);
  });
});

describe('createRoom answers', () => {
  it('rejects a created room without its seat', async () => {
    respond(201, { code: 'ABCD2345' });
    const error = await createRoom('https://rooms.test', {
      gameId: 'sandbox',
      hostName: 'Ana',
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(201);
  });
});

describe('roomInfo', () => {
  it('returns what the server says about the room', async () => {
    const info = {
      gameId: 'sandbox',
      phase: 'lobby',
      seats: 3,
      maxPlayers: 8,
      away: [{ id: 'seat_ana', name: 'Ana', open: false }],
    };
    const fetch = respond(200, info);
    expect(await roomInfo('https://rooms.test', 'ABCD2345')).toEqual(info);
    expect(fetch.mock.calls[0]?.[0]).toBe('https://rooms.test/rooms/ABCD2345');
  });

  it('returns null for a room that does not exist', async () => {
    respond(404);
    expect(await roomInfo('https://rooms.test', 'ABCD2345')).toBeNull();
  });

  it('rejects a malformed room description', async () => {
    respond(200, { gameId: 'sandbox', phase: 'lunch', seats: '3' });
    const error = await roomInfo('https://rooms.test', 'ABCD2345').catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(200);
  });

  it('throws for any other failure, so callers can retry', async () => {
    respond(503);
    await expect(roomInfo('https://rooms.test', 'ABCD2345')).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});

describe('socketUrl', () => {
  it('uses wss for https and ws for http', () => {
    expect(socketUrl('https://x.dev', 'ABCD2345')).toBe('wss://x.dev/rooms/ABCD2345/ws');
    expect(socketUrl('http://localhost:8787', 'ABCD2345')).toBe(
      'ws://localhost:8787/rooms/ABCD2345/ws',
    );
  });
});
