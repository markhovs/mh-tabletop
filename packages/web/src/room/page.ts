import { newId } from '@mh-tabletop/platform';

/** Which page (browser tab) this is, for one table. */
export interface Page {
  id: string;
  /** True when this tab had not been at the table before this load. */
  fresh: boolean;
}

const KEY = 'owlgames:page:';
const IN_USE = 'owlgames:in-use';
const VALID = /^[A-Za-z0-9_-]{8,64}$/;

export interface PageStore {
  pageFor(code: string): Page;
  /** The tab is in front of someone. */
  use(): void;
  /** The tab went to the background, or is being closed or reloaded. */
  rest(): void;
}

/**
 * Page ids kept in `storage` (normally `sessionStorage`, which is per tab and
 * survives reloads, including a tab the browser discarded in the background).
 * Each answer holds for the rest of the load, however often it is asked.
 *
 * Duplicating a tab copies its storage, ids included. The original is still in
 * use at that moment, and storage marked as in use is how the copy can tell
 * that the ids it finds belong to another tab.
 */
export function pageStore(storage: Storage): PageStore {
  const known = new Map<string, Page>();
  const copied = read(storage, IN_USE) !== null;
  if (copied) forgetPages(storage);
  const use = () => write(storage, IN_USE, 'yes');
  use();
  return {
    use,
    rest: () => remove(storage, IN_USE),
    pageFor(code) {
      const cached = known.get(code);
      if (cached !== undefined) return cached;
      const stored = read(storage, KEY + code);
      const page =
        stored !== null && VALID.test(stored)
          ? { id: stored, fresh: false }
          : { id: newId('page'), fresh: true };
      if (page.fresh) write(storage, KEY + code, page.id);
      known.set(code, page);
      return page;
    },
  };
}

/** Drops the ids a duplicated tab brought along; they are the original's. */
function forgetPages(storage: Storage): void {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  for (const key of keys) if (key?.startsWith(KEY)) remove(storage, key);
}

function read(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function write(storage: Storage, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch {
    // Without storage the tab simply counts as new after a reload.
  }
}

function remove(storage: Storage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Then nothing could be written either.
  }
}
