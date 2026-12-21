import { describe, expect, it } from 'vitest';

import { DEFAULT_SETTINGS, PROTOCOL_VERSION, parseClientMessage } from './protocol';

const SECRET = 'A'.repeat(43);
const OWL = { colour: 9, tufts: 3, eyes: 3, extra: 5 };
const parse = (msg: unknown) => parseClientMessage(JSON.stringify(msg));

describe('parseClientMessage', () => {
  it.each([
    { t: 'join', v: PROTOCOL_VERSION, page: 'test-page', name: 'Mark' },
    { t: 'join', v: PROTOCOL_VERSION, page: 'test-page', name: 'Mark', owl: OWL },
    {
      t: 'claim',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      seatId: 'seat_1',
      name: 'Mark',
      owl: OWL,
    },
    { t: 'owl', owl: OWL },
    { t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret: SECRET },
    { t: 'watch', v: PROTOCOL_VERSION, page: 'test-page', name: 'Wim' },
    { t: 'remove', id: 'seat_1' },
    { t: 'password', password: 'open sesame' },
    { t: 'password', password: null },
    { t: 'ready', ready: true },
    {
      t: 'settings',
      settings: {
        turnTimerSec: 60,
        disconnectGraceSec: 180,
        seatOrder: 'random',
        watching: false,
        options: { rounds: 5, jokers: true, deck: 'full' },
      },
    },
    { t: 'start' },
    { t: 'intent', intent: { type: 'pass' } },
    { t: 'chat', text: 'hi' },
    { t: 'rematch' },
    { t: 'leave' },
  ])('accepts $t', (msg) => {
    expect(parse(msg).ok).toBe(true);
  });

  it('cleans a name on the way in', () => {
    const result = parse({
      t: 'join',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      name: '  Ma​rk ',
    });
    expect(result.ok && result.msg.t === 'join' && result.msg.name).toBe('Mark');
  });

  it.each([
    ['an unknown type', { t: 'teleport' }],
    ['an extra field', { t: 'start', x: 1 }],
    ['a password of three characters', { t: 'password', password: 'abc' }],
    ['a password of 65 characters', { t: 'password', password: 'x'.repeat(65) }],
    [
      'a 21-character name',
      { t: 'join', v: PROTOCOL_VERSION, page: 'test-page', name: 'x'.repeat(21) },
    ],
    [
      'a name of only invisible characters',
      { t: 'join', v: PROTOCOL_VERSION, page: 'test-page', name: '​​' },
    ],
    [
      'a timer off the list',
      { t: 'settings', settings: { ...DEFAULT_SETTINGS, turnTimerSec: 45 } },
    ],
    [
      'a malformed seat secret',
      { t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret: 'short' },
    ],
    ['a 201-character chat', { t: 'chat', text: 'y'.repeat(201) }],
    ['an owl with a part there isn’t', { t: 'owl', owl: { ...OWL, extra: 6 } }],
    ['an owl missing a part', { t: 'owl', owl: { colour: 1, tufts: 1, eyes: 1 } }],
    [
      'a newcomer with an owl in a colour there isn’t',
      {
        t: 'join',
        v: PROTOCOL_VERSION,
        page: 'test-page',
        name: 'M',
        owl: { ...OWL, colour: 10 },
      },
    ],
  ])('rejects %s as bad_message', (_, msg) => {
    expect(parse(msg)).toMatchObject({ ok: false, code: 'bad_message' });
  });

  it('reports a different protocol version', () => {
    expect(
      parse({ t: 'join', v: PROTOCOL_VERSION + 1, page: 'test-page', name: 'Mark' }),
    ).toEqual({
      ok: false,
      code: 'version',
      of: 'join',
    });
  });

  it('rejects text that is not JSON', () => {
    expect(parseClientMessage('{not json')).toEqual({
      ok: false,
      code: 'bad_message',
      of: null,
    });
  });

  it('rejects an oversized message without parsing it', () => {
    const huge = JSON.stringify({ t: 'chat', text: 'z'.repeat(70_000) });
    expect(parseClientMessage(huge)).toEqual({
      ok: false,
      code: 'bad_message',
      of: 'chat',
    });
  });

  it('says what kind of message it turned down, when that can be told', () => {
    const of = (raw: string) => {
      const parsed = parseClientMessage(raw);
      return parsed.ok ? 'accepted' : parsed.of;
    };
    expect(of('{"t":"ready","ready":"maybe"}')).toBe('ready');
    expect(of('{"t":"intent","intent":{"type":')).toBe('intent');
    expect(of('{"t":"constructor"}')).toBeNull();
    expect(of('[]')).toBeNull();
  });

  it.each([
    [
      'too many options',
      Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`o${i}`, 1])),
    ],
    ['a long option name', { ['x'.repeat(41)]: 1 }],
    ['a long option value', { deck: 'x'.repeat(41) }],
    ['an option that holds a list', { deck: [1] }],
  ])('refuses settings with %s', (_what, options) => {
    expect(parse({ t: 'settings', settings: { ...DEFAULT_SETTINGS, options } }).ok).toBe(
      false,
    );
  });

  it('defaults to no timer, a minute of grace, and join order', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      turnTimerSec: 0,
      disconnectGraceSec: 60,
      seatOrder: 'joined',
      watching: true,
      options: {},
    });
  });
});
