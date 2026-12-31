import { beforeEach, describe, expect, it, vi } from 'vitest';

import { isOutOfDate, reloadForUpdate, reloadOnStaleBuild } from './stale-build';

/** A page that can't load the next part of it. */
function page(now: () => number, isStale: () => Promise<boolean>) {
  const target = new EventTarget();
  const reload = vi.fn();
  reloadOnStaleBuild({ target, storage: sessionStorage, reload, now, isStale });
  const missPart = async () => {
    target.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
    await isStale();
    await Promise.resolve();
  };
  return { reload, missPart };
}
const updated = async () => true;
const current = async () => false;

beforeEach(() => sessionStorage.clear());

describe('a page left open during an update', () => {
  it('reloads to the new version', async () => {
    const { reload, missPart } = page(() => 1_000, updated);
    await missPart();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('reloads only once in a while, so a real failure still shows', async () => {
    let now = 1_000;
    await page(() => now, updated).missPart();
    // The reloaded page: the same tab, a moment later.
    now += 5_000;
    const again = page(() => now, updated);
    await again.missPart();
    expect(again.reload).not.toHaveBeenCalled();
    now += 60_000;
    await again.missPart();
    expect(again.reload).toHaveBeenCalledOnce();
  });

  it('stays where it is without an update: someone may be leaving, or offline', async () => {
    const { reload, missPart } = page(() => 1_000, current);
    await missPart();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('whether a page is out of date', () => {
  const own = '/assets/index-old.js';
  const serving = (html: string, status = 200) =>
    vi.fn(async () => new Response(html, { status }));

  it('is seen from the script that the server gives a page now', async () => {
    const html = (src: string) => `<script type="module" src="${src}"></script>`;
    expect(await isOutOfDate(own, serving(html(own)))).toBe(false);
    expect(await isOutOfDate(own, serving(html('/assets/index-new.js')))).toBe(true);
  });

  it('is not assumed when the server can’t be asked', async () => {
    expect(await isOutOfDate(own, serving('Bad gateway', 502))).toBe(false);
    const offline = vi.fn(async () => Promise.reject(new TypeError('offline')));
    expect(await isOutOfDate(own, offline)).toBe(false);
  });
});

describe('a page that learns of an update another way', () => {
  it('reloads under the same rule: once, then the trouble shows', () => {
    let now = 1_000;
    const reload = vi.fn();
    const reloader = { storage: sessionStorage, reload, now: () => now };
    expect(reloadForUpdate(reloader)).toBe(true);
    now += 5_000;
    expect(reloadForUpdate(reloader)).toBe(false);
    expect(reload).toHaveBeenCalledOnce();
    now += 60_000;
    expect(reloadForUpdate(reloader)).toBe(true);
  });
});
