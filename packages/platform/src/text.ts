import { z } from 'zod';

export const LIMITS = {
  nameMax: 20,
  chatMax: 200,
  passwordMin: 4,
  passwordMax: 64,
} as const;

/** Removes control, format, and line-separator characters, then collapses whitespace. */
export function cleanText(value: string): string {
  return value
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Letters and symbols that render as empty space: Hangul fillers and the blank Braille cell. */
const BLANK_GLYPHS = /[\u115f\u1160\u3164\uffa0\u2800]/gu;

/** True when something would actually show: a letter, digit, symbol, or punctuation mark. */
const visible = (value: string) =>
  /[\p{L}\p{N}\p{S}\p{P}]/u.test(value.replace(BLANK_GLYPHS, ''));

/** Cleans first, then bounds; the raw cap stops huge input before it is processed. */
const cleaned = (max: number) =>
  z
    .string()
    .max(max * 4)
    .transform(cleanText)
    .pipe(z.string().min(1).max(max));

export const zName = cleaned(LIMITS.nameMax).refine(visible, 'Enter a visible name.');
export const zChat = cleaned(LIMITS.chatMax);
/** A table's password, cleaned the same way where it is set and where it is given. */
export const zPassword = cleaned(LIMITS.passwordMax).refine(
  (password) => password.length >= LIMITS.passwordMin,
);
