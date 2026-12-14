import { z } from 'zod';

export const LIMITS = { nameMax: 20, chatMax: 200 } as const;

/** Removes control, format, and line-separator characters, then collapses whitespace. */
export function cleanText(value: string): string {
  return value
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Cleans first, then bounds; the raw cap stops huge input before it is processed. */
const cleaned = (max: number) =>
  z
    .string()
    .max(max * 4)
    .transform(cleanText)
    .pipe(z.string().min(1).max(max));

export const zName = cleaned(LIMITS.nameMax);
export const zChat = cleaned(LIMITS.chatMax);
