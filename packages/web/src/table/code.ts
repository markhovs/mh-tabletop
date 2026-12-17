/** "ABCD2345" → "ABCD 2345", easier to read out loud. */
export const spacedCode = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;
