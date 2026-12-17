import { describe, expect, it, onTestFinished } from 'vitest';

import { pageStore } from './page';

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

describe('pageStore', () => {
  it('gives a tab new to a table a fresh id, and the same answer for the rest of the load', () => {
    const pages = pageStore(memoryStorage());
    const first = pages.pageFor('ABCD2345');
    expect(first.fresh).toBe(true);
    expect(first.id).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(pages.pageFor('ABCD2345')).toEqual(first);
  });

  it('keeps the id across a reload of the tab, no longer fresh', () => {
    const storage = memoryStorage();
    const before = pageStore(storage);
    const { id } = before.pageFor('ABCD2345');
    before.rest();
    expect(pageStore(storage).pageFor('ABCD2345')).toEqual({ id, fresh: false });
  });

  it('gives a duplicated tab an id of its own', () => {
    const storage = memoryStorage();
    const original = pageStore(storage).pageFor('ABCD2345');
    // Duplicating a tab copies its storage while the original is still in use.
    const copy = pageStore(storage).pageFor('ABCD2345');
    expect(copy.id).not.toBe(original.id);
    expect(copy.fresh).toBe(true);
  });

  it('gives a duplicated tab its own ids for every table, also after a reload', () => {
    const storage = memoryStorage();
    const original = pageStore(storage);
    const other = original.pageFor('WXYZ6789');
    const copy = pageStore(storage);
    copy.pageFor('ABCD2345');
    copy.rest();
    expect(pageStore(storage).pageFor('WXYZ6789').id).not.toBe(other.id);
  });

  it('counts as in use again after coming back from the background', () => {
    const storage = memoryStorage();
    const tab = pageStore(storage);
    const { id } = tab.pageFor('ABCD2345');
    tab.rest();
    tab.use();
    expect(pageStore(storage).pageFor('ABCD2345').id).not.toBe(id);
  });

  it('uses a different id for each table', () => {
    const pages = pageStore(memoryStorage());
    expect(pages.pageFor('ABCD2345').id).not.toBe(pages.pageFor('WXYZ6789').id);
  });

  it('works on a page served over plain http, such as a dev server on the local network', () => {
    // Browsers leave `randomUUID` out of pages that aren't a secure context; localhost is one.
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    onTestFinished(() => void Reflect.deleteProperty(crypto, 'randomUUID'));
    expect(pageStore(memoryStorage()).pageFor('ABCD2345').id).toMatch(
      /^[A-Za-z0-9_-]{8,64}$/,
    );
  });

  it('still works when storage refuses to be written', () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new Error('quota');
    };
    expect(pageStore(storage).pageFor('ABCD2345').fresh).toBe(true);
  });
});
