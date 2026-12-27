/**
 * Fails when the built app's JavaScript outgrows its budget, gzipped:
 *   the home page:  what it loads before anything shows, at most 150 kB;
 *   a game's table: all it may load on the way there and at it, at most 300 kB,
 *   or 550 kB for a table in 3D, which brings its own engine and every map.
 * Run after `npm run build`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { tableScripts } from '../packages/web/src/build/table-scripts.ts';

const BUDGET_KB = { home: 150, table: 300, table3d: 550 };
const IN_3D = new Set(['skyfolk']);
const APP = 'packages/web/.cloudflare/output/v1/workers/default/assets';

const html = readFileSync(join(APP, 'index.html'), 'utf8');
const page = [...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.js)"/g)].map(
  (m) => m[1] ?? '',
);
if (page.length === 0) throw new Error('index.html loads no script: is the app built?');

const built = Object.fromEntries(
  readdirSync(join(APP, 'assets'))
    .filter((file) => file.endsWith('.js'))
    .map((file) => [file, readFileSync(join(APP, 'assets', file), 'utf8')]),
);
const size = (files: readonly string[]) =>
  files.reduce(
    (kb, file) => kb + gzipSync(built[file] ?? '', { level: 9 }).length / 1000,
    0,
  );

const measured = [
  { what: 'home page', kb: size(page), budget: BUDGET_KB.home },
  ...Object.entries(tableScripts(built, page)).map(([game, files]) => ({
    what: `${game} table`,
    kb: size(files),
    budget: IN_3D.has(game) ? BUDGET_KB.table3d : BUDGET_KB.table,
  })),
];
for (const { what, kb, budget } of measured)
  console.log(`${what.padEnd(16)} ${kb.toFixed(1)} kB of ${budget} kB`);
if (measured.some(({ kb, budget }) => kb > budget)) process.exit(1);
