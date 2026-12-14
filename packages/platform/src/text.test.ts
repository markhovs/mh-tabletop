import { describe, expect, it } from 'vitest';

import { cleanText, zChat, zName } from './text';

describe('cleanText', () => {
  it('drops control and invisible characters and collapses spaces', () => {
    expect(cleanText('  a​b\u0007  c ')).toBe('ab c');
  });

  it('normalises to NFC', () => {
    expect(cleanText('é')).toBe('é');
  });
});

describe('zName', () => {
  it('accepts up to 20 characters after cleaning', () => {
    expect(zName.parse('  Mark  ')).toBe('Mark');
    expect(zName.safeParse('x'.repeat(20)).success).toBe(true);
    expect(zName.safeParse('x'.repeat(21)).success).toBe(false);
  });

  it('rejects a name that is empty once cleaned', () => {
    expect(zName.safeParse('​').success).toBe(false);
  });
});

describe('zChat', () => {
  it('accepts 200 characters and rejects 201', () => {
    expect(zChat.safeParse('y'.repeat(200)).success).toBe(true);
    expect(zChat.safeParse('y'.repeat(201)).success).toBe(false);
  });
});
