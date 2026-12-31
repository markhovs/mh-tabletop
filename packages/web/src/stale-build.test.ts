import { beforeEach, describe, expect, it, vi } from 'vitest';

import { reloadForUpdate, reloadOnStaleBuild } from './stale-build';

/** A page whose code is out of date: loading the next part of it fails. */
function page(now: () => number) {
  const target = new EventTarget();
  const reload = vi.fn();
  reloadOnStaleBuild({ target, storage: sessionStorage, reload, now });
  const missPart = () => {
    const event = new Event('vite:preloadError', { cancelable: true });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const leave = () => target.dispatchEvent(new Event('beforeunload'));
  return { reload, missPart, leave };
}

beforeEach(() => sessionStorage.clear());

describe('a page left open during an update', () => {
  it('reloads to the new version instead of failing', () => {
    const { reload, missPart } = page(() => 1_000);
    expect(missPart()).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('reloads only once in a while, so a real failure still shows', () => {
    let now = 1_000;
    const first = page(() => now);
    first.missPart();
    // The reloaded page: the same tab, a moment later.
    now += 5_000;
    const again = page(() => now);
    expect(again.missPart()).toBe(false);
    expect(again.reload).not.toHaveBeenCalled();
    now += 60_000;
    expect(again.missPart()).toBe(true);
    expect(again.reload).toHaveBeenCalledOnce();
  });

  it('lets someone go elsewhere, which stops the parts still on their way', () => {
    let now = 1_000;
    const { reload, missPart, leave } = page(() => now);
    leave();
    now += 500;
    expect(missPart()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    // They stayed after all, and an update came later.
    now += 60_000;
    expect(missPart()).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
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
