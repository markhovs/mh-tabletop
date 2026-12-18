const KEY = 'owlgames:reloaded-for-update';

/** Within this long of the last reload, a missing part is a real failure. */
const QUIET_MS = 30_000;

/**
 * An update replaces the app's files, so a page opened before it can't load the
 * parts it hasn't loaded yet. It reloads to the new version instead, once:
 * if the part is still missing right after, the failure is real and shows.
 */
export function reloadOnStaleBuild({
  target,
  storage,
  reload,
  now,
}: {
  target: EventTarget;
  storage: Storage;
  reload(): void;
  now(): number;
}): void {
  target.addEventListener('vite:preloadError', (event) => {
    const last = storage.getItem(KEY);
    if (last !== null && now() - Number(last) < QUIET_MS) return;
    storage.setItem(KEY, String(now()));
    event.preventDefault();
    reload();
  });
}
