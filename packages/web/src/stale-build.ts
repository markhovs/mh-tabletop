const KEY = 'owlgames:reloaded-for-update';

/** Within this long of the last reload, a missing part is a real failure. */
const QUIET_MS = 30_000;

export interface Reloader {
  /** This tab's own storage, so that tabs don't hold each other back. */
  storage: Storage;
  reload(): void;
  now(): number;
}

/**
 * Reloads to the new version, unless this tab just did: then reloading again
 * won't help, and the trouble is shown instead. Says whether it reloads.
 */
export function reloadForUpdate({ storage, reload, now }: Reloader): boolean {
  const last = storage.getItem(KEY);
  if (last !== null && now() - Number(last) < QUIET_MS) return false;
  storage.setItem(KEY, String(now()));
  reload();
  return true;
}

/**
 * Whether the server gives pages another main script now than this page's own.
 * If it can't be asked, the page isn't known to be out of date.
 */
export async function isOutOfDate(
  own: string,
  ask: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const page = await ask('/', { cache: 'no-store' });
    return page.ok && !(await page.text()).includes(own);
  } catch {
    return false;
  }
}

/**
 * An update replaces the app's files, so a page opened before it can't load the
 * parts it hasn't loaded yet. It reloads to the new version then, once: if the
 * part is still missing right after, the failure is real and stays. Without an
 * update it never reloads: a part is also missing when the network is gone, and
 * in Safari when someone leaves while it loads, whom a reload would keep here.
 */
export function reloadOnStaleBuild({
  target,
  isStale,
  ...reloader
}: Reloader & { target: EventTarget; isStale(): Promise<boolean> }): void {
  target.addEventListener('vite:preloadError', () => {
    void isStale().then((stale) => {
      if (stale) reloadForUpdate(reloader);
    });
  });
}

/** The main script this page runs on, as the server named it. */
export const ownScript = (): string =>
  document.querySelector('script[type="module"][src]')?.getAttribute('src') ?? '';

/** The real browser's way to reload, kept to this tab. */
export const browserReloader: Reloader = {
  get storage() {
    return sessionStorage;
  },
  reload: () => location.reload(),
  now: () => Date.now(),
};
