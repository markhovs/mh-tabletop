/**
 * Fails when the built app's JavaScript outgrows its budget, gzipped:
 *   the home page:  what it loads before anything shows, at most 150 kB;
 *   a table:        everything, which is more than any one table loads, at most 300 kB.
 * Run after `npm run build`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = { home: 150, table: 300 };
const ASSETS = 'packages/web/.cloudflare/output/v1/workers/default/assets';

const size = (file: string) =>
  gzipSync(readFileSync(join(ASSETS, file)), { level: 9 }).length / 1000;

const html = readFileSync(join(ASSETS, 'index.html'), 'utf8');
const first = [...html.matchAll(/(?:src|href)="\/([^"]+\.js)"/g)].map((m) => m[1] ?? '');
const all = readdirSync(join(ASSETS, 'assets'))
  .filter((file) => file.endsWith('.js'))
  .map((file) => `assets/${file}`);

const home = first.reduce((kb, file) => kb + size(file), 0);
const table = all.reduce((kb, file) => kb + size(file), 0);
console.log(`home page ${home.toFixed(1)} kB of ${BUDGET_KB.home} kB`);
console.log(`a table   ${table.toFixed(1)} kB of ${BUDGET_KB.table} kB`);
if (first.length === 0) throw new Error('index.html loads no script: is the app built?');
if (home > BUDGET_KB.home || table > BUDGET_KB.table) process.exit(1);
