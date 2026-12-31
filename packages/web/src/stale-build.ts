const KEY = 'owlgames:reloaded-for-update';

/** Within this long of the last reload, a missing part is a real failure. */
const QUIET_MS = 30_000;

/** Within this long of going elsewhere, a missing part was only stopped on its way. */
const LEAVING_MS = 10_000;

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
 * An update replaces the app's files, so a page opened before it can't load the
 * parts it hasn't loaded yet. It reloads to the new version instead, once:
 * if the part is still missing right after, the failure is real and shows.
 * Safari also counts a part as missing when someone leaves while it loads, and
 * a reload then would keep them here.
 */
export function reloadOnStaleBuild({
  target,
  ...reloader
}: Reloader & { target: EventTarget }): void {
  let left = Number.NEGATIVE_INFINITY;
  target.addEventListener('beforeunload', () => {
    left = reloader.now();
  });
  target.addEventListener('vite:preloadError', (event) => {
    if (reloader.now() - left < LEAVING_MS) return;
    if (reloadForUpdate(reloader)) event.preventDefault();
  });
}

/** The real browser's way to reload, kept to this tab. */
export const browserReloader: Reloader = {
  get storage() {
    return sessionStorage;
  },
  reload: () => location.reload(),
  now: () => Date.now(),
};
