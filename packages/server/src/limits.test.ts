import { exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';

import { visitor } from './limits';
import { BASE, newRoom, ORIGIN } from './testing';

const from = (ip: string, path: string, init: RequestInit = {}) =>
  exports.default.fetch(`${BASE}${path}`, {
    ...init,
    headers: { Origin: ORIGIN, 'CF-Connecting-IP': ip, ...init.headers },
  });

const create = (ip: string) =>
  from(ip, '/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gameId: 'sandbox', hostName: 'Ana' }),
  });

describe('one visitor', () => {
  // Counts start over when the clock's minute turns, so none of these may span
  // one: close to it, wait for the next.
  beforeEach(async () => {
    const left = 60_000 - (Date.now() % 60_000);
    if (left < 8_000) await new Promise((resolve) => setTimeout(resolve, left));
  }, 10_000);

  it('can open thirty tables a minute, and is told to wait after that', async () => {
    for (let i = 0; i < 30; i++) expect((await create('203.0.113.1')).status).toBe(201);
    const refused = await create('203.0.113.1');
    expect(refused.status).toBe(429);
    expect(refused.headers.get('Retry-After')).toBe('60');
    expect((await create('203.0.113.2')).status).toBe(201);
  });

  it('can look tables up, but not guess codes all day', async () => {
    const { code } = await newRoom();
    const statuses = [];
    for (let i = 0; i < 301; i++) {
      statuses.push((await from('203.0.113.3', `/rooms/${code}`)).status);
    }
    expect(statuses.slice(0, 300).every((s) => s === 200)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
    // Even for codes that don't exist.
    expect((await from('203.0.113.3', '/rooms/nope')).status).toBe(429);
  });

  it('can connect a hundred and twenty times a minute', async () => {
    const { code } = await newRoom();
    const connect = () =>
      from('203.0.113.4', `/rooms/${code}/ws`, { headers: { Upgrade: 'websocket' } });
    for (let i = 0; i < 120; i++) {
      const response = await connect();
      expect(response.status).toBe(101);
      response.webSocket?.accept();
      response.webSocket?.close();
    }
    expect((await connect()).status).toBe(429);
  });
});

describe('visitor', () => {
  const seen = (ip: string | null) =>
    visitor(
      new Request(BASE, ip === null ? {} : { headers: { 'CF-Connecting-IP': ip } }),
    );

  it('is one address, or one home’s IPv6 network', () => {
    expect(seen('203.0.113.9')).toBe('203.0.113.9');
    expect(seen('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2');
    expect(seen('2001:db8:1:2:bbbb:cccc:dddd:eeee')).toBe('2001:db8:1:2');
    expect(seen('2001:db8::5')).toBe('2001:db8:0:0');
    expect(seen('::1')).toBe('0:0:0:0');
  });

  it('is someone all the same without an address', () => {
    expect(seen(null)).toBe('unknown');
  });
});
