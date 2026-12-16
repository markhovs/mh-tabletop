import { newId } from '@mh-tabletop/platform';

/** Which page (browser tab) this is, for one table. */
export interface Page {
  id: string;
  /** True when this tab had not been at the table before this load. */
  fresh: boolean;
}

const KEY = 'owlgames:page:';
const VALID = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Page ids kept in `storage` (normally `sessionStorage`, which is per tab and
 * survives reloads, including a tab the browser discarded in the background).
 * Each answer holds for the rest of the load, however often it is asked.
 */
export function pageStore(storage: Storage): { pageFor(code: string): Page } {
  const known = new Map<string, Page>();
  return {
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
