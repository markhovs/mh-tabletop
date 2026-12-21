import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { FILES, soundFiles } from './files';

const folder = join(import.meta.dirname, 'files');

describe('the recordings', () => {
  it('are there for every name, and all used', () => {
    expect(readdirSync(folder).sort()).toEqual(FILES.map((name) => `${name}.mp3`).sort());
    expect(Object.keys(soundFiles).sort()).toEqual([...FILES].sort());
  });

  it('are each small enough to fetch in a moment', () => {
    for (const name of FILES) {
      expect(statSync(join(folder, `${name}.mp3`)).size).toBeLessThan(40_000);
    }
  });
});
