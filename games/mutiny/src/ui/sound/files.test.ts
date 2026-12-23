import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

import { FILES, soundFiles } from './files';

const folder = join(import.meta.dirname, 'files');

it('has a small recording for every name, and none besides', () => {
  expect(readdirSync(folder).sort()).toEqual(FILES.map((name) => `${name}.mp3`).sort());
  expect(Object.keys(soundFiles).sort()).toEqual([...FILES].sort());
  for (const name of FILES) {
    expect(statSync(join(folder, `${name}.mp3`)).size).toBeLessThan(40_000);
  }
});
