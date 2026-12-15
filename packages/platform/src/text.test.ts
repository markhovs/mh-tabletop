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

  it('rejects a name made only of characters that render blank', () => {
    for (const blank of ['\u3164', '\u2800\u2800', '\u115f', '\uffa0', '\u1160 \u3164']) {
      expect(zName.safeParse(blank).success, blank).toBe(false);
    }
  });

  it('accepts names in any script and emoji', () => {
    for (const name of ['Ана', '李', '😀', 'O’Neil']) {
      expect(zName.safeParse(name).success, name).toBe(true);
    }
  });
});

describe('zChat', () => {
  it('accepts 200 characters and rejects 201', () => {
    expect(zChat.safeParse('y'.repeat(200)).success).toBe(true);
    expect(zChat.safeParse('y'.repeat(201)).success).toBe(false);
  });
});
