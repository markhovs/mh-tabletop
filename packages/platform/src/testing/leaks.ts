const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Throws, naming the token, if any forbidden token appears anywhere in
 * `payload` as a whole token. A token inside a longer identifier (`c37` in
 * the random id `seat_abc37x`) is not a leak; one in a sentence is.
 */
export function assertNoLeaks(payload: unknown, forbidden: readonly string[]): void {
  const json = JSON.stringify(payload) ?? '';
  for (const token of forbidden) {
    if (token === '') continue;
    const whole = new RegExp(`(?<![A-Za-z0-9_-])${escapeRegExp(token)}(?![A-Za-z0-9_-])`);
    if (whole.test(json)) {
      throw new Error(`leaked secret "${token}" in ${json.slice(0, 200)}`);
    }
  }
}
