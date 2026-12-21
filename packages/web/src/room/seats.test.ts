import { beforeEach, describe, expect, it } from 'vitest';

import { localSeatStore, type StoredSeat } from './seats';

const seat = (code: string, savedAt: number): StoredSeat => ({
  code,
  gameId: 'sandbox',
  seatId: `seat_${code}`,
  seatSecret: 's'.repeat(43),
  name: 'Ana',
  savedAt,
});

beforeEach(() => localStorage.clear());

describe('localSeatStore', () => {
  it('keeps a seat per room code across store instances', () => {
    localSeatStore(localStorage).put(seat('ABCD2345', 1));
    expect(localSeatStore(localStorage).get('ABCD2345')).toEqual(seat('ABCD2345', 1));
    expect(localSeatStore(localStorage).get('ZZZZ2345')).toBeNull();
  });

  it('lists seats newest first and forgets one', () => {
    const store = localSeatStore(localStorage);
    store.put(seat('AAAA2345', 1));
    store.put(seat('BBBB2345', 3));
    store.put(seat('CCCC2345', 2));
    expect(store.all().map((s) => s.code)).toEqual(['BBBB2345', 'CCCC2345', 'AAAA2345']);
    store.forget('CCCC2345');
    expect(store.all().map((s) => s.code)).toEqual(['BBBB2345', 'AAAA2345']);
  });

  it('starts empty when what was stored is not readable', () => {
    localStorage.setItem('owlgames:seats', '{not json');
    expect(localSeatStore(localStorage).all()).toEqual([]);
    localStorage.setItem('owlgames:seats', JSON.stringify({ X: { code: 1 } }));
    expect(localSeatStore(localStorage).all()).toEqual([]);
  });

  it('remembers the last name used', () => {
    const store = localSeatStore(localStorage);
    expect(store.lastName()).toBeNull();
    store.setLastName('Ana');
    expect(localSeatStore(localStorage).lastName()).toBe('Ana');
  });

  it('remembers the last owl, and has none when what was kept is no owl there is', () => {
    const store = localSeatStore(localStorage);
    expect(store.lastOwl()).toBeNull();
    const owl = { colour: 4, tufts: 2, eyes: 1, extra: 5 };
    store.setLastOwl(owl);
    expect(localSeatStore(localStorage).lastOwl()).toEqual(owl);
    for (const kept of ['{"colour":99,"tufts":0,"eyes":0,"extra":0}', 'not json']) {
      localStorage.setItem('owlgames:owl', kept);
      expect(localSeatStore(localStorage).lastOwl()).toBeNull();
    }
  });
});
