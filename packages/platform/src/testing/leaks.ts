/** Throws, naming the token, if any forbidden token appears anywhere in `payload`. */
export function assertNoLeaks(payload: unknown, forbidden: readonly string[]): void {
  const json = JSON.stringify(payload) ?? '';
  for (const token of forbidden) {
    if (token !== '' && json.includes(token)) {
      throw new Error(`leaked secret "${token}" in ${json.slice(0, 200)}`);
    }
  }
}
