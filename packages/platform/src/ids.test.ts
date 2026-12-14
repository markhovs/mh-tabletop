import { describe, expect, it } from 'vitest';

import { isRoomCode, newId, newRoomCode, newSeatSecret } from './ids';

describe('room codes', () => {
  it('use the unambiguous alphabet and do not repeat', () => {
    const codes = new Set<string>();
    for (let i = 0; i < 10_000; i++) {
      const code = newRoomCode();
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
      codes.add(code);
    }
    expect(codes.size).toBe(10_000);
  });

  it('are recognised only when well formed', () => {
    expect(isRoomCode('ABCD2345')).toBe(true);
    expect(isRoomCode('ABCDO234')).toBe(false);
    expect(isRoomCode('abcd2345')).toBe(false);
    expect(isRoomCode('ABCD234')).toBe(false);
  });
});

describe('seat secrets', () => {
  it('carry 32 random bytes as base64url', () => {
    const secret = newSeatSecret();
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const bytes = atob(secret.replaceAll('-', '+').replaceAll('_', '/') + '=');
    expect(bytes).toHaveLength(32);
    expect(newSeatSecret()).not.toBe(secret);
  });
});

describe('newId', () => {
  it('prefixes ten base64url characters', () => {
    expect(newId('seat')).toMatch(/^seat_[A-Za-z0-9_-]{10}$/);
  });
});
