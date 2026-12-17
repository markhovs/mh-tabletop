/** A password as a room keeps it: never readable, and different for every room. */
export interface PasswordHash {
  salt: string;
  hash: string;
}

/** As many rounds as the Workers runtime allows. */
const ITERATIONS = 100_000;

const toText = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const toBytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function derive(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS },
      key,
      256,
    ),
  );
}

export async function hashPassword(password: string): Promise<PasswordHash> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: toText(salt), hash: toText(await derive(password, salt)) };
}

export async function passwordMatches(
  password: string,
  stored: PasswordHash,
): Promise<boolean> {
  const given = await derive(password, toBytes(stored.salt));
  return crypto.subtle.timingSafeEqual(given, toBytes(stored.hash));
}
