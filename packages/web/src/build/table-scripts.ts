/** The file a game's table is drawn from; everything only it needs is loaded with it. */
const TABLE_SOURCE = /[\\/]games[\\/]([\w-]+)[\\/]src[\\/]ui[\\/]index\.tsx$/;
/** A built table, named by `chunkName` and ended by the build's hash. */
const TABLE_FILE = /^table-(.+)-[\w-]{8}\.js$/;
const IMPORT = /\b(?:from|import)\s*\(?\s*["'`]\.\/([^"'`]+\.js)["'`]/g;

/** What a built script is called: a game's table says whose it is. */
export function chunkName(source: string | null): string {
  const id = TABLE_SOURCE.exec(source ?? '')?.[1];
  return id === undefined ? 'assets/[name]-[hash].js' : `assets/table-${id}-[hash].js`;
}

/**
 * The scripts someone at each game's table may load, by game: all that can be
 * reached from the page's own without going through another game's table.
 * `built` is the code of every script, by file name.
 */
export function tableScripts(
  built: Readonly<Record<string, string>>,
  page: readonly string[],
): Record<string, string[]> {
  const games = Object.keys(built).flatMap((file) => TABLE_FILE.exec(file)?.[1] ?? []);
  if (games.length === 0) throw new Error('There is no table in this build.');
  const scripts = Object.fromEntries(
    games.map((game) => {
      const found = new Set(page);
      // A set also visits what is added while it is gone through.
      for (const file of found) {
        for (const [, next = ''] of (built[file] ?? '').matchAll(IMPORT)) {
          const table = TABLE_FILE.exec(next)?.[1];
          if (next in built && (table === undefined || table === game)) found.add(next);
        }
      }
      return [game, [...found]];
    }),
  );
  const counted = new Set(Object.values(scripts).flat());
  const lost = Object.keys(built).filter((file) => !counted.has(file));
  if (lost.length > 0) throw new Error(`Nothing loads ${lost.join(', ')}.`);
  return scripts;
}
