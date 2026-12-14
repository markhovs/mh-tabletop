/** No I, O, 0, or 1, so a code read aloud or copied by hand stays unambiguous. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{8}$/;

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

/** An eight-character room code. The alphabet has 32 letters, so `byte % 32` is unbiased. */
export function newRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export function isRoomCode(value: string): boolean {
  return CODE_PATTERN.test(value);
}

/** The secret that proves a browser owns its seat: 32 random bytes. */
export function newSeatSecret(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

/** A public identifier, such as `seat_Ab3dE_9xQz`. */
export function newId(prefix: string): string {
  return `${prefix}_${base64url(crypto.getRandomValues(new Uint8Array(8))).slice(0, 10)}`;
}
