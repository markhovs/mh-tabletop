import { describe, expect, it } from 'vitest';

// Every screen's source: the app's, the shared pieces', and each game's table.
const sources = import.meta.glob(
  ['./**/*.tsx', '../../ui/src/**/*.tsx', '../../../games/*/src/ui/**/*.tsx'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

describe('readable text', () => {
  it('has the sources to check', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
  });

  it('never fades the ink below the muted tone, which is the faintest that reads on the felt', () => {
    const faint = Object.entries(sources).flatMap(([file, text]) =>
      [...text.matchAll(/\btext-ink\/\d+/g)].map((match) => `${file}: ${match[0]}`),
    );
    expect(faint).toEqual([]);
  });
});
